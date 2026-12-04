// Stable panel identity: p1:<productId>:<role>:<instanceId>.
// Pure functions over plain JSON data; names, sizes and positions never enter a key.

export const PANEL_ROLES = Object.freeze([
  'side-left', 'side-right', 'bottom', 'top', 'back', 'shelf', 'divider', 'facade',
  'drawer-front', 'drawer-front-structural', 'drawer-facade', 'drawer-bottom',
  'drawer-back', 'drawer-side-left', 'drawer-side-right', 'stretcher',
]);

const SEGMENT = /^[a-zA-Z0-9_-]{1,64}$/;
const defaultUuid = () => globalThis.crypto.randomUUID();

export function encodePanelKey({ productId, role, instanceId }) {
  if (!SEGMENT.test(productId ?? '') || !SEGMENT.test(instanceId ?? '') || !PANEL_ROLES.includes(role)) {
    throw new TypeError('Invalid panel identity');
  }
  return `p1:${productId}:${role}:${instanceId}`;
}

export function decodePanelKey(key) {
  const parts = typeof key === 'string' ? key.split(':') : [];
  const [version, productId, role, instanceId] = parts;
  if (parts.length !== 4 || version !== 'p1' || !SEGMENT.test(productId) ||
      !SEGMENT.test(instanceId) || !PANEL_ROLES.includes(role)) return null;
  return { productId, role, instanceId };
}

export function createRegistry(productId) {
  if (!SEGMENT.test(productId ?? '')) throw new TypeError('Invalid product id');
  return { productId, instances: {} };
}

export function registryKeys(registry) {
  return Object.entries(registry.instances).flatMap(([role, tokens]) =>
    tokens.map(instanceId => encodePanelKey({ productId: registry.productId, role, instanceId })));
}

// `at` is the position among instances of the role; the token does not depend on it.
export function issuePanel(registry, role, { at, uuid = defaultUuid } = {}) {
  const tokens = [...(registry.instances[role] || [])];
  const instanceId = uuid();
  const key = encodePanelKey({ productId: registry.productId, role, instanceId });
  if (tokens.includes(instanceId)) throw new Error('Panel instance collision');
  tokens.splice(at ?? tokens.length, 0, instanceId);
  return { key, registry: { ...registry, instances: { ...registry.instances, [role]: tokens } } };
}

export function removePanel(registry, key) {
  const address = decodePanelKey(key);
  const tokens = address?.productId === registry.productId ? registry.instances[address.role] : null;
  if (!tokens?.includes(address.instanceId)) throw new Error('Panel does not exist');
  return {
    ...registry,
    instances: { ...registry.instances, [address.role]: tokens.filter(id => id !== address.instanceId) },
  };
}

// Operations are never rewritten or dropped here: the raw reference stays in the project.
export function diagnoseOperations(operations, registries) {
  const live = new Set(registries.flatMap(registryKeys));
  return operations.flatMap((operation, index) => {
    const address = decodePanelKey(operation.targetPartId);
    if (live.has(operation.targetPartId) && address.productId === operation.productId) return [];
    return [{
      code: address ? 'ORPHANED_REFERENCE' : 'AMBIGUOUS_LEGACY_REFERENCE',
      operationId: operation.id,
      productId: operation.productId,
      targetPartId: operation.targetPartId,
      path: `/resources/assemblyPlan/operations/${index}/targetPartId`,
      blocksProduction: true,
    }];
  });
}

export const diagnosticIssue = diagnostic =>
  `${diagnostic.code}: операція ${diagnostic.operationId}, втрачена ціль ${diagnostic.targetPartId}.`;

// Copies a group of products. The whole id map is built and checked before any record is produced.
export function copyGroup({ registries, operations }, productIds, { uuid = defaultUuid } = {}) {
  const sources = productIds.map(id => {
    const found = registries.filter(registry => registry.productId === id);
    if (found.length !== 1) throw new Error(`Product ${id} is missing or duplicated`);
    return found[0];
  });
  const used = new Set([
    ...registries.map(registry => registry.productId), ...registries.flatMap(registryKeys),
    ...operations.map(operation => operation.id),
  ]);
  const claim = id => {
    if (used.has(id)) throw new Error(`Identity collision: ${id}`);
    used.add(id);
    return id;
  };
  const products = new Map(), panels = new Map(), operationIds = new Map();
  const copies = sources.map(source => {
    const productId = claim(`product-${uuid()}`);
    products.set(source.productId, productId);
    const instances = {};
    for (const [role, tokens] of Object.entries(source.instances)) {
      instances[role] = tokens.map(token => {
        const instanceId = uuid();
        panels.set(encodePanelKey({ productId: source.productId, role, instanceId: token }),
          claim(encodePanelKey({ productId, role, instanceId })));
        return instanceId;
      });
    }
    return { productId, instances };
  });
  const selected = operations.filter(operation => products.has(operation.productId));
  for (const operation of selected) operationIds.set(operation.id, claim(`operation-${uuid()}`));
  const diagnostics = [];
  const copiedOperations = selected.map(operation => {
    const id = operationIds.get(operation.id);
    const external = (path, reference) => diagnostics.push({
      code: 'MISSING_TARGET', operationId: id, sourceOperationId: operation.id,
      productId: operation.productId, copyProductId: products.get(operation.productId),
      path, targetPartId: reference, blocksProduction: true,
    });
    if (!panels.has(operation.targetPartId)) external('targetPartId', operation.targetPartId);
    const dependsOn = (operation.dependsOn || []).map((dependency, index) => {
      if (operationIds.has(dependency)) return operationIds.get(dependency);
      external(`dependsOn/${index}`, dependency);
      return dependency;
    });
    return {
      ...structuredClone(operation), id, productId: products.get(operation.productId),
      targetPartId: panels.get(operation.targetPartId) ?? operation.targetPartId, dependsOn,
    };
  });
  return { registries: copies, operations: copiedOperations, diagnostics, map: { products, panels, operations: operationIds } };
}

