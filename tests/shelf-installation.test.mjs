import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createEditor } from './support/editor-harness.mjs';
import { DEMO } from './support/stage2-cases.mjs';
import { preparePackage } from '../manufacturing/package.mjs';

const source = fs.readFileSync(new URL('../assembly-editor.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const read = (editor, expression) => JSON.parse(editor.run(`JSON.stringify(${expression})`));

function install(editor, start, prefix = '') {
  const index = source.indexOf(start);
  assert.ok(index >= 0);
  editor.run(`(() => { ${prefix}\n${source.slice(index, source.indexOf('\n};', index) + 4)}\n})()`);
}

function cabinet() {
  const editor = createEditor();
  const downloads = [];
  Object.assign(editor.context, {
    input: { ...DEMO, shelves: 0, doors: 0 }, capture: (name, data) => downloads.push({ name, data }),
    drillButton: {},
  });
  editor.run(`products.push(newCabinet(input)); selectItem(products[0].id); downloadFile=capture;
    readResourceForm=()=>projectResources;readCollisionForm=()=>projectResources;updateRevisionOptions=()=>{};
    const stock = () => products[0];
    const setup = { kind:'removable', front:37, rear:37, depth:10, load:25 };
    const add = settings => changeShelf(stock(),stock().parameters.shelves,'insert',refuseByThrowing,settings);
    const shelf = index => generatedParts(stock()).find(part=>part.id===shelfKey(stock().parameters.panelIdentity,index));
    const calc = () => getShelfInstallation(stock());`);
  install(editor, 'drillOperationsCsv.onclick =', 'const drillOperationsCsv=drillButton;');
  install(editor, 'byId("save").onclick =');
  return { editor, downloads };
}

test('picks the supported article, exports the same coordinates and retains the assignment on project reopen', async () => {
  const { editor, downloads } = cabinet();
  const { run } = editor;
  run('add({kind:"removable"})');
  assert.equal(run('calc().entries[0].article'), '282.24.710');
  assert.match(run('calc().entries[0].reasons.join(" ")'), /відступи/);
  assert.equal(run('calc().operations.length'), 0);
  run('setShelfSupportSetup(stock(), shelf(0).id, setup)');
  const result = read(editor, 'calc()');
  assert.equal(result.components[0].quantity, 4);
  assert.deepEqual(result.operations.map(({ side, x, y, diameter, depth }) => [side, x, y, diameter, depth]), [
    ['n-max', 37, 1090, 5, 10], ['n-max', 563, 1090, 5, 10],
    ['n-min', 37, 1072, 5, 10], ['n-min', 563, 1072, 5, 10],
  ]);
  assert.deepEqual(result.operations[0].local, [1090, 563, 9]);
  assert.deepEqual(result.operations[0].axis, [0, 0, -1]);
  assert.equal(run('updateProjectSpecification(); byId("parts").innerHTML.includes("282.24.710")'), true);
  await editor.context.drillButton.onclick();
  assert.equal(downloads[0].name, 'furnix-drill-operations.csv');
  assert.match(downloads[0].data, /"37";"1090";"5";"10";"Полицетримач 282\.24\.710 · U\/V\/N 1090 \/ 563 \/ 9/);
  const production = read(editor, 'manufacturingSource()');
  assert.equal(production.operations.length, 4);
  const packageResult = preparePackage({ source: production, profileId: 'kronas', packageId: 'drilling' });
  assert.equal(packageResult.operations.length, 4);
  assert.equal(packageResult.counts.drillingIncluded, 0);
  assert.equal(packageResult.ready, false);
  const diagnostic = JSON.parse(packageResult.diagnostic.content);
  assert.ok(diagnostic.errors.some(error => error.includes('не передає присадку полицетримачів')));
  assert.deepEqual(diagnostic.drilling_operations[0].local, [1090, 563, 9]);
  run('stock().overrides[shelf(0).id]={...shelf(0), y:900}');
  assert.equal(run('calc().operations[0].y'), 890);
  assert.deepEqual(read(editor, 'calc().operations'), read(editor, 'calc().operations'));
  run('byId("save").onclick()');
  await editor.open(downloads[1].data);
  assert.equal(run('calc().operations.length'), 4);
  assert.equal(run('calc().operations[0].y'), 890);
  run('changeShelf(stock(),0,"remove",refuseByThrowing)');
  assert.equal(run('calc().operations.length'), 0);
  assert.equal(run('Object.keys(stock().parameters.constructionOptions.shelfSupports).length'), 0);
});

test('opposite 10 mm blind holes clash in an 18 mm divider and are excluded from production', () => {
  const { editor } = cabinet();
  editor.run('add(setup); add(setup)');
  const conflicts = read(editor, 'calc().operations.filter(op=>op.status==="CONFLICT")');
  assert.equal(conflicts.length, 4);
  assert.equal(new Set(conflicts.map(op => op.partId)).size, 1);
  assert.deepEqual([...new Set(conflicts.map(op => op.side))].sort(), ['n-max', 'n-min']);
  const model = read(editor, 'manufacturingSource()');
  assert.equal(model.operations.length, 4);
  assert.equal(model.drillingGaps.filter(gap => gap.status === 'CONFLICT').length, 4);
  assert.ok(model.operations.every(op => !conflicts.some(clash => clash.id === op.id)));
});

test('an exact verified row hole is reused and remains after the shelf is removed', () => {
  const { editor } = cabinet();
  editor.run(`add(setup);
    const system = {...calc().operations[0], id:'system-hole'};
    const withRow = () => getShelfInstallation(stock(), generatedParts(stock()), [system]);`);
  assert.equal(editor.run('withRow().reused[0].id'), 'system-hole');
  assert.equal(editor.run('withRow().operations.length'), 3);
  assert.equal(editor.run('withRow().components[0].quantity'), 4);
  editor.run('changeShelf(stock(),0,"remove",refuseByThrowing)');
  assert.equal(editor.run('withRow().operations.length'), 0);
  assert.equal(editor.run('system.id'), 'system-hole');
});

test('sketch shelves keep stable support settings and fixed shelves use the cabinet joint workflow', () => {
  const { editor } = cabinet();
  editor.run(`stock().parameters.layout = newLayout();
    const make = insertPanel(stock().parameters,'n1','y',1000);
    applySketchLayout(stock(),make.layout,{name:make.name,setup});
    const currentShelfId = () => calc().entries[0].shelf.id;`);
  assert.equal(editor.run('calc().operations.length'), 4);
  const id = editor.run('currentShelfId()');
  editor.run('applySketchLayout(stock(),movePanel(stock().parameters,make.name,950))');
  assert.equal(editor.run('currentShelfId()'), id);
  assert.equal(editor.run('calc().operations[0].y'), 940);
  editor.run('setShelfSupportSetup(stock(), currentShelfId(), {kind:"fixed"})');
  assert.equal(editor.run('calc().operations.length'), 0);
  assert.match(editor.run('calc().entries[0].reasons[0]'), /Додайте з’єднання/);
  editor.run('applySketchLayout(stock(),removePanel(stock().parameters,make.name))');
  assert.equal(editor.run('Object.keys(stock().parameters.constructionOptions.shelfSupports).length'), 0);
});
