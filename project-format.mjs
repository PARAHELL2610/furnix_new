// Native FURNIX project format v5: unknown fields, persisted diagnostics and the explicit v4 export.
import { legacyPanelId, layoutPanelObjects, panelSlots } from './panel-identity.mjs';

const keys = text => new Set(text.split(' '));
export const KNOWN_KEYS = Object.freeze({
  project: keys('format version projectId revision history resources activeProductId activeConnectionId settings products parameters diagnostics'),
  resources: keys('cutSettings collisionSettings environmentZones assemblyPlan materials remnants supplierProfile liftCalculations liftSpecificationItems estimates'),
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
    throw new Error('В проекте повреждены сохранённые дополнительные поля.');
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
    reason: 'Копия операции зависит от операции вне скопированного изделия.',
    action: 'Проверьте зависимость и сохраните карточку операции.', blocksProduction: true,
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
    reason: 'Целевая деталь операции отсутствует.', action: 'Выберите деталь заново или удалите операцию.',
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
    losses.push(`${label}: устойчивые ключи панелей заменяются ссылками по именам.`);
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
  if (product.customParts?.length) losses.push(`${label}: прежний редактор переназначит ID пользовательских деталей.`);
  for (const key of Object.keys(unknownParameters(product.parameters))) {
    losses.push(`${label}: дополнительный параметр «${key}» не переносится.`);
    delete product.parameters[key];
  }
  const owners = [[label, product], ...(product.customParts || []).map(part => [`${label} / ${part.name}`, part]),
    ...Object.values(product.overrides).map(value => [`${label} / ${value.name}`, value]),
    ...(product.connections || []).map(item => [`${label} / соединение`, item])];
  for (const [owner, object] of owners) {
    for (const [key] of object.extensions || []) losses.push(`${owner}: дополнительное поле «${key}» не переносится.`);
    delete object.extensions;
  }
  return next;
}

// Builds a separate v4 copy of a v5 document. Operations whose target cannot be expressed block the
// export until the user explicitly agrees to leave them out. The input is not modified.
export function exportV4(document, liveParts, { excludeLost = false } = {}) {
  const data = structuredClone(document);
  const losses = [];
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
  for (const item of blockers) losses.push(`Операция «${item.name}» с потерянной целью ${item.reference} исключается.`);
  for (const item of data.diagnostics || []) {
    if (item.code === 'EXTERNAL_DEPENDENCY') losses.push(`Пометка о внешней зависимости операции ${item.operationId} не переносится.`);
  }
  for (const [owner, list] of [['Проект', data.extensions], ['Ресурсы', data.resources.extensions],
    ['Настройки', data.settings?.extensions]]) {
    for (const [key] of list || []) losses.push(`${owner}: дополнительное поле «${key}» не переносится.`);
  }
  delete data.extensions;
  delete data.resources.extensions;
  delete data.settings?.extensions;
  delete data.diagnostics;
  if (data.history?.length) losses.push(`История редакций (${data.history.length}) не переносится.`);
  data.history = [];
  data.version = 4;
  return { data: blockers.length && !excludeLost ? null : data, losses, blockers };
}