// v4 prototype: panel identity lives in parameters.panelIdentity. A product without it keeps
// legacy name-based ids; activation maps every existing reference one-to-one.
// Sides, bottom and top exist for the whole life of a cabinet, so their instance is constant.
// An identity saved by the shelf-only prototype lacks the other fields until it is completed.
export const MAX_SHELVES = 12;
const LIMITS = { shelves: MAX_SHELVES, dividers: 8, facades: 2, drawers: 4 };
const OPTIONAL = ['dividers', 'facades', 'drawers', 'back'];
const FIXED = [['Боковина левая', 'side-left'], ['Боковина правая', 'side-right'], ['Дно', 'bottom'], ['Крыша', 'top']];
const DRAWER = [
  ['перед', 'drawer-front'],
  ['передня конструктивна стінка', 'drawer-front-structural'],
  ['декоративний фасад', 'drawer-facade'],
  ['дно', 'drawer-bottom'],
  ['зад', 'drawer-back'],
  ['боковина левая', 'drawer-side-left'],
  ['боковина правая', 'drawer-side-right'],
];

export const legacyPanelId = name => `part-${encodeURIComponent(name)}`;
export const legacyShelfId = index => legacyPanelId(`Полка ${index + 1}`);

export function panelCounts(parameters) {
  const divider = parameters.divider === true || parameters.divider === 'yes' ? 1 : 0;
  return {
    shelves: parameters.shelves,
    dividers: Math.max(0, Math.min(LIMITS.dividers, Math.floor(parameters.dividerCount ?? divider))),
    facades: parameters.doors || 0,
    drawers: parameters.drawers || 0,
    back: !!parameters.back && parameters.back !== 'no',
  };
}

// Sketch cabinets keep the token on the panel object of the opening tree, so it moves with the panel
// and disappears with it even when a later panel receives the same name.
export function layoutPanelObjects(layout) {
  const found = [];
  const visit = node => {
    if (node?.type !== 'split') return;
    found.push(...node.panels);
    node.children.forEach(child => visit(child.node));
  };
  visit(layout?.root);
  return found;
}

const validLayoutTokens = layout => {
  const tokens = layoutPanelObjects(layout).map(panel => panel.token).filter(token => token !== undefined);
  return tokens.every(token => typeof token === 'string' && SEGMENT.test(token)) && new Set(tokens).size === tokens.length;
};

// Returns a layout in which every panel has a token; `renew` replaces existing ones.
function tokenizedLayout(layout, uuid, renew = false) {
  const next = structuredClone(layout);
  for (const panel of layoutPanelObjects(next)) if (renew || !panel.token) panel.token = uuid();
  return next;
}

// Every addressable generated panel of an identity, with the legacy name it replaces.
export function panelSlots(identity, layout) {
  const slot = (field, name, role, instanceId) =>
    ({ field, name, key: encodePanelKey({ productId: identity.productKey, role, instanceId }) });
  const list = (field, label, role) => (identity[field] || []).map((token, i) => slot(field, `${label} ${i + 1}`, role, token));
  const complete = identity.dividers !== undefined;
  const inner = layout
    ? layoutPanelObjects(layout).filter(panel => panel.token).map(panel =>
      slot('layout', panel.name, panel.name.startsWith('Полка') ? 'shelf' : 'divider', panel.token))
    : [...list('shelves', 'Полка', 'shelf'), ...list('dividers', 'Перегородка', 'divider')];
  return [
    ...inner,
    ...(complete ? FIXED.map(([name, role]) => slot('fixed', name, role, 'main')) : []),
    ...(identity.back ? [slot('back', 'Задняя стенка', 'back', identity.back)] : []),
    ...list('facades', 'Фасад', 'facade'),
    ...(identity.drawers || []).flatMap((token, i) =>
      DRAWER.map(([suffix, role]) => slot('drawers', `Шухляда ${i + 1} ${suffix}`, role, token))),
  ];
}

