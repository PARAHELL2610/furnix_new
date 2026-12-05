// Native FURNIX project format v5: unknown fields, persisted diagnostics and the explicit v4 export.
import { legacyPanelId, layoutPanelObjects, panelSlots } from './panel-identity.mjs';

const keys = text => new Set(text.split(' '));
export const KNOWN_KEYS = Object.freeze({
  project: keys('format version projectId revision history resources activeProductId activeConnectionId settings products countertop parameters diagnostics'),
  resources: keys('cutSettings collisionSettings environmentZones assemblyPlan materials remnants supplierProfile liftCalculations liftSpecificationItems estimates supplierProfiles importedPrices hardwareTemplates drawerSelections'),
  plan: keys('operations'),
  settings: keys('sheet kerf edgeThickness'),
  product: keys('id type name x y z rotationY parameters overrides customParts connections hardwareComponents sourceInfo hardwareBom'),
  parameters: keys('name width height depth thickness shelves divider dividerCount back color doors drawers x z layout construction panelIdentity hardwareSystem hardwareRuleSet sheet kerf edgeThickness'),
  part: keys('id name length width thickness x y z material'),
  override: keys('name length width thickness x y z material edges'),
  connection: keys('id name type partA partB edgeInset componentIds count'),
});

// Unknown values are kept as [name, value] pairs on their owner and are never merged over known keys,
// so names such as "__proto__" stay ordinary data.
export function collectExtensions(source, known, version) {
  if (!source || typeof source !== 'object') return [];
  const native = version === 5;
  const stored = native && source.extensions !== undefined ? source.extensions : [];
  if (!Array.isArray(stored) || !stored.every(pair => Array.isArray(pair) && pair.length === 2 && typeof pair[0] === 'string')) {
    throw new Error('У проєкті пошкоджені збережені додаткові поля.');
  }
  const found = Object.keys(source)
    .filter(key => !known.has(key) && !(native && key === 'extensions'))
    .map(key => [key, source[key]]);
  return structuredClone([...stored, ...found]);
}

export function withExtensions(source, known, version) {
  const extensions = collectExtensions(source, known, version);
  return extensions.length ? { extensions } : {};
}

export function unknownParameters(parameters) {
  return Object.fromEntries(Object.entries(parameters).filter(([key]) => !KNOWN_KEYS.parameters.has(key)));
}

export function validDiagnostics(list) {
  return Array.isArray(list) && list.length <= 5000 && list.every(item => item && typeof item.code === 'string');
}

// A dependency that a copy still has on another cabinet needs the user's decision.
export function externalDependencies(copies, sourceProductId) {
  const own = new Set(copies.map(operation => operation.id));
  return copies.flatMap(operation => operation.dependsOn.filter(id => !own.has(id)).map(reference => ({
    code: 'EXTERNAL_DEPENDENCY', level: 'warning', operationId: operation.id, productId: operation.productId,
    sourceProductId, reference, path: 'dependsOn',
    reason: 'Копія операції залежить від операції поза скопійованим виробом.',
    action: 'Перевірте залежність і збережіть картку операції.', blocksProduction: true,
  })));
}

export const activeExternal = (diagnostics, operations) => (diagnostics || []).filter(item =>
  item.code === 'EXTERNAL_DEPENDENCY' &&
  operations.some(operation => operation.id === item.operationId && operation.dependsOn.includes(item.reference)));

export function lostTargets(operations, liveParts) {
  return operations.flatMap((operation, index) => liveParts.get(operation.productId)?.has(operation.targetPartId) ? [] : [{
    code: /^(p1:|detail-)/.test(operation.targetPartId) ? 'ORPHANED_REFERENCE' : 'AMBIGUOUS_LEGACY_REFERENCE',
    level: 'error', operationId: operation.id, productId: operation.productId, reference: operation.targetPartId,
    path: `/resources/assemblyPlan/operations/${index}/targetPartId`,
    reason: 'Цільова деталь операції відсутня.', action: 'Виберіть деталь заново або видаліть операцію.',
    blocksProduction: true,
  }]);
}

