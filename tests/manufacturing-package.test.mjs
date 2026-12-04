// Stage 3: one supplier package made from the same data as the tree, the specification and the drilling list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditor } from './support/editor-harness.mjs';
import { DEMO } from './support/stage2-cases.mjs';
import { assignFacadeHinges } from '../hinge-installation.mjs';
import { packageRequirements, preparePackage } from '../manufacturing/package.mjs';

// Invented articles: they only let the local checks pass.
function testMappings(requirements) {
  const row = extra => ({ article: 'TEST-ONLY', source: 'synthetic unit test', status: 'confirmed', ...extra });
  return {
    materials: Object.fromEntries(requirements.materials.map(item => [item.key,
      row({ sheetWidth: 2070, sheetLength: 2800, ...(item.grain === 'none' ? {} : { texture_direction: 'along' }) })])),
    edges: { default: row({ name: 'Test edge', type: 'ABS', laser: false, width: 22, thickness: requirements.edgeThickness }) },
    glue: { type: 'PUR', color: 'transparent' },
    hardware: Object.fromEntries(requirements.hardware.map(item => [item.key, row()])),
  };
}

function wardrobe(changes = {}) {
  const editor = createEditor();
  editor.context.input = { ...DEMO, height: 1600, ...changes };
  editor.run('products.push(newCabinet(input));selectItem(products[0].id)');
  editor.prepare();
  Object.assign(editor.context, { assignFacadeHinges });
  const hinge = (number, settings = {}) => editor.run(`(() => {
    const product = products[0];
    const door = generatedParts(product).find(part => part.name === "Фасад ${number}");
    const hinges = assignFacadeHinges(product, parameters => generatedParts({ ...product, parameters }),
      part => partLocalBox(part, product).center, door.id, ${JSON.stringify(settings)});
    product.parameters = { ...product.parameters, constructionOptions: { ...product.parameters.constructionOptions, hinges } };
  })()`);
  const read = code => JSON.parse(editor.run(`JSON.stringify(${code})`));
  const source = () => read('manufacturingSource()');
  const prepare = (changes = {}) => {
    const input = source();
    const productIds = input.products.map(product => product.id);
    return preparePackage({ source: input, productIds, settings: testMappings(packageRequirements(input, productIds)), ...changes });
  };
  return { editor, hinge, read, source, prepare };
}

test('the control wardrobe: hardware and drilling match the specification and the drilling calculation', () => {
  const { hinge, read, prepare } = wardrobe();
  hinge(1); hinge(2);
  const result = prepare();
  assert.deepEqual(result.findings.filter(item => item.level === 'error'), []);
  assert.deepEqual(result.counts.hardware.map(item => [item.name, item.count, item.measure]),
    [['Петля Blum 71B3550', 6, 'pcs'], ['Планка Blum 173H7100', 6, 'pcs']]);
  assert.equal(result.counts.details, read('getProductParts(products[0]).length'));
  assert.deepEqual(Object.fromEntries(result.counts.drillingByKind), { 'чашка': 6, 'кріплення чашки': 12, 'кріплення планки': 12 });
  assert.equal(result.counts.drillingIncluded, 0);
  assert.equal(result.notTransferred.length, 30);
  const data = JSON.parse(result.files[0].content);
  assert.equal(data.details.length, result.counts.details);
  assert.deepEqual(data.furnitures.map(item => item.count), [6, 6]);
  assert.ok(data.details.every(detail => !detail.holes.length));
  assert.match(result.files[1].content, new RegExp(`Версія даних проєкту: ${result.version}`));
  assert.equal(result.files[1].content.match(/статус: VALIDATED/g).length, 30);
  assert.match(result.files[1].content, /11,5 мм/);
});

test('the drilling package is blocked and every operation stays visible with its status', () => {
  const { hinge, prepare } = wardrobe();
  hinge(1); hinge(2, { cupEdgeDistance: 5 });
  const result = prepare({ packageId: 'drilling' });
  assert.equal(result.ready, false);
  assert.deepEqual(result.files, []);
  assert.equal(result.notTransferred.length, 30);
  assert.ok(result.operations.some(op => op.status === 'UNVERIFIED'));
  const errors = result.findings.filter(item => item.level === 'error');
  assert.ok(errors.some(item => /Фасад 1 · чашка.*× 3/.test(item.target) && /не передає присадку петель/.test(item.reason)));
  const diagnostic = JSON.parse(result.diagnostic.content);
  assert.equal(diagnostic.drilling_operations.length, 30);
  assert.equal(diagnostic.production_ready, false);
});

test('missing mappings and an unconfigured profile block with the object and the action', () => {
  const { hinge, prepare } = wardrobe();
  hinge(1);
  const bare = prepare({ settings: {} });
  assert.equal(bare.ready, false);
  const errors = bare.findings.filter(item => item.level === 'error');
  assert.ok(errors.every(item => item.product && item.reason && item.action));
  assert.ok(errors.some(item => item.target === 'Петля Blum 71B3550' && item.field[0] === 'hardware'));
  const other = prepare({ profileId: 'viyar' });
  assert.equal(other.ready, false);
  assert.match(other.blockedReason, /не налаштований/);
});

test('the data version follows the project and refused hinges are reported, not dropped', () => {
  const { editor, hinge, prepare } = wardrobe();
  hinge(1); hinge(2);
  const before = prepare();
  assert.equal(prepare().version, before.version);
  editor.run(`products[0].overrides={[generatedParts(products[0]).find(part=>part.name==="Фасад 1").id]:{thickness:10}}`);
  const after = prepare();
  assert.notEqual(after.version, before.version);
  assert.equal(after.operations.length, 15);
  assert.ok(after.notTransferred.some(row => row.operation === 'присадка петель не розрахована' && /глибину чашки/.test(row.reason)));
});
