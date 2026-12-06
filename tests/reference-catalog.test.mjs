import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInterfaceBom, interfaceBomCsv } from '../interface-bom.mjs';
import { referenceKinds, remapReferenceLinks } from '../reference-catalog.mjs';
import { createEditor } from './support/editor-harness.mjs';

const data = JSON.parse(await readFile(new URL('../tech-data/reference-catalog.json', import.meta.url)));
const cards = new Map(data.cards.map(card => [card.id, card]));

test('reference catalog retains classified identities, provenance and explicit variants', () => {
  assert.equal(cards.size, data.cards.length);
  assert.equal(data.manufacturing_approved, false);
  assert.equal(new Set(data.applications.map(row => row.id)).size, data.applications.length);
  assert.ok(data.applications.every(row => cards.has(row.card_id)));
  const reports = new Set(data.sources.map(source => source.report));
  assert.ok(data.cards.every(card => referenceKinds[card.kind] && reports.has(card.source.report) && !Object.hasOwn(card,'operations')));
  const variants = data.cards.filter(card => card.article === '956A1002' && card.manufacturer === 'Blum');
  assert.deepEqual(new Set(variants.map(card => card.product_id)), new Set(['07779983','02127740','01457287']));
  assert.ok(!data.cards.some(card => card.article === '07779983'));
  const carbon = variants.find(card => card.product_id === '07779983');
  assert.ok(data.applications.some(row => row.card_id === carbon.id && row.observed.article === '07779983'));
  assert.ok(!data.cards.some(card => card.article === '02872593' || card.product_id === '02872593'));
});

test('reference assignments survive native save/reopen and appear in draft BOM sections only', async () => {
  const editor = createEditor();
  const old = await readFile(new URL('./fixtures/migration/v3.json',import.meta.url), 'utf8');
  await editor.open(old);
  const kinds = ['hinge','screw','profile','panel_xml','material_sheet','material_edge'];
  const links = kinds.map(kind => {
    const card = data.cards.find(entry => entry.kind === kind);
    const partId = ['panel_xml','material_sheet','material_edge'].includes(kind)
      ? editor.run('getProductParts(products[0])[0].id') : null;
    return {cardId:card.id, partId, side:kind === 'material_edge' ? 'left' : null};
  });
  editor.run(`products[0].parameters.referenceLinks = ${JSON.stringify(links)}`);
  const native = editor.run('JSON.stringify(projectDocument())');
  const reopened = createEditor();
  await reopened.open(native);
  const product = JSON.parse(reopened.run('JSON.stringify(products[0])'));
  const parts = JSON.parse(reopened.run('JSON.stringify(getProductParts(products[0]))'));
  assert.ok(product.parameters.referenceLinks.every(link => !link.partId || parts.some(part => part.id === link.partId)));
  const bom = buildInterfaceBom({products:[product],getParts:()=>parts,referenceCards:cards});
  const csv = interfaceBomCsv(bom);
  for (const [index, section] of ['systemHardware','fasteners','profiles','panelParts','materialsAndEdges','materialsAndEdges'].entries()) {
    const row = bom.sections[section].find(item => item.source.includes(links[index].cardId));
    assert.equal(row.status,'UNVERIFIED');
    assert.equal(row.quantity,null);
    assert.ok(csv.includes(links[index].cardId));
  }
  assert.ok(bom.sections.operations.every(row => !links.some(link => row.source.includes(link.cardId))));
  const copied = {parameters:{}};
  remapReferenceLinks(product,copied,new Map([[product.parameters.referenceLinks[3].partId,'copied-part']]));
  assert.equal(copied.parameters.referenceLinks[3].partId,'copied-part');
});
