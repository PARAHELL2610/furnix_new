import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createEditor } from './support/editor-harness.mjs';
import { DEMO } from './support/stage2-cases.mjs';

// Blocks that write outside a transaction on purpose.
const ALLOWED = {
  newCabinet: 'builds a new object',
  createConfirmatComponents: 'fills the object it receives, a draft or an imported one',
  proposeConstructionChanges: 'tries variants and puts the previous values back',
  undoHistory: 'restores an accepted state',
  replaceProducts: 'writes an accepted transaction',
  commitEdit: 'applies a transaction',
  writeProjectInputs: 'writes an accepted or restored state',
  writeSheetSettings: 'writes accepted sheet settings',
  addCabinets: 'prepares new objects for one transaction',
  saveWallShelf: 'creates or updates the wall shelf in one transaction',
  buildVoiceSetCabinets: 'builds new objects',
  confirmVoiceSetDraft: 'changes the draft inside a transaction',
  '#assembly-duplicate click': 'builds copies for a transaction',
  '#furniture-set-controls click': 'changes the draft inside a transaction',
  drawPreview: 'places a draft only while drawing and restores it',
  withDraftState: 'places a draft only while calculating and restores it',
  wizardMutation: 'adds a new cabinet to a draft',
  putReplacement: 'swaps a cabinet inside a draft',
  '#save onclick': 'file revision and saved history are not project inputs',
  '#price-import-accept click': 'imports an accepted supplier price into resources',
  'loadImportedStage4State': 'restores Stage 4 resources from local storage',
  '#hardware-template-save click': 'saves a hardware template into resources',
  '#hardware-template-apply click': 'applies a compatible template through an accepted project edit',
  '#resource-restore click': 'file revision is not a project input',
  '#file onchange': 'loading replaces the project',
  startNewProject: 'starts a separate project',
  resetProjectForNewProject: 'clears the project only after an explicit choice',
  initialProduct: 'creates the initial project',
};

test('the editor has no project write outside the known places', () => {
  const output = execFileSync(process.execPath, [fileURLToPath(new URL('../tools/inventory-stage2.mjs', import.meta.url))], { encoding: 'utf8' });
  const blocks = output.trim().split(/\r?\n/).slice(0, -1).map(line => line.split('\t')[0]);
  assert.deepEqual(blocks.filter(name => !(name in ALLOWED)), []);
});

test('drawing records no history', () => {
  const source = fs.readFileSync(new URL('../assembly-editor.js', import.meta.url), 'utf8');
  const body = source.match(/^function renderModel\([^]*?^\}/m)[0];
  assert.doesNotMatch(body, /undoHistory/);
});

test('a new project starts empty, can be reopened and accepts a first named cabinet', async () => {
  const editor = createEditor({ without: ['syncDocumentTitle'] });
  editor.context.input = structuredClone(DEMO);
  editor.run(`
    products.push(newCabinet(input, 0, 0));
    selected.productId = products[0].id;
    byId('width').value = String(input.width);
    var window = { confirm: () => false };
    var focusedDrilling = { partId: 'old' }, voiceDraft = { old: true };
    closeWizard = () => {};
    refreshMaterialSelects = value => { byId('color').value = value; };
    var syncDocumentTitle = () => {};
  `);
  assert.equal(editor.run('startNewProject()'), false);
  assert.equal(editor.run('products.length'), 1);
  assert.equal(editor.run('window.confirm = () => true; startNewProject()'), true);
  assert.equal(editor.run('products.length'), 0);
  assert.equal(editor.run('selected.productId'), null);
  assert.equal(editor.run('byId("width").value'), '');
  assert.notEqual(editor.run('projectResources.id'), 'baseline');

  const blankFile = editor.run(`
    projectResources.revision = 1;
    projectResources.history.push({ ...projectSnapshot(), revision: 1, savedAt: new Date().toISOString() });
    JSON.stringify(projectDocument());
  `);
  await editor.open(blankFile);
  assert.equal(editor.run('products.length'), 0);
  assert.equal(editor.run('selected.productId'), null);
  assert.equal(editor.run('applyParameterForm({ preview: true })'), false);
  editor.run(`
    for (const [id, value] of Object.entries({ name: 'Перший корпус', width: 600, height: 720, depth: 560 })) {
      byId(id).value = String(value);
    }
    byId('sheet').value = '2440x1220';
    applyParameterForm({ preview: true });
  `);
  assert.equal(editor.run('products.length'), 1);
  assert.equal(editor.run('selectedProduct().name'), 'Перший корпус');
  assert.equal(editor.run('selectedProduct().parameters.width'), 600);
  assert.equal(editor.run('projectResources.sheetSettings.sheet'), '2440x1220');
});

test('an accepted edit of resources is one undo step and restores them', () => {
  const editor = createEditor();
  editor.context.input = structuredClone(DEMO);
  editor.run(`products.push(newCabinet(input,0,0));
    byId('sheet').value='2800x2070';projectResources.sheetSettings=readSheetSettings();
    undoHistory=createUndoHistory({serialize:()=>JSON.stringify(projectInputs()),restore:text=>writeProjectInputs(JSON.parse(text))});
    undoHistory.reset();`);
  const state = () => editor.run('JSON.stringify(projectInputs())');
  const before = state();
  editor.run(`storeLiftCalculation({candidate:{modelName:'m'},system:'s',systemName:'s',title:'t',summary:'x'})`);
  editor.run(`commitEdit(draft=>{draft.resources.materials[0].name='Новий';draft.settings.sheet='2440x1220'})`);
  assert.equal(editor.run('undoHistory.undoCount'), 2);
  assert.equal(editor.run('byId("sheet").value'), '2440x1220');
  editor.run('undoHistory.undo();undoHistory.undo()');
  assert.equal(state(), before);
  assert.equal(editor.run('byId("sheet").value'), '2800x2070');
  assert.equal(editor.run('commitEdit(()=>{})'), true);
  assert.equal(editor.run('undoHistory.undoCount'), 0);
});
