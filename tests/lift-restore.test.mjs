import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { compareRestored, planRestore, restorableSystems, restoreReport } from '../lift-restore.mjs';

const sources = ['lift-calculator.js', 'hafele-free-flap.js', 'hafele-free-flap-17.js']
  .map(name => fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8')).join('\n');

test('every restorable system maps to fields that exist in its form', () => {
  assert.deepEqual(restorableSystems, ['giff', 'hafele-free-space', 'hafele-free-flap-1.7-c', 'hafele-free-flap-3.15']);
  for (const system of restorableSystems) {
    const plan = planRestore({ system, inputs: {} });
    assert.ok(plan.supported);
    for (const { id } of plan.values) assert.ok(sources.includes('id="' + id + '"'), id);
    assert.deepEqual(plan.missing, plan.values.map(item => item.name));
    assert.ok(plan.values.every(item => item.value === undefined));
  }
});

test('every input saved by a calculator has a field', () => {
  const saved = {
    giff: ['material', 'heightMm', 'widthMm', 'color'],
    'hafele-free-space': ['series', 'cabinetHeightMm', 'cabinetWidthMm', 'innerDepthMm', 'massMode', 'manualMassKg', 'frontHeightMm',
      'frontWidthMm', 'material', 'handleMassKg', 'extraMassKg', 'frontThicknessMm', 'topPanelThicknessMm', 'openingAngleDeg', 'facadeType', 'color'],
    'hafele-free-flap-1.7-c': ['cabinetHeightMm', 'totalFacadeMassKg', 'frontHeightMm', 'frontWidthMm', 'mode', 'massElements', 'openingAngleDeg',
      'quantity', 'thicknessMm', 'densityKgM3', 'densitySource', 'handlesTotalMassKg', 'otherAddedMassKg', 'facadeType'],
    'hafele-free-flap-3.15': ['cabinetHeightMm', 'totalFacadeMassKg', 'cabinetDepthMm', 'frontHeightMm', 'frontWidthMm', 'thicknessMm',
      'densityKgM3', 'densitySource', 'handlesTotalMassKg', 'otherIncludedMassKg', 'facadeType', 'openingMethod', 'openingAngleDeg'],
  };
  for (const [system, names] of Object.entries(saved)) {
    const plan = planRestore({ system, inputs: Object.fromEntries(names.map((name, i) => [name, i])) });
    assert.deepEqual(plan.missing, [], system);
  }
});

test('incomplete and unsupported snapshots are reported, never silently completed', () => {
  const legacy = planRestore({ system: 'hafele-free-space', inputs: { series: '1.11', massOrigin: 'manual', selectionMassKg: 4.5 } });
  assert.equal(legacy.values.find(item => item.name === 'manualMassKg').value, '4.5');
  assert.ok(legacy.missing.includes('manualMassKg'));
  assert.ok(restoreReport(legacy, []).includes('manualMassKg'));
  assert.equal(planRestore({ system: 'blum', systemName: 'BLUM', inputs: {} }).supported, false);
  assert.equal(planRestore({ system: 'giff' }).supported, false);
});

test('the recalculated result is compared with the saved one', () => {
  const record = { summary: 'a', datasetVersion: '1', candidate: { modelName: 'M', article: 'x', quantity: 2 } };
  const current = { summary: 'a', datasetVersion: '1', candidates: [{ modelName: 'M', article: 'x', quantity: 2 }] };
  assert.deepEqual(compareRestored(record, current), []);
  assert.equal(compareRestored(record, { ...current, summary: 'b', datasetVersion: '2' }).length, 2);
  assert.equal(compareRestored(record, { ...current, candidates: [] }).length, 1);
  assert.equal(compareRestored(record, null).length, 1);
});
