import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { countertopDimensions, countertopError, countertopPlacement, parseCountertopVertices,
  countertopNetDimensions, countertopMass } from '../countertop.mjs';
import { buildInterfaceBom } from '../interface-bom.mjs';
import { createEditor } from './support/editor-harness.mjs';

const countertop = {
  vertices: [[0, 0], [2400, 0], [2400, 620], [620, 620], [620, 1800], [0, 1800]],
  thickness: 38,
  elevation: 720,
};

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
