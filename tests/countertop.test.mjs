import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { countertopDimensions, countertopError, countertopPlacement, parseCountertopVertices,
  countertopNetDimensions, countertopMass, countertopRowBounds, countertopAutoFit,
  countertopMaterialFit, countertopCutoutValidation } from '../countertop.mjs';
import { buildInterfaceBom } from '../interface-bom.mjs';
import { createEditor } from './support/editor-harness.mjs';

const countertop = {
  vertices: [[0, 0], [2400, 0], [2400, 620], [620, 620], [620, 1800], [0, 1800]],
  thickness: 38,
  elevation: 720,
};

test('countertop fits a live row by outer cabinet boundaries', () => {
  const cabinets = [
    {id:'a', name:'150', x:75, z:0, parameters:{width:150, depth:600}},
    {id:'b', name:'600', x:450, z:0, parameters:{width:600, depth:600}},
    {id:'c', name:'150', x:825, z:0, parameters:{width:150, depth:600}},
    {id:'d', name:'700', x:1250, z:0, parameters:{width:700, depth:600}},
  ];
  assert.equal(countertopRowBounds(cabinets).width, 1600);
  const fitted = countertopAutoFit(cabinets, {overhang:30, material:{sheetWidthMm:2800, sheetHeightMm:2070, canRotate:true}});
  assert.equal(fitted.width, 1600);
  assert.equal(fitted.depth, 630);
  assert.equal(fitted.status, 'Подходит для одной детали');
});

test('material fit distinguishes rotation, joint and missing catalog data', () => {
  assert.equal(countertopMaterialFit(1800, 600, {sheetWidthMm:600, sheetHeightMm:2000, canRotate:true}).status, 'Требуется поворот материала');
  assert.equal(countertopMaterialFit(3000, 600, {sheetWidthMm:2800, sheetHeightMm:2070, canRotate:false}).status, 'Требуется стыковка');
  assert.equal(countertopMaterialFit(1800, 600, {}).status, 'Недостаточно данных каталога');
});

test('cutout validation rejects edge placement and preserves translated cutouts', () => {
  const cutout = {id:'right-sink', type:'rectangle', x:1450, z:100, width:100, depth:100};
  assert.equal(countertopCutoutValidation([[0,0],[1600,0],[1600,600],[0,600]], [cutout], {edgeClearance:50}).valid, true);
  assert.equal(countertopCutoutValidation([[0,0],[1600,0],[1600,600],[0,600]], [{...cutout,x:0}], {edgeClearance:50}).valid, false);
  const fitted = countertopAutoFit([{id:'cab',x:200,z:0,parameters:{width:400,depth:600}}], {cutouts:[cutout]});
  assert.equal(fitted.cutouts[0].x, 1450);
});

test('a concave contour retains exact dimensions and area in either winding', () => {
  assert.equal(countertopError(countertop), '');
  const reversed = countertop.vertices.toReversed();
  assert.equal(countertopError({ ...countertop, vertices: reversed }), '');
  assert.deepEqual(countertopDimensions(reversed), { width: 2400, depth: 1800, area: 2219600 });
  assert.deepEqual(parseCountertopVertices('10,5 -4\n\n20 25.25'), [[10.5, -4], [20, 25.25]]);
  assert.throws(() => parseCountertopVertices('10 4 2'), /Рядок 1/);
});

test('invalid thickness, crossings, touches, repeated points and zero area are rejected', () => {
  const check = vertices => countertopError({ ...countertop, vertices });
  assert.match(countertopError({ ...countertop, thickness: 0 }), /Товщина/);
  assert.match(check([[0, 0], [100, 100], [0, 100], [100, 0]]), /перетинаються/);
  assert.match(check([[0, 0], [100, 0], [100, 100], [50, 0], [0, 100]]), /торкаються/);
  assert.match(check([[0, 0], [100, 0], [100, 0], [0, 100]]), /нульову довжину/);
  assert.match(check([[0, 0], [100, 0], [200, 0]]), /Площа/);
});

test('cutouts may not touch, overlap or cross a concave countertop boundary', () => {
  const hole = {id:'sink', type:'rectangle', x:100, z:100, width:200, depth:200};
  const withHoles = cutouts => ({...countertop, cutouts});
  assert.equal(countertopError(withHoles([hole])), '');
  assert.match(countertopError(withHoles([{...hole, x:0}])), /дотику/);
  const crossesNotch = {id:'notch', type:'polygon', vertices:[[500,1200],[1200,500],[500,500]]};
  assert.match(countertopError(withHoles([crossesNotch])), /всередині/);
  const touching = {id:'hob', type:'polygon', vertices:[[300,150],[400,150],[400,250],[300,250]]};
  assert.match(countertopError(withHoles([hole,touching])), /торкаються/);
});

