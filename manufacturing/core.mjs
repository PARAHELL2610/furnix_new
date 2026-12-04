import { productionDrillingIssues } from '../hardware-machining.mjs';

export const positive = value => Number.isFinite(value) && value > 0;
export const text = value => typeof value === 'string' && value.trim() !== '';
export const identifier = value => text(value) || Number.isFinite(value);
export const populated = value => Array.isArray(value) ? value.length > 0 : value != null && value !== false;
export const panelSides = ['top', 'bottom', 'left', 'right'];
export const materialKey = (code, thickness) => JSON.stringify([code, thickness]);

export class SupplierRegistry {
  #adapters = new Map();

  register(adapter) {
    const key = this.#key(adapter.supplier, adapter.version);
    if (this.#adapters.has(key)) throw new Error('Supplier format already registered');
    this.#adapters.set(key, adapter);
    return this;
  }

  get(supplier, version) {
    return this.#adapters.get(this.#key(supplier, version));
  }

  #key(supplier, version) {
    return JSON.stringify([supplier, version]);
  }
}

export function createManufacturingModel(source, productIds = null) {
  const selectedIds = productIds === null ? null : new Set(productIds);
  const products = source.products.filter(product => !selectedIds || selectedIds.has(product.id));
  const liveIds = new Set(products.map(product => product.id));
  const issues = [...(source.issues || [])];
  if (selectedIds && [...selectedIds].some(id => !products.some(product => product.id === id))) {
    issues.push('Одне з вибраних виробів більше не існує.');
  }
  const hardware = (source.hardware || []).filter(item => item.productId == null || liveIds.has(item.productId));
  if (selectedIds && products.length !== source.products.length && hardware.some(item => item.productId == null)) {
    issues.push('Для частини фурнітури не встановлено зв’язок з виробом.');
  }
  const sourceIds = new Set(source.products.map(product => product.id));
  const operations = (source.operations || []).filter(operation => {
    if (sourceIds.has(operation?.productId)) return liveIds.has(operation.productId);
    issues.push('Присадка без прив’язки до виробу.');
    return false;
  });
  return {project: source.project, materials: source.materials, products, hardware, operations, issues};
}

export function runManufacturingExport(registry, supplier, version, model, options) {
  const adapter = registry.get(supplier, version);
  if (!adapter) throw new Error('Unknown supplier format');
  const operations = model.operations || [];
  const drillingIssues = productionDrillingIssues(operations, model.products);
  if (operations.length && adapter.supportsUniversalDrilling !== true) {
    drillingIssues.push('Формат постачальника не підтримує універсальну присадку.');
  }
  const {data, issues} = adapter.build(drillingIssues.length ? {...model, operations:[]} : model, options);
  const errors = [...new Set([...model.issues, ...drillingIssues, ...issues, ...adapter.validate(data)])];
  const status = errors.length ? 'Development' : 'Local validation passed';
  return {data, errors, status, json: errors.length ? null : JSON.stringify(data, null, 2)};
}

// Coordinates in a flat panel frame viewed from the front. Reflection precedes CCW rotation.
export function transformPanelPoint(point, length, height, {turns = 0, mirror = false} = {}) {
  const x = mirror ? length - point.x : point.x;
  const y = point.y;
  switch (turns) {
    case 0: return {x, y};
    case 1: return {x: height - y, y: x};
    case 2: return {x: length - x, y: height - y};
    case 3: return {x: y, y: length - x};
    default: throw new RangeError('Expected 0–3 quarter turns');
  }
}
