import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildCases } from './support/stage2-cases.mjs';

const read = name => JSON.parse(fs.readFileSync(new URL(`fixtures/stage2/${name}`, import.meta.url), 'utf8'));
const baseline = read('baseline.json');
const manual = read('manual-expectations.json');
const current = await buildCases();

test('every baseline case reproduces parts, operations, hardware results and issues', () => {
  assert.deepEqual(current.skippedTemplates, baseline.skippedTemplates);
  assert.deepEqual(Object.keys(current.cases), Object.keys(baseline.cases));
  for (const [name, expected] of Object.entries(baseline.cases)) assert.deepEqual(current.cases[name], expected, name);
});

test('a second calculation of the same inputs is identical', async () => {
  assert.deepEqual((await buildCases()).cases, current.cases);
});

test('selected cases match dimensions calculated by hand', () => {
  for (const [name, expected] of Object.entries(manual)) {
    if (name === 'source') continue;
    const [product] = current.cases[name].products;
    assert.equal(product.generated.length, expected.count, name);
    assert.deepEqual(product.generated.map(part => part.slice(0, 4)), expected.parts, name);
  }
});

test('the baseline covers the inputs named by the stage 2 plan', () => {
  const names = Object.keys(baseline.cases);
  assert.equal(names.filter(name => name.startsWith('template-')).length, 42);
  for (const name of ['demo', 'demo-draft-plan', 'sketch', 'precision-3860-2SB', 'file-v1', 'file-v2', 'file-v3', 'file-v4']) {
    assert.ok(names.includes(name), name);
  }
  assert.equal(baseline.cases['demo-draft-plan'].operations.length, 12);
  assert.ok(baseline.cases['demo-draft-plan'].operations.every(operation => operation[2] !== 'LOST'));
});
