import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  calculateHingeBom,
  hardwareBomCsv,
  parseHingeRules,
  projectHardwareBom,
  validHingeGeometry,
  validateHingeRules,
} from '../hardware-bom-engine.mjs';

const draft = JSON.parse(fs.readFileSync(new URL('./fixtures/blum-novyj-korpus-hinge-rules.json', import.meta.url), 'utf8'));

function product(overrides = {}) {
  return {
    id: 'hinge-case-1',
    type: 'cabinet',
    parameters: {
      width: 1200,
      height: 1600,
      depth: 600,
      thickness: 18,
      doors: 2,
      drawers: 0,
      hingeSelection: {
        manufacturer: 'Blum',
        system: 'CLIP top BLUMOTION',
        model: '71B3550',
        variant: 'Novyj-korpus',
      },
      hingeGeometry: { mounting: 'overlay', doorLayout: 'mirrored-pair', mirrored: true },
      ...overrides,
    },
    hardwareComponents: [],
    overrides: {},
    customParts: [],
  };
}

function validReviewedRules() {
  const rules = structuredClone(draft);
  rules.rules[0].review = {
    status: 'VALIDATED',
    independentConfirmation: true,
    evidence: 'Independent fixture comparison',
  };
  return rules;
}

test('hinge contract selects the exact Blum control configuration and preserves package quantities', () => {
  const rules = parseHingeRules(draft);
  const bom = calculateHingeBom(product({ hingeRuleSet: rules }), rules);
  assert.equal(bom.rule.id, 'blum-novyj-korpus-71b3550-hinge-set');
  assert.equal(bom.status, 'UNVERIFIED');
  assert.equal(bom.exportReady, false);
  assert.deepEqual(bom.components.map(item => [item.article, item.quantity]), [
    ['71B3550', 6], ['173H7100', 6], ['70.1503.BP', 6],
  ]);
  assert.equal(rules.rules[0].source.sha256, 'ccebd89fe3caef6f78de26670b4df9b33b02dd2ef754464e99f07973dac3f7ee');
  assert.deepEqual(bom.rule.fastening, { pilotDepth: 3, basis: 'current-working-setting', independentConfirmation: false });
  assert.equal('drilling' in rules.rules[0], false);
  assert.equal('machining' in rules.rules[0], false);
});

test('hinge contract rejects an out-of-range cabinet', () => {
  const bom = calculateHingeBom(product({ width: 1201 }), draft);
  assert.equal(bom.rule, null);
  assert.match(bom.issues[0], /No hinge rule covers/);
});

test('hinge contract rejects unsupported geometry', () => {
  const bom = calculateHingeBom(product({ hingeGeometry: { mounting: 'inset', doorLayout: 'mirrored-pair', mirrored: true } }), draft);
  assert.equal(bom.rule, null);
  assert.match(bom.issues[0], /No hinge rule covers/);
});

test('hinge contract explicitly validates unsupported geometry before rule matching', () => {
  assert.equal(validHingeGeometry({ mounting: 'unsupported', doorLayout: 'single', mirrored: false }), false);
  const bom = calculateHingeBom(product({ hingeGeometry: { mounting: 'unsupported', doorLayout: 'single', mirrored: false } }), draft);
  assert.equal(bom.rule, null);
  assert.match(bom.issues[0], /Unsupported hinge geometry/);
});

test('single left and right doors retain their hand and do not become mirrored pairs', () => {
  for (const [hand, side] of [['left', 'left'], ['right', 'right']]) {
    const rules = validReviewedRules();
    rules.rules[0].scope.doors = [1, 1];
    rules.rules[0].geometry = { mounting: 'overlay', doorLayout: 'single', mirrored: false };
    rules.rules[0].components = [{ id: hand, article: `H-${hand}`, name: `${hand} hinge`, kind: 'purchase', hand, unit: 'pcs', basis: 'per-door', quantity: 1 }];
    const bom = calculateHingeBom(product({
      doors: 1,
      hingeGeometry: { mounting: 'overlay', doorLayout: 'single', mirrored: false },
      hingeSelection: { manufacturer: 'Blum', system: 'CLIP top BLUMOTION', model: '71B3550', variant: 'Novyj-korpus', side },
    }), rules);
    assert.equal(bom.status, 'PASS');
    assert.equal(bom.components[0].hand, hand);
    assert.equal(bom.components[0].quantity, 1);
    assert.equal(bom.input.geometry.doorLayout, 'single');
  }
});

test('hinge export remains blocked without independent confirmation', () => {
  const rules = structuredClone(draft);
  rules.rules[0].review = { status: 'DOCUMENTED', independentConfirmation: false, evidence: 'BXF2 only' };
  assert.equal(validateHingeRules(rules).length, 0);
  const bom = calculateHingeBom(product(), rules);
  assert.equal(bom.status, 'DOCUMENTED');
  assert.equal(bom.exportReady, false);
  assert.match(bom.issues.join(' '), /Independent confirmation/);
});

test('hinge components retain left, right, pair hands and pcs/pr/set units', () => {
  const rules = validReviewedRules();
  rules.rules[0].components = [
    { id: 'left', article: 'H-L', name: 'Left', kind: 'purchase', hand: 'left', unit: 'pcs', basis: 'per-cabinet', quantity: 1 },
    { id: 'right', article: 'H-R', name: 'Right', kind: 'purchase', hand: 'right', unit: 'pr', basis: 'per-cabinet', quantity: 1 },
    { id: 'pair', article: 'H-P', name: 'Pair', kind: 'purchase', hand: 'pair', unit: 'set', basis: 'per-cabinet', quantity: 1 },
  ];
  const bom = calculateHingeBom(product(), rules);
  assert.equal(bom.status, 'PASS');
  assert.deepEqual(bom.components.map(item => item.hand), ['left', 'right', 'pair']);
  assert.deepEqual(bom.components.map(item => item.unit), ['pcs', 'pr', 'set']);
});

test('UNVERIFIED and CONFLICT hinge packages cannot export through either aggregate path', () => {
  for (const status of ['UNVERIFIED', 'CONFLICT']) {
    const rules = structuredClone(draft);
    rules.rules[0].review.status = status;
    const p = product({ hingeRuleSet: rules });
    const project = projectHardwareBom([p]);
    assert.equal(project.exportReady, false);
    assert.throws(() => hardwareBomCsv(project), /UNVERIFIED/);
    assert.ok(project.lines.some(row => row.article === '71B3550'));
  }
});
