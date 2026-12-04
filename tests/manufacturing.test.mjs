import { evaluateGraph } from '../dependency-graph.mjs';
import { drawerBottomGrooves } from '../drawer-grooves.mjs';
import { buildProjectGraph } from '../product-graph.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {adaptTechTemplate} from '../tech-data/assembly-adapter.mjs';
import {createManufacturingModel, materialKey, runManufacturingExport, transformPanelPoint} from '../manufacturing/core.mjs';
import {manufacturingSuppliers, validateKronasV1} from '../manufacturing/kronas-v1.mjs';
import {normalizeCatalog, normalizeCatalogCsv} from '../manufacturing/catalog.mjs';
import {createManufacturingPanel} from '../manufacturing/ui.mjs';
import {rectangularPanelFrame} from '../panel-frame.mjs';
import {PROFILE_BASE, precisionParts} from '../cad-precision-profile.mjs';

const editor = fs.readFileSync(new URL('../assembly-editor.js', import.meta.url), 'utf8');
const functions = [...editor.matchAll(/^function \w+\([^]*?^\}/gm)].map(match => match[0]).join('\n');
const fixture = JSON.parse(fs.readFileSync(new URL('../docs/manufacturing/fixtures/kronas-v1-diagnostic.json', import.meta.url)));
const mapping = {status: 'confirmed', source: 'synthetic unit test', article: 'TEST-ONLY'};
const edge = {...mapping, name: 'Test edge', width: 22, thickness: 0.4, type: 'ABS', laser: false};
const options = {
  materials: {
    [materialKey('board', 18)]: {...mapping, texture_direction: 'along'},
    [materialKey('back', 3)]: mapping,
  },
  edges: {default: edge, other: {...edge, article: 'TEST-EDGE-2'}},
  glue: {id: 0, type: 'PUR', color: 'transparent'},
  hardware: {hinge: {...mapping, service_type: 'assembly'}},
};
const source = () => ({
  project: {id: 'p', name: 'Test'},
  materials: [
    {code: 'board', name: 'Board', thickness: 18, grain: 'directional', sheetWidth: 2070, sheetLength: 2800},
    {code: 'back', name: 'Back', thickness: 3, grain: 'none', sheetWidth: 2070, sheetLength: 2800},
  ],
  products: [{id: 'cab', name: 'Cabinet', parts: [
    {id: 'side', name: 'Side', materialCode: 'board', length: 720, width: 560, thickness: 18, count: 2},
  ]}],
  hardware: [],
});
const exportModel = (input, config = options, ids = null) =>
  runManufacturingExport(manufacturingSuppliers, 'kronas', '1.0', createManufacturingModel(input, ids), config);

test('diagnostic fixture represents the synthetic specification example and intentionally fails article validation', () => {
  assert.equal(fixture.diagnostic, true);
  assert.equal(fixture.payload.details[0].material, 0);
  assert.deepEqual(validateKronasV1(fixture.payload), ['Некоректне значення або посилання: materials[0].']);
});

test('explicit quantities, directional material, selected products, independent edge indexes and hardware', () => {
  const input = source(), part = input.products[0].parts[0];
  part.edges = [true, true, true, true];
  part.edgeKeys = {right: 'other'};
  part.isRotateTexture = true;
  input.products.push({id: 'other', name: 'Other', parts: [{...part, materialCode: 'back', thickness: 3}]});
  input.hardware.push({key: 'hinge', productId: 'cab', name: 'Hinge', count: 2, measure: 'pcs'});
  const before = JSON.stringify(input);
  const result = exportModel(input);
  assert.deepEqual(result.errors, []);
  assert.equal(result.status, 'Local validation passed');
  assert.deepEqual(JSON.parse(result.json), result.data);
  assert.deepEqual(result.data.details[0].edges, {top: 0, bottom: 0, left: 0, right: 1});
  assert.equal(result.data.details[0].count, 2);
  assert.equal(result.data.details[0].isRotateTexture, true);
  assert.equal(result.data.materials[0].texture_direction, 'along');
  assert.equal(result.data.materials[1].thickness, 3);
  assert.equal(result.data.furnitures[0].service_type, 'assembly');
  assert.equal(JSON.stringify(input), before);
  const one = exportModel(input, options, ['other']);
  assert.deepEqual(one.errors, []);
  assert.equal(one.data.details[0].productId, 'other');
  assert.equal(one.data.details[0].material, 0);
  assert.equal(one.data.furnitures.length, 0);
  input.hardware[0].productId = 'removed';
  assert.equal(exportModel(input).data.furnitures.length, 0);
});