function downgradeProduct(product, losses) {
  const label = product.name;
  const map = new Map();
  if (product.parameters.panelIdentity) {
    for (const slot of panelSlots(product.parameters.panelIdentity, product.parameters.layout)) {
      map.set(slot.key, legacyPanelId(slot.name));
    }
    delete product.parameters.panelIdentity;
    for (const panel of layoutPanelObjects(product.parameters.layout)) delete panel.token;
    losses.push(`${label}: стійкі ключі панелей замінюються посиланнями за назвами.`);
  }
  const next = id => map.get(id) ?? id;
  product.overrides = Object.fromEntries(Object.entries(product.overrides || {}).map(([id, value]) => [next(id), value]));
  for (const connection of product.connections || []) {
    connection.partA = next(connection.partA);
    connection.partB = next(connection.partB);
  }
  for (const component of product.hardwareComponents || []) {
    for (const field of ['partId', 'partAId', 'partBId']) {
      if (component.installationPoint?.[field] !== undefined) component.installationPoint[field] = next(component.installationPoint[field]);
    }
  }
  if (product.customParts?.length) losses.push(`${label}: попередній редактор перепризначить ID користувацьких деталей.`);
  for (const key of Object.keys(unknownParameters(product.parameters))) {
    losses.push(`${label}: додатковий параметр «${key}» не переноситься.`);
    delete product.parameters[key];
  }
  const owners = [[label, product], ...(product.customParts || []).map(part => [`${label} / ${part.name}`, part]),
    ...Object.values(product.overrides).map(value => [`${label} / ${value.name}`, value]),
    ...(product.connections || []).map(item => [`${label} / з’єднання`, item])];
  for (const [owner, object] of owners) {
    for (const [key] of object.extensions || []) losses.push(`${owner}: додаткове поле «${key}» не переноситься.`);
    delete object.extensions;
  }
  return next;
}

// Builds a separate v4 copy of a v5 document. Operations whose target cannot be expressed block the
// export until the user explicitly agrees to leave them out. The input is not modified.
export function exportV4(document, liveParts, { excludeLost = false } = {}) {
  const data = structuredClone(document);
  const losses = [];
  if (data.countertop) {
    losses.push('Контур стільниці не переноситься у формат v4.');
    delete data.countertop;
  }
  const operations = data.resources.assemblyPlan?.operations || [];
  const blockers = lostTargets(operations, liveParts).map(item => ({
    ...item, name: operations.find(operation => operation.id === item.operationId).name,
  }));
  const maps = new Map(data.products.map(product => [product.id, downgradeProduct(product, losses)]));
  const excluded = new Set(blockers.map(item => item.operationId));
  const kept = operations.filter(operation => !excluded.has(operation.id)).map(operation => ({
    ...operation,
    targetPartId: maps.get(operation.productId)?.(operation.targetPartId) ?? operation.targetPartId,
    dependsOn: operation.dependsOn.filter(id => !excluded.has(id)),
  }));
  data.resources.assemblyPlan = { operations: kept };
  for (const item of blockers) losses.push(`Операція «${item.name}» із втраченою ціллю ${item.reference} виключається.`);
  for (const item of data.diagnostics || []) {
    if (item.code === 'EXTERNAL_DEPENDENCY') losses.push(`Позначка про зовнішню залежність операції ${item.operationId} не переноситься.`);
  }
  for (const [owner, list] of [['Проєкт', data.extensions], ['Ресурси', data.resources.extensions],
    ['Налаштування', data.settings?.extensions]]) {
    for (const [key] of list || []) losses.push(`${owner}: додаткове поле «${key}» не переноситься.`);
  }
  delete data.extensions;
  delete data.resources.extensions;
  delete data.settings?.extensions;
  delete data.diagnostics;
  if (data.history?.length) losses.push(`Історія редакцій (${data.history.length}) не переноситься.`);
  data.history = [];
  data.version = 4;
  return { data: blockers.length && !excludeLost ? null : data, losses, blockers };
}
