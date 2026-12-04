import test from 'node:test';
import assert from 'node:assert/strict';
import { createManufacturingModel, runManufacturingExport, SupplierRegistry } from '../manufacturing/core.mjs';
import { drillingOperation, importHardwareCatalog, verification } from '../hardware-machining.mjs';
import { rectangularPanelFrame, panelDirectionToModel, panelPointToModel } from '../panel-frame.mjs';
import { blumReferenceCatalog } from '../hinge-installation.mjs';

const panel = {id:'facade', length:1594, width:595.5, thickness:18, orientation:'front'};
const products = [{id:'cabinet', parts:[panel]}];
const source = {document:'Novyj-korpus.bxf2', version:'2.3', locator:'ID00006'};

function cup(center = [0, 0, 0]) {
  const frame = rectangularPanelFrame(panel, center);
  return drillingOperation({productId:'cabinet', partId:panel.id, instance:'hinge-1', feature:'cup',
    frame, point:panelPointToModel(frame, [80,21.5,-9]), direction:panelDirectionToModel(frame,[0,0,1]),
    side:'n-min', face:'inside', source, status:verification.VALIDATED, diameter:35, depth:13});
}

function production(operations, supportsUniversalDrilling = true, scope) {
  const registry = new SupplierRegistry().register({
    supplier:'test', version:'1', supportsUniversalDrilling,
    build: model => ({data:{holes:model.operations}, issues:[]}), validate: () => [],
  });
  return runManufacturingExport(registry, 'test', '1',
    createManufacturingModel({products, operations}, scope));
}

test('working export quarantines unverified, documented and conflicting operations', () => {
  const operation = cup();
  for (const status of [verification.UNVERIFIED, verification.DOCUMENTED, verification.CONFLICT]) {
    const output = production([operation, {...operation, status}]);
    assert.equal(output.json, null);
    assert.deepEqual(output.data.holes, []);
    assert.ok(output.errors.some(error => error.includes(status)));
  }
  const conflict = production([{...operation, conflict:{parameter:'depth'}}]);
  assert.equal(conflict.json, null);
  assert.ok(production([operation]).json);
  assert.ok(production([{...operation, status:verification.PHYSICALLY_VALIDATED}]).json);
  assert.equal(production([operation], false).json, null);
});

test('release rejects duplicate holes, missing targets and absent provenance', () => {
  const op = cup();
  for (const operations of [
    [op, {...op, id:'other-id'}], [{...op, partId:'missing'}],
    [{...op, productId:'missing'}], [{...op, source:{}}],
  ]) {
    assert.equal(production(operations).json, null);
  }
  assert.deepEqual(production([op], true, []).data.holes, []);
  const translated = cup([30, 55, 80]);
  assert.notDeepEqual(translated.point, op.point);
  assert.deepEqual(translated.local, op.local);
  assert.deepEqual(translated.axis, op.axis);
  assert.equal(translated.id, op.id);
});

test('catalog adapters preserve provenance without inheriting release approval', () => {
  const imported = importHardwareCatalog(JSON.stringify(blumReferenceCatalog));
  assert.deepEqual(imported.items.map(item => item.status), ['UNVERIFIED','UNVERIFIED','UNVERIFIED']);
  assert.equal(imported.items[0].source.locator, 'ID08884623 / ID00005');
  assert.equal(blumReferenceCatalog.items[0].status, 'VALIDATED');
  const data = structuredClone(blumReferenceCatalog);
  data.items[1].status = 'CONFLICT';
  assert.equal(importHardwareCatalog(data, input => input).items[1].status, 'CONFLICT');
  data.items.push(data.items[0]);
  assert.throws(() => importHardwareCatalog(data, input => input), /Повторна/);
});