test('front drilling uses an asymmetric local point and validates bounds and depth', () => {
  const input = source(), part = input.products[0].parts[0];
  part.operationFrame = 'panel-front-lower-left-mm';
  const point = {x: 41, y: 112};
  assert.deepEqual(transformPanelPoint(point, 720, 560, {mirror: true}), {x: 679, y: 112});
  assert.deepEqual(transformPanelPoint(point, 720, 560, {turns: 1}), {x: 448, y: 41});
  assert.deepEqual(transformPanelPoint(point, 720, 560, {turns: 1, mirror: true}), {x: 448, y: 679});
  part.holes = [{...point, side: 'front', diam: 5, depth: 12, status:'VALIDATED',
    source:{document:'KRONAS test fixture',version:'1',locator:'front hole'}}];
  assert.deepEqual(exportModel(input).data.details[0].holes[0], {...point, z: null, side: 'front', diam: 5, depth: 12, vector: null, comment: ''});
  assert.deepEqual(exportModel(input).errors, []);
  part.operationOrientation = {turns: 1, mirror: true};
  [part.length, part.width] = [part.width, part.length];
  assert.deepEqual(exportModel(input).errors, []);
  assert.deepEqual(exportModel(input).data.details[0].holes[0], {x: 448, y: 679, z: null, side: 'front', diam: 5, depth: 12, vector: null, comment: ''});
  part.holes[0].depth = 30;
  assert.match(exportModel(input).errors.join(), /holes\[0\]/);
  part.holes[0].depth = 12;
  part.holes.push({...part.holes[0], x: 43});
  assert.match(exportModel(input).errors.join(), /intersection/);
});

test('back/edge drilling and unverified operations block export with a specific report', () => {
  const input = source(), part = input.products[0].parts[0];
  part.operationFrame = 'panel-front-lower-left-mm';
  part.holes = [{side:'front', x:40, y:75, diam:5, depth:12}];
  const unverified = exportModel(input);
  assert.equal(unverified.json, null);
  assert.deepEqual(unverified.data.details[0].holes, []);
  for (const side of ['back', 'left', 'top']) {
    part.operationFrame = 'panel-front-lower-left-mm';
    part.holes = [{side, x: 40, y: 75, diam: 5, depth: 12}];
    assert.match(exportModel(input).errors.join(), /присадка/);
  }
  for (const key of ['rects', 'corners', 'bevels', 'contour', 'mills', 'cutouts', 'multiplicity', 'preCutting', 'slidingSystem']) {
    part[key] = [{type: 'draft'}];
    const result = exportModel(input);
    assert.match(result.errors.join(), new RegExp(key));
    assert.equal(result.json, null);
    delete part[key];
  }
});

test('missing material, article, conflicting thickness, stale scope and duplicate detail IDs are blocking', () => {
  const input = source();
  assert.equal(exportModel(input, {}).json, null);
  assert.equal(exportModel(input, options, ['deleted']).json, null);
  input.materials[0].thickness = 10;
  assert.match(exportModel(input).errors.join(), /товщина|\.material/);
  input.materials = [];
  assert.match(exportModel(input).errors.join(), /немає в каталозі/);
  input.products[0].parts.push({...input.products[0].parts[0]});
  assert.match(exportModel(input).errors.join(), /details.id/);
});

test('base Tech Library template uses live generatedParts plus edits and never exports a deleted module', () => {
  const pack = JSON.parse(fs.readFileSync(new URL('../tech-data/base-module-pack.json', import.meta.url)));
  const parameters = adaptTechTemplate(pack.templates.find(row => row.id === 'base')).parameters;
  const context = vm.createContext({parameters});
  vm.runInContext('let serial=0; const materialCodePattern=/^[a-z0-9_-]{1,40}$/;' + functions, context);
  const calculated = vm.runInContext(`
    const list = [newCabinet(parameters), newCabinet(parameters)];
    const removed = list.shift().id;
    list.push(newCabinet(parameters));
    ({removed, products: list.map(p => ({id:p.id, name:p.name,
      parts:getProductParts(p).map(part => ({...part, materialCode:part.material==='ХДФ'?'back':'board'}))}))});
  `, context);
  assert.deepEqual([parameters.width, parameters.height, parameters.depth], [600, 720, 560]);
  const input = {...source(), products: calculated.products};
  const result = exportModel(input);
  assert.deepEqual(result.errors, []);
  const parts = input.products.flatMap(p => [...p.parts]);
  assert.equal(result.data.details.length, parts.length);
  assert.equal(new Set(result.data.details.map(d => d.id)).size, parts.length);
  assert.ok(result.data.details.every(d => d.productId !== calculated.removed));
  assert.deepEqual(result.data.details.map(d => [d.l, d.h, d.w]), Array.from(parts, p => [p.length, p.width, p.thickness]));
});

