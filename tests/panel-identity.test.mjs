import test from 'node:test';
import assert from 'node:assert/strict';
import { createUndoHistory } from '../project-history.js';
import { createManufacturingModel, runManufacturingExport } from '../manufacturing/core.mjs';
import {
  copyGroup, createRegistry, decodePanelKey, diagnoseOperations, diagnosticIssue,
  encodePanelKey, issuePanel, registryKeys, removePanel,
} from '../panel-identity.mjs';

const counter = () => { let n = 0; return () => `u${++n}`; };
function shelves(productId, count, uuid) {
  let registry = createRegistry(productId);
  const keys = [];
  for (let i = 0; i < count; i++) {
    const issued = issuePanel(registry, 'shelf', { uuid });
    registry = issued.registry;
    keys.push(issued.key);
  }
  return { registry, keys };
}

test('keys round-trip and reject names, unknown roles and extra segments', () => {
  const address = { productId: 'product-1', role: 'shelf', instanceId: 'a' };
  assert.deepEqual(decodePanelKey(encodePanelKey(address)), address);
  for (const bad of ['part-%D0%9F', 'p1:a:Shelf:b', 'p1:a:shelf:b:c', 'p1::shelf:b']) {
    assert.equal(decodePanelKey(bad), null);
  }
  assert.throws(() => encodePanelKey({ ...address, instanceId: 'a:b' }));
});

test('middle shelf: delete, recreate in place, undo/redo, reopen and block export', () => {
  const uuid = counter();
  const { registry, keys } = shelves('product-1', 3, uuid);
  let state = { registries: [registry], operations: [{ id: 'op-1', productId: 'product-1', targetPartId: keys[1], dependsOn: [] }] };
  const history = createUndoHistory({ serialize: () => JSON.stringify(state), restore: saved => { state = JSON.parse(saved); } });
  history.observe();

  state = { ...state, registries: [removePanel(state.registries[0], keys[1])] };
  history.observe();
  const created = issuePanel(state.registries[0], 'shelf', { at: 1, uuid });
  state = { ...state, registries: [created.registry] };
  history.observe();

  assert.ok(!keys.includes(created.key));
  assert.deepEqual(registryKeys(state.registries[0]), [keys[0], created.key, keys[2]]);
  const [diagnostic] = diagnoseOperations(state.operations, state.registries);
  assert.equal(diagnostic.code, 'ORPHANED_REFERENCE');
  assert.equal(diagnostic.targetPartId, keys[1]);

  history.undo(); history.undo();
  assert.deepEqual(registryKeys(state.registries[0]), keys);
  assert.deepEqual(diagnoseOperations(state.operations, state.registries), []);
  history.redo(); history.redo();
  assert.equal(registryKeys(state.registries[0])[1], created.key);

  state = JSON.parse(JSON.stringify(state));
  const issues = diagnoseOperations(state.operations, state.registries).map(diagnosticIssue);
  assert.equal(issues.length, 1);
  assert.ok(issues[0].includes(keys[1]));
  const adapter = { supplier: 's', version: '1', build: () => ({ data: {}, issues: [] }), validate: () => [] };
  const model = createManufacturingModel({ products: [{ id: 'product-1' }], issues });
  const result = runManufacturingExport({ get: () => adapter }, 's', '1', model);
  assert.equal(result.json, null);
  assert.deepEqual(result.errors, issues);
});

test('a branch after undo issues a fresh key', () => {
  const { registry } = shelves('product-1', 1, () => 'first');
  const a = issuePanel(registry, 'shelf');
  const b = issuePanel(registry, 'shelf');
  assert.notEqual(a.key, b.key);
});

test('group copy maps every internal reference and keeps external ones raw', () => {
  const uuid = counter();
  const a = shelves('product-a', 2, uuid), b = shelves('product-b', 1, uuid), c = shelves('product-c', 1, uuid);
  const operations = [
    { id: 'op-a', productId: 'product-a', targetPartId: a.keys[0], dependsOn: [] },
    { id: 'op-b', productId: 'product-b', targetPartId: b.keys[0], dependsOn: ['op-a', 'op-c'] },
    { id: 'op-c', productId: 'product-c', targetPartId: c.keys[0], dependsOn: [] },
    { id: 'op-lost', productId: 'product-a', targetPartId: c.keys[0], dependsOn: [] },
  ];
  const input = { registries: [a.registry, b.registry, c.registry], operations };
  const before = JSON.stringify(input);
  const copy = copyGroup(input, ['product-a', 'product-b'], { uuid });

  assert.equal(JSON.stringify(input), before);
  assert.equal(copy.map.panels.size, 3);
  assert.equal(copy.operations[0].targetPartId, copy.map.panels.get(a.keys[0]));
  assert.equal(copy.operations[1].dependsOn[0], copy.operations[0].id);
  assert.deepEqual(copy.diagnostics.map(d => [d.path, d.targetPartId]),
    [['dependsOn/1', 'op-c'], ['targetPartId', c.keys[0]]]);
  assert.ok(copy.diagnostics.every(d => d.blocksProduction));
  assert.throws(() => copyGroup(input, ['missing']));
  assert.throws(() => copyGroup(input, ['product-a'], { uuid: () => 'same' }), /collision/);
});
