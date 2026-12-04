import test from 'node:test';
import assert from 'node:assert/strict';
import { activatePanelIdentity, copyPanelIdentity, decodePanelKey, panelSlots, reconcilePanels, validPanelIdentity } from '../panel-identity.mjs';
import { KNOWN_KEYS, activeExternal, collectExtensions, exportV4, externalDependencies, unknownParameters } from '../project-format.mjs';
import { insertPanel, newLayout, removePanel } from '../sketch-mode.js';

const counter = () => { let n = 0; return () => `t${++n}`; };

test('unknown fields stay on their owner, including prototype names, through v5 re-reading', () => {
  const source = JSON.parse('{"id":"p","__proto__":{"polluted":1},"note":"x","hardwareBom":{}}');
  const first = collectExtensions(source, KNOWN_KEYS.product, 4);
  assert.deepEqual(first.map(([key]) => key), ['__proto__', 'note']);
  assert.equal({}.polluted, undefined);
  const reread = collectExtensions(JSON.parse(JSON.stringify({ id: 'p', extensions: first })), KNOWN_KEYS.product, 5);
  assert.deepEqual(reread, first);
  assert.deepEqual(collectExtensions({ extensions: 'legacy value' }, KNOWN_KEYS.product, 4), [['extensions', 'legacy value']]);
  assert.throws(() => collectExtensions({ extensions: 'bad' }, KNOWN_KEYS.product, 5));
  assert.deepEqual(unknownParameters({ width: 1, dividerCount: 2, vendor: 'a' }), { vendor: 'a' });
});

test('sketch panels keep tokens while they live and a reused name receives a new key', () => {
  const uuid = counter();
  const base = { width: 900, height: 900, depth: 500, thickness: 18, shelves: 0, divider: false, doors: 0, drawers: 0, back: false };
  const first = insertPanel({ ...base, layout: newLayout() }, 'n1', 'y', 450);
  const product = { id: 'product-1', parameters: { ...base, layout: first.layout }, overrides: {}, connections: [], hardwareComponents: [] };
  activatePanelIdentity(product, [], uuid);
  const keyOf = name => panelSlots(product.parameters.panelIdentity, product.parameters.layout).find(slot => slot.name === name)?.key;
  const old = keyOf(first.name);
  assert.equal(decodePanelKey(old).role, 'shelf');
  assert.equal(validPanelIdentity(product.parameters.panelIdentity), true);

  const clone = structuredClone(product);
  const map = copyPanelIdentity(product, clone, uuid);
  assert.notEqual(map.get(old), old);

  product.connections = [{ partA: old, partB: keyOf('Дно'), componentIds: [] }];
  product.parameters = { ...product.parameters, layout: removePanel(product.parameters, first.name) };
  assert.equal(reconcilePanels(product, uuid), true);
  assert.deepEqual(product.connections, []);
  const opening = product.parameters.layout.root.id;
  const again = insertPanel(product.parameters, opening, 'y', 450);
  product.parameters = { ...product.parameters, layout: again.layout };
  reconcilePanels(product, uuid);
  assert.equal(again.name, first.name);
  assert.notEqual(keyOf(again.name), old);
});

test('v4 export maps live links, lists losses and refuses lost targets without consent', () => {
  const product = { id: 'product-1', name: 'A', parameters: { shelves: 2, dividerCount: 0, doors: 0, drawers: 0, back: false, vendor: 1 },
    overrides: {}, customParts: [], connections: [], hardwareComponents: [], extensions: [['extra', 1]] };
  activatePanelIdentity(product, [], counter());
  const live = panelSlots(product.parameters.panelIdentity).find(slot => slot.name === 'Полка 1').key;
  const document = { version: 5, products: [product], history: [{ revision: 1 }], extensions: [['top', 2]], diagnostics: [],
    settings: {}, resources: { assemblyPlan: { operations: [
      { id: 'a', name: 'live', productId: 'product-1', targetPartId: live, dependsOn: [] },
      { id: 'b', name: 'lost', productId: 'product-1', targetPartId: 'p1:x:shelf:y', dependsOn: ['a'] },
      { id: 'c', name: 'after', productId: 'product-1', targetPartId: live, dependsOn: ['b'] },
    ] } } };
  const before = JSON.stringify(document);
  const parts = new Map([['product-1', new Set([live])]]);
  const refused = exportV4(document, parts);
  assert.equal(refused.data, null);
  assert.deepEqual(refused.blockers.map(item => item.operationId), ['b']);
  const { data, losses } = exportV4(document, parts, { excludeLost: true });
  assert.equal(JSON.stringify(document), before);
  assert.equal(data.version, 4);
  assert.equal(data.products[0].parameters.panelIdentity, undefined);
  assert.deepEqual(data.resources.assemblyPlan.operations.map(o => [o.id, decodeURIComponent(o.targetPartId), o.dependsOn]),
    [['a', 'part-Полка 1', []], ['c', 'part-Полка 1', []]]);
  for (const word of ['extra', 'top', 'vendor', 'lost', 'Історія']) assert.ok(losses.some(text => text.includes(word)), word);
});

test('a copy depending on another cabinet is recorded until the dependency is gone', () => {
  const copies = [{ id: 'n1', productId: 'copy', dependsOn: ['n2', 'outside'] }, { id: 'n2', productId: 'copy', dependsOn: [] }];
  const diagnostics = externalDependencies(copies, 'source');
  assert.deepEqual(diagnostics.map(item => [item.code, item.reference]), [['EXTERNAL_DEPENDENCY', 'outside']]);
  assert.equal(activeExternal(diagnostics, copies).length, 1);
  assert.equal(activeExternal(diagnostics, [{ ...copies[0], dependsOn: [] }]).length, 0);
});