test('editor projects live panel frames and does not approve unverified mounting for KRONAS', () => {
  const pack = JSON.parse(fs.readFileSync(new URL('../tech-data/base-module-pack.json', import.meta.url)));
  const parameters = adaptTechTemplate(pack.templates.find(row => row.id === 'base')).parameters;
  const context = vm.createContext({
    parameters, PROFILE_BASE, precisionParts, rectangularPanelFrame, document: {}, evaluateGraph, buildProjectGraph,
    identityAxes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    calculateHardwareBom: () => ({ status: 'PASS', components: [] }),
    drawerLayoutIssues: () => [], drawerBottomGrooves,
    createManufacturingPanel: (_document, getSource) => getSource,
  });
  vm.runInContext(functions + `
    let serial = 0;
    const cabinet = newCabinet(parameters);
    const profile = newCabinet(PROFILE_BASE);
    const products = [cabinet, profile];
    selectedProduct = () => cabinet;
    const operation = {id:'audit-op', name:'AUDIT_FRAME', productId:cabinet.id,
      targetPartId:getProductParts(cabinet).find(part => part.orientation === 'back').id};
    const projectResources = {id:'audit', materials:[], assemblyPlan:{operations:[operation]}};
  `, context);
  vm.runInContext('projectMaterialCode = (_product, part) => part.material;', context);
  const start = editor.indexOf('const manufacturingPanel = createManufacturingPanel(');
  const end = editor.indexOf('}, downloadFile, parseCsvRows);', start);
  assert.ok(start >= 0 && end > start);
  vm.runInContext(editor.slice(start, end) + '}, undefined, undefined);', context);
  const actual = vm.runInContext(`
    const target = operationTarget(operation);
    const first = manufacturingPanel();
    cabinet.parameters.width = 650;
    ({target, first, resized: manufacturingPanel()});
  `, context);
  const [ordinary, profile] = actual.first.products;
  const back = ordinary.parts.find(part => part.orientation === 'back');
  assert.deepEqual([...back.panelFrame.origin], [-300, 720, -281.5]);
  assert.deepEqual(back.panelFrame, actual.target.panelFrame);
  const position21 = profile.parts.find(part => part.position === '2.1');
  assert.deepEqual([...position21.panelFrame.origin], [-357, 0, -235.5]);
  assert.deepEqual(position21.panelFrame.axes.map(axis => axis.join(',')).join('|'), '0,1,0|1,0,0|0,0,-1');
  const bottomFrame = product => product.parts.find(part => part.y === 9 && part.orientation === 'horizontal').panelFrame;
  assert.equal(bottomFrame(ordinary).length, 564);
  assert.equal(bottomFrame(actual.resized.products[0]).length, 614);
  const model = createManufacturingModel(actual.first);
  const blocked = runManufacturingExport(manufacturingSuppliers, 'kronas', '1.0', model, options);
  assert.equal(blocked.json, null);
  assert.ok(blocked.errors.some(error => error.includes('AUDIT_FRAME')));
});

test('catalog import preserves price and provenance without confirming a mapping', () => {
  const input = {supplier: 'kronas', version: 'test', source: 'synthetic', currency: 'UAH',
    updatedAt: '2026-12-01', kind: 'drilling', items: [{article: 'TEST-1', name: 'Test', price: 2.5, unit: 'pcs'}]};
  assert.deepEqual(normalizeCatalog(input), [{supplier: 'kronas', version: 'test', source: 'synthetic',
    currency: 'UAH', updatedAt: '2026-12-01', kind: 'drilling', article: 'TEST-1', name: 'Test',
    price: 2.5, unit: 'pcs', furnixId: null, status: 'unmapped'}]);
  assert.deepEqual(normalizeCatalogCsv([
    ['supplier','version','source','currency','updatedAt','kind','article','name','price','unit'],
    ['kronas','test','synthetic','UAH','2026-12-01','drilling','TEST-1','Test','2,5','pcs'],
  ]), normalizeCatalog(input));
});

test('manufacturing panel previews and saves diagnostic JSON using the live project', () => {
  class Control {
    children = [];
    listeners = new Map();
    nodes = new Map();
    set innerHTML(html) {
      for (const match of html.matchAll(/id="([^"]+)"/g)) this.nodes.set('#' + match[1], new Control());
    }
    querySelector(selector) { return this.nodes.get(selector); }
    append(node) { this.children.push(node); }
    replaceChildren() { this.children = []; }
    addEventListener(event, callback) { this.listeners.set(event, callback); }
    click() { this.listeners.get('click')(); }
    get options() { return this.children; }
    get selectedOptions() { return this.children.filter(node => node.selected); }
  }
  const document = {createElement: () => new Control()};
  const input = source(), downloads = [];
  const panel = createManufacturingPanel(document, () => input, (...args) => downloads.push(args));
  const control = key => panel.querySelector('#manufacturing-' + key);
  panel.refreshManufacturing();
  control('preview').click();
  assert.equal(control('json').hidden, false);
  assert.equal(JSON.parse(control('json').textContent).payload.details.length, 1);
  input.products[0].parts[0].length = 701;
  control('download').click();
  assert.match(downloads[0][0], /DIAGNOSTIC-NOT-FOR-PRODUCTION/);
  const diagnostic = JSON.parse(downloads[0][1]);
  assert.equal(diagnostic.payload.details[0].l, 701);
  assert.equal(diagnostic.production_ready, false);
  assert.equal(control('history').children.length, 1);
  assert.equal(control('trial').disabled, true);
  control('trial').click();
  assert.equal(downloads.length, 1);
  control('settings').value = JSON.stringify(options);
  control('check').click();
  assert.equal(control('trial').disabled, false);
  control('trial').click();
  assert.match(downloads[1][0], /CONTROL-IMPORT-TEST/);
  assert.equal(JSON.parse(downloads[1][1]).details[0].l, 701);
});