test('countertop contributes net area and edge lengths to the draft BOM', () => {
  const material = {name:'Material', article:'TEST', densityKgM3:700};
  const part = {...countertop, material, edgeAssignments:{'edge-1':'straight'},
    cutouts:[{id:'sink',type:'rectangle',x:100,z:100,width:200,depth:200}]};
  assert.equal(countertopNetDimensions(part.vertices, part.cutouts).area, 2179600);
  assert.ok(Math.abs(countertopMass(part,material).massKg - 57.97736) < 1e-8);
  const bom = buildInterfaceBom({resources:{countertop:part}});
  assert.equal(bom.sections.panelParts[0].quantity, 1);
  assert.equal(bom.sections.materialsAndEdges[0].quantity, 2.1796);
  assert.equal(bom.sections.profiles[0].quantity, 2400);
  assert.equal(bom.sections.operations.length, 0);
});

test('countertop transactions, native revisions and downgrade preserve the production boundary', async () => {
  const editor = createEditor();
  const legacy = await fs.readFile(new URL('./fixtures/migration/v3.json', import.meta.url), 'utf8');
  await editor.open(legacy);
  assert.equal(editor.run('projectDocument().countertop'), undefined);
  editor.context.contour = countertop;
  assert.equal(editor.run('commitEdit(draft => { draft.countertop = contour; })'), true);
  assert.equal(editor.run('commitEdit(draft => { draft.countertop.thickness = 0; })'), false);
  assert.equal(editor.run('projectDocument().countertop.thickness'), 38);
  const saved = editor.run(`
    projectResources.revision = 1;
    projectResources.history = [{ ...projectSnapshot(), revision: 1, savedAt: new Date().toISOString() }];
    JSON.stringify(projectDocument());
  `);
  await editor.open(saved);
  assert.deepEqual(JSON.parse(editor.run('JSON.stringify(projectDocument().countertop)')), countertop);
  assert.deepEqual(JSON.parse(editor.run('JSON.stringify(projectResources.history[0].countertop)')), countertop);
  assert.equal(editor.run('manufacturingSource().products.length'), JSON.parse(legacy).products.length);
  const downgraded = JSON.parse(editor.run('JSON.stringify(exportV4(projectDocument(), liveParts()))'));
  assert.equal(downgraded.data.countertop, undefined);
  assert.ok(downgraded.losses.some(message => message.includes('стільниці')));
  const previousV5 = JSON.parse(saved);
  previousV5.extensions = [['countertop', previousV5.countertop]];
  delete previousV5.countertop;
  await editor.open(JSON.stringify(previousV5));
  assert.deepEqual(JSON.parse(editor.run('JSON.stringify(projectDocument().countertop)')), countertop);
  await editor.open(legacy);
  assert.equal(editor.run('projectDocument().countertop'), undefined);
});

test('cabinet supports track their actual tops and keep the last elevation across a failed constraint and reopen', async () => {
  const editor = createEditor();
  await editor.open(await fs.readFile(new URL('./fixtures/migration/v3.json', import.meta.url), 'utf8'));
  editor.context.contour = countertop;
  assert.equal(editor.run(`commitEdit(draft => {
    for (const product of draft.products) {
      product.parameters.height = 720;
      product.y = 0;
    }
    draft.countertop = {
      ...contour, elevation: 0,
      installation: { mode: 'supports', supports: draft.products.map(product => ({ productId: product.id, name: product.name })) }
    };
  })`), true);
  const elevation = () => editor.run('projectDocument().countertop.elevation');
  assert.equal(elevation(), 720);
  editor.run('commitEdit(draft => { draft.products[0].parameters.height += 30; })');
  assert.equal(elevation(), 720);
  editor.run('commitEdit(draft => { draft.products[1].y += 30; })');
  assert.equal(elevation(), 750);
  editor.run('commitEdit(draft => { draft.products.shift(); })');
  assert.equal(elevation(), 750);
  await editor.open(editor.run('JSON.stringify(projectDocument())'));
  assert.equal(elevation(), 750);
  assert.equal(editor.run('projectDocument().countertop.installation.supports[0].productId'), null);
  assert.equal(editor.run('projectDocument().countertop.installation.supports[1].productId === products[0].id'), true);
  const linked = JSON.parse(editor.run('JSON.stringify(projectDocument().countertop)'));
  assert.match(countertopPlacement(linked, []).warning, /Опори відсутні/);
  editor.run('commitEdit(draft => { draft.countertop.installation = { mode: "manual" }; draft.countertop.elevation = 733; })');
  editor.run('commitEdit(draft => { draft.products[0].y += 20; })');
  assert.equal(elevation(), 733);
});
