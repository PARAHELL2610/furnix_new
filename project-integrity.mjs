// Integrity errors reject a transaction. Engineering warnings, broken joints, lost operation targets and
// external dependencies are not listed here: they stay in the draft and block production.
import { reconcilePanels, validPanelIdentity } from './panel-identity.mjs';
import { syncHardwareBom } from './hardware-bom-engine.mjs';
import { countertopError } from './countertop.mjs';

// Writes that follow every edit. They run on the candidate, so a rejected edit leaves no trace.
export function createNormalizer({ uuid, syncBom = syncHardwareBom } = {}) {
  return state => {
    for (const product of state.products) {
      if (product.parameters?.panelIdentity) reconcilePanels(product, uuid);
      if (product.type === 'cabinet') syncBom(product);
    }
  };
}

function duplicates(code, owner, ids) {
  const seen = new Set();
  return ids.filter(id => seen.has(id) || !seen.add(id))
    .map(id => ({ code, owner: `${owner}${id}`, message: `Повторюваний ідентифікатор: ${id}` }));
}

// The geometric and structural rules live in the editor and are provided by the caller.
export function createIntegrityCheck({ validCabinet, validPlacement, validPart, validPlan }) {
  return state => {
    const errors = [
      ...duplicates('DUPLICATE_PRODUCT_ID', '', state.products.map(product => product.id)),
      ...duplicates('DUPLICATE_PRODUCT_KEY', '', state.products.map(product => product.parameters?.panelIdentity?.productKey).filter(Boolean)),
    ];
    if (!state.products.length && !state.countertop) errors.push({ code: 'EMPTY_PROJECT', message: 'У проєкті має залишитися хоча б один виріб.' });
    if (state.countertop) {
      const message = countertopError(state.countertop);
      if (message) errors.push({ code: 'INVALID_COUNTERTOP', message });
    }
    for (const product of state.products) {
      const fail = (code, owner, message) => errors.push({ code, owner: `${product.id}/${owner}`, message: `${product.name}: ${message}` });
      if (!validCabinet(product.parameters)) fail('INVALID_PARAMETERS', '', 'неприпустимі параметри корпуса.');
      if (!validPlacement(product)) fail('INVALID_PLACEMENT', '', 'неприпустимі координати або поворот.');
      const identity = product.parameters?.panelIdentity;
      if (identity && !validPanelIdentity(identity)) fail('INVALID_PANEL_IDENTITY', '', 'пошкоджені ключі панелей.');
      for (const part of product.customParts) {
        if (!validPart(part)) fail('INVALID_PART', part.id, `неприпустима деталь ${part.name}.`);
      }
      errors.push(...duplicates('DUPLICATE_PART_ID', `${product.id}/`, product.customParts.map(part => part.id)),
        ...duplicates('DUPLICATE_COMPONENT_ID', `${product.id}/`, (product.hardwareComponents || []).map(item => item.id)),
        ...duplicates('DUPLICATE_CONNECTION_ID', `${product.id}/`, product.connections.map(item => item.id)));
    }
    const plan = state.resources.assemblyPlan;
    errors.push(...duplicates('DUPLICATE_OPERATION_ID', '', plan.operations.map(operation => operation.id)));
    if (!validPlan(plan)) errors.push({ code: 'INVALID_PLAN', message: 'План складання містить неприпустимі операції.' });
    return errors;
  };
}
