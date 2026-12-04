import { modelDirectionToPanel, modelPointToPanel } from './panel-frame.mjs';

export const verification = Object.freeze({
  UNVERIFIED: 'UNVERIFIED',
  DOCUMENTED: 'DOCUMENTED',
  CONFLICT: 'CONFLICT',
  VALIDATED: 'VALIDATED',
  PHYSICALLY_VALIDATED: 'PHYSICALLY_VALIDATED',
});

export const hardwareCategories = Object.freeze([
  'hinge', 'mounting-plate', 'runner', 'drawer-system', 'lift', 'confirmat', 'dowel',
  'cam-connector', 'shelf-support', 'handle', 'leg', 'accessory',
]);

const text = value => typeof value === 'string' && value.trim() !== '';
const vector = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
const clean = value => Math.abs(value) < 1e-9 ? 0 : value;
const panelFaces = ['u-min','u-max','v-min','v-max','n-min','n-max'];

export function drillingOperation({
  productId, partId, instance, frame, point, direction, feature, face, source, status, ...pattern
}) {
  const local = modelPointToPanel(frame, point).map(clean);
  const axis = modelDirectionToPanel(frame, direction).map(clean);
  return {
    ...pattern, type:'drilling', id:JSON.stringify([productId, partId, instance, feature]),
    productId, partId, instance, coordinateSystem:'panel-length-width-midplane-mm',
    local, axis, face, source, status, point, direction,
  };
}

export function hasDrillingApproval(operation) {
  return [verification.VALIDATED, verification.PHYSICALLY_VALIDATED].includes(operation?.status) &&
    ['document','version','locator'].every(key => text(operation.source?.[key])) &&
    !operation.conflict;
}

// Supplier adapters must call this before mapping any operation into a machine payload.
export function productionDrillingIssues(operations = [], products = []) {
  const issues = [];
  const panels = new Map(products.map(product => [product.id, new Set((product.parts || []).map(part => part.id))]));
  const ids = new Set(), holes = new Set();
  for (const op of operations) {
    const label = op?.id || 'без ID';
    if (!hasDrillingApproval(op)) issues.push(`Присадка ${label}: ${op?.status || verification.UNVERIFIED}.`);
    if (!op || !text(op.id) || !text(op.instance) || !panels.get(op.productId)?.has(op.partId) ||
        op.type !== 'drilling' || op.coordinateSystem !== 'panel-length-width-midplane-mm' ||
        !text(op.face) || !panelFaces.includes(op.side) || !vector(op.local) || !vector(op.axis) ||
        Math.abs(Math.hypot(...op.axis) - 1) > 1e-8 ||
        ![op.diameter, op.depth].every(value => Number.isFinite(value) && value > 0)) {
      issues.push(`Присадка ${label}: неповні дані або відсутня цільова деталь.`);
      continue;
    }
    const hole = JSON.stringify([op.productId, op.partId, op.local.map(value => Math.round(value * 1e6))]);
    if (ids.has(op.id) || holes.has(hole)) issues.push(`Присадка ${label}: дублювання отвору.`);
    ids.add(op.id);
    holes.add(hole);
  }
  return issues;
}

// Adapters decode their documented format into the same local catalog contract.
// Imported technical evidence does not confer release approval.
export function importHardwareCatalog(input, adapter = JSON.parse) {
  const catalog = structuredClone(adapter(input));
  if (catalog?.format !== 'furnix.hardware-catalog' || catalog.version !== 1 || !Array.isArray(catalog.items)) {
    throw new Error('Очікується furnix.hardware-catalog v1.');
  }
  const identities = new Set();
  for (const item of catalog.items) {
    if (!item || !text(item.manufacturer) || !text(item.article) || !hardwareCategories.includes(item.category) ||
        !['document','version','locator'].every(key => text(item.source?.[key]))) {
      throw new Error('Неповний каталожний запис або відсутнє технічне джерело.');
    }
    const identity = JSON.stringify([item.manufacturer.trim().toLowerCase(), item.article.trim(), item.variant || '']);
    if (identities.has(identity)) throw new Error('Повторна каталожна позиція.');
    identities.add(identity);
    item.status = item.status === verification.CONFLICT ? verification.CONFLICT : verification.UNVERIFIED;
  }
  return catalog;
}
