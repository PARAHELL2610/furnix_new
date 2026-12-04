// What an edit of one cabinet would do, found by comparing the project inputs before and after it.
// `rules` are the editor's own calculations; nothing here changes either state.

const SIZE = ['length', 'width', 'thickness', 'x', 'y', 'z'];
export const SIZE_LABELS = Object.freeze({ length: 'довжина', width: 'ширина', thickness: 'толщина', x: 'X', y: 'Y', z: 'Z' });

export const PARAMETER_LABELS = Object.freeze({
  width: 'Ширина', height: 'Висота', depth: 'Глибина', thickness: 'Товщина плити', shelves: 'Полиці',
  dividerCount: 'Перегородки', doors: 'Фасади', drawers: 'Шухляди', color: 'Матеріал корпуса', back: 'Задня стінка',
});

const shown = value => value === true ? 'так' : value === false ? 'ні' : String(value);

export function parameterChanges(before, after, rules) {
  const read = (parameters, key) => key === 'dividerCount' ? rules.dividers(parameters) : key === 'back' ? !!parameters.back : parameters[key];
  return Object.entries(PARAMETER_LABELS).flatMap(([key, label]) => {
    const [from, to] = [read(before, key), read(after, key)];
    return from === to ? [] : [{ key, label, from: shown(from), to: shown(to) }];
  });
}

const sameSize = (a, b) => ['length', 'width', 'thickness'].every(key => a[key] === b[key]);
const differs = (a, b) => SIZE.filter(key => Math.abs(a[key] - b[key]) > 0.001);

function manualEdits(before, after, rules) {
  const was = new Map(rules.parametric(before).map(part => [part.id, part]));
  const will = new Map(rules.parametric(after).map(part => [part.id, part]));
  return Object.entries(after.overrides || {}).flatMap(([partId, override]) => {
    const from = was.get(partId), to = will.get(partId);
    // Only edits whose parametric value moves need a decision; the others keep meaning what they meant.
    if (!from || !to || !differs(from, to).length) return [];
    const fields = differs({ ...to, ...override }, to);
    return fields.length ? [{ partId, name: override.name ?? to.name,
      values: fields.map(key => ({ key, label: SIZE_LABELS[key], kept: override[key], recalculated: to[key] })) }] : [];
  });
}

export function describeChange(base, next, productId, rules) {
  const before = base.products.find(product => product.id === productId);
  const after = next.products.find(product => product.id === productId);
  const oldParts = rules.parts(before), newParts = rules.parts(after);
  const newById = new Map(newParts.map(part => [part.id, part]));
  const oldById = new Map(oldParts.map(part => [part.id, part]));
  const removed = oldParts.filter(part => !newById.has(part.id)).map(part => part.name);
  const added = newParts.filter(part => !oldById.has(part.id)).map(part => part.name);
  const resized = newParts.filter(part => oldById.has(part.id) && !sameSize(oldById.get(part.id), part)).map(part => part.name);

  const alive = (parts, operation) => !!rules.findPart(parts, operation.targetPartId);
  const lostOperations = next.resources.assemblyPlan.operations
    .filter(operation => operation.productId === productId && !alive(newParts, operation) &&
      base.resources.assemblyPlan.operations.some(item => item.id === operation.id && alive(oldParts, item)))
    .map(operation => operation.name);

  const ids = list => new Set((list || []).map(item => item.id));
  const keptJoints = ids(after.connections), keptFasteners = ids(after.hardwareComponents);
  const removedJoints = (before.connections || []).filter(item => !keptJoints.has(item.id)).map(item => item.name);
  const removedFasteners = (before.hardwareComponents || []).filter(item => !keptFasteners.has(item.id)).length;
  const brokenJoints = (after.connections || []).filter(item => {
    const old = (before.connections || []).find(other => other.id === item.id);
    return old && !rules.jointError(before, old) && rules.jointError(after, item);
  }).map(item => item.name);

  const known = new Set(rules.issues(base));
  const newIssues = rules.issues(next).filter(issue => !known.has(issue));
  const edits = manualEdits(before, after, rules);
  const result = {
    parameters: parameterChanges(before.parameters, after.parameters, rules),
    count: { from: oldParts.length, to: newParts.length },
    removed, added, resized, lostOperations, removedJoints, removedFasteners, brokenJoints,
    manualEdits: edits, newIssues,
  };
  // Pure size changes without consequences are applied at once.
  result.significant = [removed, lostOperations, removedJoints, brokenJoints, edits, newIssues].some(list => list.length) ||
    removedFasteners > 0;
  return result;
}

export function describeNewCabinet(base, next, productId, rules) {
  const product = next.products.find(item => item.id === productId);
  const parts = rules.parts(product);
  const known = new Set(rules.issues(base));
  const neighbour = base.products.at(-1)?.name ?? null;
  return {
    count: parts.length,
    area: parts.filter(part => part.material !== 'ХДФ').reduce((sum, part) => sum + part.length * part.width / 1e6, 0),
    neighbour,
    newIssues: rules.issues(next).filter(issue => !known.has(issue)),
  };
}

// The user's choice to recalculate a manual edit. An edit that also sets material or edges keeps them.
export function recalculateOverride(product, partId, rules) {
  const override = product.overrides?.[partId];
  if (!override) return;
  if (override.material === undefined && override.edges === undefined && !override.extensions) {
    delete product.overrides[partId];
    return;
  }
  const part = rules.parametric(product).find(item => item.id === partId);
  if (part) for (const key of SIZE) override[key] = part[key];
}
