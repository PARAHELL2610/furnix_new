import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createEditor } from './support/editor-harness.mjs';
import { DEMO } from './support/stage2-cases.mjs';
import { preparePackage } from '../manufacturing/package.mjs';

const source = fs.readFileSync(new URL('../assembly-editor.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const read = (editor, expression) => JSON.parse(editor.run(`JSON.stringify(${expression})`));

function project() {
  const editor = createEditor();
  const downloads = [];
  Object.assign(editor.context, {
    input: { ...DEMO, doors: 0 }, capture: (name, data) => downloads.push({ name, data }),
    drillButton: {},
  });
  editor.run(`products.push(newCabinet(input)); selectItem(products[0].id); downloadFile=capture;
    readResourceForm=()=>projectResources;readCollisionForm=()=>projectResources;updateRevisionOptions=()=>{};
    const shelf = () => products.find(product=>product.parameters.constructionOptions?.wallShelf);
    const model = () => getWallShelfInstallation(shelf());
    const board = {width:600,depth:200,thickness:24,color:'oak'};
    const layout = {kind:'concealed',base:'unknown',left:200,bottom:1400,payload:5,density:650};
    saveWallShelf(null, board, layout);`);
  for (const [prefix, start] of [
    ['const drillOperationsCsv=drillButton;', 'drillOperationsCsv.onclick ='], ['', 'byId("save").onclick ='],
  ]) {
    const index = source.indexOf(start);
    editor.run(`(() => { ${prefix}\n${source.slice(index, source.indexOf('\n};', index) + 4)}\n})()`);
  }
  return { editor, downloads };
}

test('Titan 1 produces rear-edge processing and separate wall marks; save and re-open preserve both', async () => {
  const { editor, downloads } = project();
  const { run } = editor;
  const before = read(editor, 'model()');
  assert.equal(before.rule.article, '1001167');
  assert.equal(before.holders.length, 2);
  assert.equal(before.errors.length, 0);
  assert.match(before.wallIssues.join(' '), /матеріал і стан стіни/);
  assert.deepEqual(before.operations.map(op => op.type), ['drilling', 'routing', 'drilling', 'routing']);
  const [bore, pocket] = before.operations;
  assert.deepEqual([bore.side, bore.x, bore.y, bore.diameter, bore.depth], ['v-max', 150, 12, 12, 115]);
  assert.deepEqual(bore.local, [150, 200, 0]);
  assert.deepEqual(bore.axis, [0, -1, 0]);
  assert.deepEqual([pocket.length, pocket.height, pocket.depth, pocket.radius], [110, 20, 12, 10]);
  assert.deepEqual(before.wallMarks[0], { holder:1, x:323, y:1412 });
  await editor.context.drillButton.onclick();
  assert.equal(downloads[0].name, 'furnix-drill-operations.csv');
  assert.match(downloads[0].data, /"150";"12";"12";"115";/);
  assert.doesNotMatch(downloads[0].data, /"323";"1412";/);
  const input = read(editor, 'manufacturingSource()');
  const bundle = preparePackage({ source:input, profileId:'kronas', packageId:'drilling' });
  assert.equal(bundle.ready, false);
  assert.ok(bundle.findings.some(finding => finding.reason.includes('поздовжнє свердління із задньої крайки')));
  const recess = JSON.parse(bundle.diagnostic.content).not_transferred.find(op => op.geometry?.type === 'routing');
  assert.deepEqual([recess.geometry.length, recess.geometry.height, recess.depth], [110, 20, 12]);
  assert.doesNotMatch(bundle.diagnostic.content, /"wallMarks"/);
  run('byId("save").onclick()');
  await editor.open(downloads[1].data);
  const after = read(editor, 'model()');
  assert.deepEqual(after.operations.map(item => [item.side,item.x,item.y,item.diameter,item.depth]), before.operations.map(item => [item.side,item.x,item.y,item.diameter,item.depth]));
  assert.deepEqual(after.wallMarks, before.wallMarks);
  assert.equal(new Set(after.operations.map(op => op.id)).size, 4);
  run('selectItem(shelf().id); applyParameterForm({preview:false}); applyParameterForm({preview:false});');
  assert.deepEqual(read(editor, 'model().operations'), after.operations);
  assert.equal(run('products[0].parameters.shelves'), DEMO.shelves);
});

test('switches to open brackets and guards against thin and shallow boards', () => {
  const { editor } = project();
  const { run } = editor;
  run('saveWallShelf(shelf(), {...board,thickness:20,depth:110}, layout)');
  assert.equal(run('model().operations.length'), 0);
  assert.match(run('model().errors.join(" ")'), /24 мм.*115 мм/);
  run('saveWallShelf(shelf(),board,{...layout,kind:"open"})');
  assert.equal(run('model().rule.article'), '504.564.03');
  assert.equal(run('model().operations.length'), 0);
  assert.match(run('model().errors.join(" ")'), /за фактичним кронштейном/);
  run(`saveWallShelf(shelf(),board,{...layout,kind:'open',
    topFix:65,bottomFix:150,wallUpper:30,wallLower:175,pilotDiameter:2.5,pilotDepth:10});`);
  assert.deepEqual(read(editor, 'model().holders'), [50,550]);
  assert.ok(read(editor, 'model().operations').every(op => op.side === 'n-min' && op.direction[1] === 1));
  assert.equal(run('model().wallMarks.length'), 4);
  assert.equal(run('model().errors.length'), 0);
});
