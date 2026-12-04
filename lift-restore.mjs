// FUR-04: puts a saved lift calculation back into its form. Nothing in the project is changed.
// Each pair is [name stored in the snapshot, id of the form field].
const FORMS = Object.freeze({
  giff: { system: 'giff', fields: [
    ['material', 'lift-material'], ['heightMm', 'lift-height'], ['widthMm', 'lift-width'], ['color', 'lift-color'],
  ] },
  'hafele-free-space': { system: 'hafele', fields: [
    ['series', 'hafele-series'], ['cabinetHeightMm', 'hafele-kh'], ['cabinetWidthMm', 'hafele-cabinet-width'],
    ['innerDepthMm', 'hafele-depth'], ['massMode', 'hafele-mass-mode'], ['manualMassKg', 'hafele-mass'],
    ['frontHeightMm', 'hafele-front-height'], ['frontWidthMm', 'hafele-front-width'], ['material', 'hafele-material'],
    ['handleMassKg', 'hafele-handle-mass'], ['extraMassKg', 'hafele-extra-mass'],
    ['frontThicknessMm', 'hafele-front-thickness'], ['topPanelThicknessMm', 'hafele-top-thickness'],
    ['openingAngleDeg', 'hafele-angle'], ['facadeType', 'hafele-front-type'], ['color', 'hafele-color'],
  ] },
  'hafele-free-flap-1.7-c': { system: 'hafele-free-flap', series: '1.7', origin: 'flap17-mass',
    refresh: 'flap17-mass-mode', fields: [
      ['cabinetHeightMm', 'flap17-kh'], ['totalFacadeMassKg', 'flap17-mass'], ['frontHeightMm', 'flap17-front-height'],
      ['frontWidthMm', 'flap17-front-width'], ['mode', 'flap17-mass-mode'], ['massElements', 'flap17-mass-elements'],
      ['openingAngleDeg', 'flap17-angle'], ['quantity', 'flap17-quantity'], ['thicknessMm', 'flap17-thickness'],
      ['densityKgM3', 'flap17-density'], ['densitySource', 'flap17-density-source'],
      ['handlesTotalMassKg', 'flap17-handles'], ['otherAddedMassKg', 'flap17-other'], ['facadeType', 'flap17-facade-type'],
    ] },
  'hafele-free-flap-3.15': { system: 'hafele-free-flap', series: '3.15', origin: 'flap-total-mass', fields: [
    ['cabinetHeightMm', 'flap-kh'], ['totalFacadeMassKg', 'flap-total-mass'], ['cabinetDepthMm', 'flap-depth'],
    ['frontHeightMm', 'flap-front-height'], ['frontWidthMm', 'flap-front-width'], ['thicknessMm', 'flap-thickness'],
    ['densityKgM3', 'flap-density'], ['densitySource', 'flap-density-source'],
    ['handlesTotalMassKg', 'flap-handles-mass'], ['otherIncludedMassKg', 'flap-other-mass'],
    ['facadeType', 'flap-facade-type'], ['openingMethod', 'flap-opening'], ['openingAngleDeg', 'flap-angle'],
  ] },
});

export const restorableSystems = Object.keys(FORMS);

// `values` holds a field for every id of the form: `undefined` means the snapshot does not have it
// and the field returns to its default, so nothing from an earlier calculation leaks in.
export function planRestore(record) {
  const form = FORMS[record?.system];
  if (!form || !record.inputs || typeof record.inputs !== 'object') {
    return { supported: false, reason: `Розрахунок системи «${record?.systemName ?? record?.system ?? 'невідомо'}» не можна повернути у форму.` };
  }
  const inputs = { ...record.inputs };
  // Older Free Space snapshots stored only the mass used for the selection.
  if (record.system === 'hafele-free-space' && inputs.massMode === undefined &&
      inputs.massOrigin === 'manual' && inputs.selectionMassKg !== undefined) {
    inputs.manualMassKg ??= inputs.selectionMassKg;
  }
  const values = form.fields.map(([name, id]) => ({ name, id, value: inputs[name] === undefined || inputs[name] === null ? undefined : String(inputs[name]) }));
  return {
    supported: true,
    system: form.system,
    series: form.series ?? null,
    refresh: form.refresh ?? null,
    origin: form.origin && inputs.massOrigin ? { id: form.origin, value: String(inputs.massOrigin) } : null,
    values,
    missing: form.fields.map(([name]) => name).filter(name => record.inputs[name] === undefined),
  };
}

const described = candidate => candidate ? [candidate.modelName, candidate.article ?? '', candidate.quantity ?? ''].join(' | ') : '';

// The candidate of the recalculated form that corresponds to the saved one.
export function matchingCandidate(record, current) {
  return (current?.candidates ?? []).findIndex(item =>
    item.modelName === record.candidate?.modelName && (item.article ?? null) === (record.candidate?.article ?? null));
}

export function compareRestored(record, current) {
  if (!current) return ['Форма не дала результату підбору.'];
  const differences = [];
  const index = matchingCandidate(record, current);
  if (index < 0) differences.push(`Збережена модель «${record.candidate?.modelName}» у новому результаті відсутня.`);
  else if (described(current.candidates[index]) !== described(record.candidate)) {
    differences.push(`Модель, артикул або кількість: було ${described(record.candidate)}, стало ${described(current.candidates[index])}.`);
  }
  if (current.summary !== record.summary) differences.push(`Підсумок: було «${record.summary}», стало «${current.summary}».`);
  if (record.datasetVersion && current.datasetVersion && record.datasetVersion !== current.datasetVersion) {
    differences.push(`Версія таблиць: розрахунок ${record.datasetVersion}, зараз ${current.datasetVersion}.`);
  }
  return differences;
}

export function restoreReport(plan, differences) {
  const parts = [];
  if (plan.missing.length) parts.push(`У збереженому розрахунку немає значень: ${plan.missing.join(', ')}.`);
  parts.push(differences.length ? `Результат відрізняється. ${differences.join(' ')}` : 'Результат збігається зі збереженим.');
  return `Розрахунок повернуто у форму. ${parts.join(' ')}`;
}