export const panelIdForName = (identity, name, layout) => panelSlots(identity, layout).find(slot => slot.name === name)?.key;

export const shelfKey = (identity, index) =>
  encodePanelKey({ productId: identity.productKey, role: 'shelf', instanceId: identity.shelves[index] });

export const completeIdentity = identity => identity?.dividers !== undefined;

function buildIdentity(parameters, previous, uuid) {
  const counts = panelCounts(parameters);
  const tokens = count => Array.from({ length: count }, () => uuid());
  return {
    version: 1,
    productKey: previous?.productKey ?? uuid(),
    shelves: previous?.shelves ?? tokens(counts.shelves),
    dividers: tokens(counts.dividers),
    facades: tokens(counts.facades),
    drawers: tokens(counts.drawers),
    back: counts.back ? uuid() : null,
  };
}

export function validPanelIdentity(identity) {
  if (!identity || identity.version !== 1 || !SEGMENT.test(identity.productKey ?? '')) return false;
  const token = value => typeof value === 'string' && SEGMENT.test(value);
  const list = field => Array.isArray(identity[field]) && identity[field].length <= LIMITS[field] &&
    identity[field].every(token) && new Set(identity[field]).size === identity[field].length;
  const present = OPTIONAL.filter(field => identity[field] !== undefined).length;
  if (!list('shelves') || (present !== 0 && present !== OPTIONAL.length)) return false;
  return present === 0 || (list('dividers') && list('facades') && list('drawers') &&
    (identity.back === null || token(identity.back)));
}

export function identityMatchesParameters(parameters) {
  if (parameters.layout && !validLayoutTokens(parameters.layout)) return false;
  const identity = parameters.panelIdentity;
  const counts = panelCounts(parameters);
  if (identity.shelves.length !== counts.shelves) return false;
  return !completeIdentity(identity) || (['dividers', 'facades', 'drawers'].every(field => identity[field].length === counts[field]) &&
    !!identity.back === counts.back);
}

function setShelves(product, shelves) {
  product.parameters = {
    ...product.parameters, shelves: shelves.length,
    panelIdentity: { ...product.parameters.panelIdentity, shelves },
  };
}

function rekeyReferences(product, map) {
  const next = id => map.get(id) ?? id;
  const pairs = product.parameters?.constructionOptions?.hinges?.installation?.pairs;
  if (Array.isArray(pairs)) for (const pair of pairs) {
    if (!pair || typeof pair !== 'object') continue;
    pair.doorId = next(pair.doorId);
    pair.sideId = next(pair.sideId);
  }
  product.overrides = Object.fromEntries(Object.entries(product.overrides || {}).map(([id, value]) => [next(id), value]));
  const options = product.parameters.constructionOptions;
  if (options?.shelfSupports) product.parameters.constructionOptions = {
    ...options,
    shelfSupports: Object.fromEntries(Object.entries(options.shelfSupports).map(([id, value]) => [next(id), value])),
  };
  for (const connection of product.connections || []) {
    connection.partA = next(connection.partA);
    connection.partB = next(connection.partB);
  }
  for (const component of product.hardwareComponents || []) {
    const point = component.installationPoint;
    for (const field of ['partId', 'partAId', 'partBId']) {
      if (point?.[field] !== undefined) point[field] = next(point[field]);
    }
  }
}

// Joints and fasteners cannot exist without their panel. Assembly operations are kept elsewhere.
function dropReferences(product, keys) {
  for (const key of keys) delete product.overrides?.[key];
  const options = product.parameters.constructionOptions;
  if (options?.shelfSupports && [...keys].some(key => Object.hasOwn(options.shelfSupports, key))) {
    product.parameters.constructionOptions = {
      ...options,
      shelfSupports: Object.fromEntries(Object.entries(options.shelfSupports).filter(([id]) => !keys.has(id))),
    };
  }
  const lost = (product.connections || []).filter(item => keys.has(item.partA) || keys.has(item.partB));
  const components = new Set(lost.flatMap(item => item.componentIds || []));
  product.connections = (product.connections || []).filter(item => !lost.includes(item));
  product.hardwareComponents = (product.hardwareComponents || []).filter(item => {
    const point = item.installationPoint || {};
    return !components.has(item.id) && ![point.partId, point.partAId, point.partBId].some(id => keys.has(id));
  });
}

