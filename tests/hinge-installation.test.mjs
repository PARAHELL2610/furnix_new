import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createEditor } from './support/editor-harness.mjs';
import { DEMO } from './support/stage2-cases.mjs';
import { modelPointToWorld, worldPointToModel } from '../geometry-precision.mjs';
import { applyXrayState } from '../xray-view.mjs';
import { hardwareBomCsv, projectHardwareBom } from '../hardware-bom-engine.mjs';
import { productionDrillingIssues } from '../hardware-machining.mjs';
import { panelPointToModel } from '../panel-frame.mjs';

const source = fs.readFileSync(new URL('../assembly-editor.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bxf = JSON.parse(fs.readFileSync(new URL('./fixtures/blum-71b3550-bxf.json', import.meta.url), 'utf8'));
const json = (editor, expression) => JSON.parse(editor.run(`JSON.stringify(${expression})`));

function install(editor, start, prefix = '') {
  const index = source.indexOf(start);
  assert.ok(index >= 0);
  editor.run(`(() => { ${prefix}\n${source.slice(index, source.indexOf('\n};', index) + 4)}\n})()`);
}

function cabinet() {
  const editor = createEditor();
  const downloads = [];
  Object.assign(editor.context, {
    input: { ...DEMO, height: 1600, constructionOptions: {
      hinges: { article: '71B3550', mounting: 'overlay', quantity: 4 },
    } },
    capture: (...args) => downloads.push(args), drillButton: {},
  });
  editor.run(`products.push(newCabinet(input));selectItem(products[0].id);downloadFile=capture;
    readResourceForm=()=>projectResources;readCollisionForm=()=>projectResources;updateRevisionOptions=()=>{};`);
  editor.prepare();
  install(editor, 'drillOperationsCsv.onclick =', 'const drillOperationsCsv=drillButton;');
  install(editor, 'byId("blum-installation-apply").onclick =');
  return { editor, downloads, assign: () => editor.run('byId("blum-installation-apply").onclick()') };
}

test('assigned Blum installations match the 30 normalized BXF holes and export both articles', async t => {
  const { editor, downloads, assign } = cabinet();
  const { run, context } = editor;
  assert.equal(run('products[0].parameters.constructionOptions.hinges.quantity'), 4);
  assert.equal(run('projectHardwareBom(products).lines[0].quantity'), 4);
  assign();
  const pairs = json(editor, 'products[0].parameters.constructionOptions.hinges.installation.pairs');
  assert.equal(run('products[0].parameters.constructionOptions.hinges.installation.cupEdgeDistance'), 4);
  run(`{
    const product = products[0];
    for (const part of generatedParts(product).filter(part => /^Фасад /.test(part.name))) {
      product.overrides[part.id] = {...part, material:'wood'};
    }
  }`);
  const result = json(editor, 'getHingeInstallation(products[0])');
  assert.equal(result.instances.length, 6);
  assert.equal(result.operations.length, 30);
  assert.equal(result.operations.filter(op => op.kind === 'чашка').length, 6);
  assert.equal(result.operations.filter(op => op.article === '173H7100').length, 12);
  assign();
  assert.deepEqual(json(editor, 'getHingeInstallation(products[0]).operations'), result.operations);
  await context.drillButton.onclick();
  assert.equal(downloads[0][0], 'furnix-drill-operations.csv');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'furnix-drill-'));
  const filename = path.join(directory, downloads[0][0]);
  t.after(() => {
    fs.rmSync(filename, { force:true });
    fs.rmdirSync(directory);
  });
  fs.writeFileSync(filename, downloads[0][1], 'utf8');
  const csv = fs.readFileSync(filename, 'utf8').split('\r\n').slice(1).map(row => row.slice(1, -1).split('";"'));
  assert.equal(csv.length, 30);
  const plateRows = csv.filter(row => row[11].startsWith('кріплення планки'));
  assert.equal(plateRows.length, 12);
  const expectedPlateYs = [67, 99, 784, 816, 1501, 1533];
  for (const side of ['left', 'right']) {
    const pair = pairs.find(item => item.side === side);
    const sideRows = plateRows.filter(row => row[1] === pair.sideId);
    assert.equal(sideRows.length, 6);
    assert.deepEqual(sideRows.map(row => Number(row[7])), [37, 37, 37, 37, 37, 37]);
    assert.deepEqual(sideRows.map(row => Number(row[8])).sort((a, b) => a - b), expectedPlateYs);
    assert.ok(sideRows.every(row => row[4] === 'drilling' && row[5] === 'внутрішня' &&
      row[6] === 'від передньої крайки / знизу'));
    assert.ok(sideRows.every(row => Number(row[9]) === 2.5));
    assert.ok(sideRows.every(row => Number(row[10]) === 3));
    assert.ok(sideRows.every(row => Number(row[10]) !== 11.5));
  }
  assert.deepEqual(
    plateRows.filter(row => row[1] === pairs.find(item => item.side === 'left').sideId).map(row => Number(row[8])).sort((a, b) => a - b),
    plateRows.filter(row => row[1] === pairs.find(item => item.side === 'right').sideId).map(row => Number(row[8])).sort((a, b) => a - b),
  );
  for (const pair of pairs) for (const [part, role] of [[pair.doorId, 'Door'], [pair.sideId, 'Side']]) {
    const rows = csv.filter(row => row[1] === part);
    const reference = bxf.panels[pair.side + role];
    assert.ok(rows.every(row => row[4] === 'drilling' && row[5] === 'внутрішня' &&
      row[6] === (role === 'Side' ? 'від передньої крайки / знизу' :
        `від ${pair.side === 'left' ? 'лівої' : 'правої'} петлевої крайки / знизу`) &&
      row[13] === 'VALIDATED'), reference.bxfPart);
    assert.deepEqual(rows.map(row => row.slice(7, 11).map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]),
      reference.operations, reference.bxfPart);
    const inward = role === 'Door' ? [0, 0, 1] : [pair.side === 'left' ? -1 : 1, 0, 0];
    for (const operation of result.operations.filter(op => op.partId === part)) {
      assert.deepEqual(operation.direction, inward, reference.bxfPart);
      assert.equal(operation.productId, run('products[0].id'));
      assert.deepEqual(operation.axis, role === 'Door' || pair.side === 'right' ? [0, 0, 1] : [0, 0, -1]);
      context.targetId = part;
      const frame = json(editor, 'panelFrameForPart(getProductParts(products[0]).find(p => p.id === targetId), products[0])');
      assert.deepEqual(panelPointToModel(frame, operation.local), operation.point);
    }
  }
  const targets = [{id:run('products[0].id'), parts:json(editor, 'getProductParts(products[0])')}];
  assert.equal(new Set(result.operations.map(op => op.id)).size, 30);
  assert.deepEqual(productionDrillingIssues(result.operations, targets), []);
  assert.ok(result.operations.filter(op => op.article === '173H7100')
    .every(op => /Blum Укра/.test(op.source.document) && op.source.version === '2026-12-04'));
  const bom = json(editor, 'projectHardwareBom(products, undefined, getHingeInstallation).lines');
  assert.deepEqual(bom.map(({ article, quantity }) => [article, quantity]),
    ['71B3550', '173H7100'].map(article => [article, bxf.articles[article]]));
  assert.equal(bxf.articles['70.1503.BP'], 6);

  const [left, , , right] = result.instances;
  assert.deepEqual(left.cup, [-575.5, 83, 301.5]);
  assert.deepEqual(right.cup, [575.5, 83, 301.5]);
  assert.deepEqual(left.plate, [-582, 83, 263]);
  assert.deepEqual(right.plate, [582, 83, 263]);
  const boxes = [];
  context.captureBox = (...args) => boxes.push(args);
  run('addBox=captureBox;addFacadeHardwarePreview(products[0],generatedParts(products[0]));');
  assert.equal(boxes.filter(box => box[5] === 'cup' && box[2].xrayRole === 'hardware').length, 6);
  const holes = boxes.filter(box => box[2].xrayRole === 'holes');
  assert.equal(holes.length, 30);
  holes.forEach(([box, , selection], i) => {
    const op = result.operations[i];
    assert.equal(selection.partId, op.partId);
    assert.deepEqual(Array.from(box.axes[2]), op.direction);
    assert.deepEqual(Array.from(box.size), [op.diameter, op.diameter, op.depth]);
    assert.deepEqual(Array.from(box.center), op.point.map((value, axis) => value + op.direction[axis] * op.depth / 2));
  });
  assert.deepEqual(Array.from(boxes[0][0].center), [-575.5, 83, 308]);
  run('Object.assign(products[0], {rotationY:90,x:120,z:45})');
  assert.deepEqual(json(editor, 'getHingeInstallation(products[0]).operations'), result.operations);
  boxes.length = 0;
  run('addFacadeHardwarePreview(products[0],generatedParts(products[0]));');
  const pose = { rotationY:90, x:120, z:45 };
  const point = [left.cup[0], left.cup[1], left.cup[2] + 6.5];
  const world = modelPointToWorld(pose, point);
  assert.ok(world.every((value, i) => Math.abs(value - boxes[0][0].center[i]) < 1e-8));
  assert.ok(worldPointToModel(pose, world).every((value, i) => Math.abs(value - point[i]) < 1e-8));
});

test('machining overlays are visible only with X-Ray and its holes category enabled', () => {
  const hole = { userData: { xrayRole: 'holes' } };
  const hardware = { userData: { xrayRole: 'hardware' } };
  const root = { traverse: callback => [hole, hardware].forEach(callback) };
  applyXrayState(root, { enabled: false });
  assert.equal(hole.visible, false);
  assert.equal(hardware.visible, true);
  applyXrayState(root, { enabled: true, hardware: false });
  assert.equal(hole.visible, true);
  assert.equal(hardware.visible, false);
  applyXrayState(root, { enabled: true, holes: false });
  assert.equal(hole.visible, false);
});

test('Blum panel assignments survive native save and reopen', async () => {
  const { editor, downloads, assign } = cabinet();
  assign();
  install(editor, 'byId("save").onclick =');
  const machining = 'getHingeInstallation(products[0]).operations.map(({id, productId, ...operation}) => operation)';
  const expected = json(editor, machining);
  // Projects saved before the setback was explicit use the reference value.
  editor.run('delete products[0].parameters.constructionOptions.hinges.installation.cupEdgeDistance');
  editor.run('byId("save").onclick()');
  await editor.open(downloads[0][1]);
  assert.deepEqual(json(editor, machining), expected);
  assert.equal(editor.run('projectHardwareBom(products, undefined, getHingeInstallation).lines.length'), 2);
});