// Creates a full identity, or completes a shelf-only one without rebinding anything already keyed.
export function activatePanelIdentity(product, operations, uuid = defaultUuid) {
  const previous = product.parameters.panelIdentity;
  const identity = buildIdentity(product.parameters, previous, uuid);
  const layout = product.parameters.layout && tokenizedLayout(product.parameters.layout, uuid, !previous);
  const map = new Map(panelSlots(identity, layout)
    .filter(slot => !previous || slot.field !== 'shelves')
    .map(slot => [legacyPanelId(slot.name), slot.key]));
  product.parameters = { ...product.parameters, panelIdentity: identity, ...(layout ? { layout } : {}) };
  rekeyReferences(product, map);
  return {
    map,
    operations: operations.map(operation => operation.productId === product.id && map.has(operation.targetPartId)
      ? { ...operation, targetPartId: map.get(operation.targetPartId) } : operation),
  };
}

export function removeShelf(product, index) {
  const identity = product.parameters.panelIdentity;
  if (!(index >= 0 && index < identity.shelves.length)) throw new RangeError('Shelf does not exist');
  const key = shelfKey(identity, index);
  setShelves(product, identity.shelves.filter((_, i) => i !== index));
  dropReferences(product, new Set([key]));
  return key;
}

export function insertShelf(product, index, uuid = defaultUuid) {
  const tokens = [...product.parameters.panelIdentity.shelves];
  if (tokens.length >= MAX_SHELVES || !(index >= 0 && index <= tokens.length)) throw new RangeError('Cannot insert shelf');
  tokens.splice(index, 0, uuid());
  setShelves(product, tokens);
  return shelfKey(product.parameters.panelIdentity, index);
}

// Sketch panels removed by the user leave no joint, fastener or override behind.
function reconcileLayout(product, uuid) {
  const { panelIdentity: identity, layout } = product.parameters;
  const missing = layoutPanelObjects(layout).some(panel => !panel.token);
  if (missing) product.parameters = { ...product.parameters, layout: tokenizedLayout(layout, uuid) };
  const live = new Set(panelSlots(identity, product.parameters.layout).map(slot => slot.key));
  const referenced = [...Object.keys(product.overrides || {}),
    ...Object.keys(product.parameters.constructionOptions?.shelfSupports || {}),
    ...(product.connections || []).flatMap(item => [item.partA, item.partB]),
    ...(product.hardwareComponents || []).flatMap(item => Object.values(item.installationPoint || {}))];
  const dangling = new Set(referenced.filter(id => {
    const address = decodePanelKey(id);
    return address?.productId === identity.productKey && ['shelf', 'divider'].includes(address.role) && !live.has(id);
  }));
  if (dangling.size) dropReferences(product, dangling);
  return missing || dangling.size > 0;
}

// Follows parameter changes: instances are added or removed at the end, a re-enabled back panel is new.
export function reconcilePanels(product, uuid = defaultUuid) {
  const identity = product.parameters.panelIdentity;
  if (!identity) return false;
  const sketched = product.parameters.layout ? reconcileLayout(product, uuid) : false;
  if (identityMatchesParameters(product.parameters)) return sketched;
  const counts = panelCounts(product.parameters);
  const resize = field => {
    const tokens = identity[field].slice(0, counts[field]);
    while (tokens.length < counts[field]) tokens.push(uuid());
    return tokens;
  };
  const next = { ...identity, shelves: resize('shelves') };
  if (completeIdentity(identity)) {
    Object.assign(next, { dividers: resize('dividers'), facades: resize('facades'), drawers: resize('drawers'),
      back: counts.back ? identity.back || uuid() : null });
  }
  const live = new Set(panelSlots(next).map(slot => slot.key));
  const removed = new Set(panelSlots(identity).map(slot => slot.key).filter(key => !live.has(key)));
  product.parameters = { ...product.parameters, panelIdentity: next };
  dropReferences(product, removed);
  return true;
}

export function copyPanelIdentity(source, copy, uuid = defaultUuid) {
  const from = source.parameters.panelIdentity;
  const renew = tokens => tokens.map(() => uuid());
  const identity = { version: 1, productKey: uuid(), shelves: renew(from.shelves) };
  if (completeIdentity(from)) {
    Object.assign(identity, { dividers: renew(from.dividers), facades: renew(from.facades),
      drawers: renew(from.drawers), back: from.back ? uuid() : null });
  }
  const targets = new Map(panelSlots(identity).map(slot => [slot.name, slot.key]));
  const layout = source.parameters.layout && tokenizedLayout(source.parameters.layout, uuid, true);
  for (const slot of layout ? panelSlots(identity, layout) : []) targets.set(slot.name, slot.key);
  const links = new Map(panelSlots(from, source.parameters.layout).map(slot => [slot.key, targets.get(slot.name)]));
  copy.parameters = { ...copy.parameters, panelIdentity: identity, ...(layout ? { layout } : {}) };
  rekeyReferences(copy, links);
  return links;
}