test('one selected arm cover per hinge contributes only from its assigned facade', async () => {
  const { editor, downloads, assign } = cabinet();
  const { run } = editor;
  const lines = () => json(editor, 'projectHardwareBom(products, undefined, getHingeInstallation).lines');
  const counts = () => lines().map(row => [row.article, row.quantity]);
  assert.deepEqual(counts(), [['71B3550', 4]]);
  assert.equal(lines()[0].sources[0].doorId, undefined);
  assign();
  const setCover = (side, enabled) => run(`{
    const options = products[0].parameters.constructionOptions;
    options.hinges = withHingeArmCover(options.hinges, ${JSON.stringify(side)}, ${enabled});
  }`);
  assert.deepEqual(counts(), [['71B3550', 6], ['173H7100', 6]]);
  setCover('left', true);
  const expected = [['71B3550', 6], ['173H7100', 6], ['70.1503.BP', 3]];
  assert.deepEqual(counts(), expected);
  const left = json(editor, 'products[0].parameters.constructionOptions.hinges.installation.pairs[0]');
  assert.deepEqual(lines()[2].sources.map(({doorId, sideId, quantity}) => [doorId, sideId, quantity]),
    [[left.doorId, left.sideId, 3]]);
  assert.equal(hardwareBomCsv(run('projectHardwareBom(products, undefined, getHingeInstallation)')),
    'line_no;article;quantity\r\n1;71B3550;6\r\n2;173H7100;6\r\n3;70.1503.BP;3');
  assign();
  install(editor, 'byId("save").onclick =');
  run('byId("save").onclick()');
  await editor.open(downloads[0][1]);
  assert.deepEqual(counts(), expected);
  setCover('right', true);
  assert.equal(lines()[2].quantity, 6);
  assert.deepEqual(lines()[2].sources.map(row => row.quantity), [3, 3]);
  setCover('left', false);
  assert.equal(lines()[2].sources[0].side, 'right');
  assert.equal(run('getHingeInstallation(products[0]).operations.length'), 30);
});

test('procurement distinguishes manufacturers and order variants while retaining the CSV columns', () => {
  const makeCabinet = (id, manufacturer, variant) => ({
    id, type:'cabinet',
    parameters:{...DEMO, constructionOptions:{hinges:{article:'71B3550', mounting:'overlay', quantity:4, manufacturer, variant}}},
  });
  const bom = projectHardwareBom([
    makeCabinet('A', 'Blum', 'NI'), makeCabinet('B', 'BLUM', 'NI'),
    makeCabinet('C', 'Blum', 'ONYX'), makeCabinet('D', 'Other', 'NI'),
  ]);
  assert.deepEqual(bom.lines.map(({manufacturer, variant, quantity}) => [manufacturer, variant, quantity]),
    [['Blum', 'NI', 8], ['Blum', 'ONYX', 4], ['Other', 'NI', 4]]);
  assert.deepEqual(bom.lines[0].sources.map(source => source.productId), ['A', 'B']);
  assert.equal(hardwareBomCsv(bom), 'line_no;article;quantity\r\n1;71B3550;8\r\n2;71B3550;4\r\n3;71B3550;4');
});

test('Blum drilling refuses a facade it cannot serve and keeps the other facade', async () => {
  const { editor, downloads, assign } = cabinet();
  assign();
  const { run, context } = editor;
  run(`var pilot=products[0].parameters.constructionOptions.hinges.installation;
    products[0].overrides={[pilot.pairs[0].doorId]:{material:'стекло'},[pilot.pairs[1].doorId]:{material:'стекло'}};`);
  assert.match(run('getHingeInstallation(products[0]).reason'), /матеріал/);
  await context.drillButton.onclick();
  assert.equal(downloads.length, 0);
  assert.match(run('byId("errors").textContent'), /матеріал фасаду/);
  run(`products[0].overrides={};pilot.pairs[0].sideId=pilot.pairs[1].sideId;`);
  const result = json(editor, 'getHingeInstallation(products[0])');
  assert.deepEqual(result.pairs.map(pair => pair.status), ['blocked', 'complete']);
  assert.match(result.pairs[0].reason, /не відповідає накладній петлі/);
  assert.equal(result.status, 'incomplete');
  assert.equal(result.operations.length, 15);
});
