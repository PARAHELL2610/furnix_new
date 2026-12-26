import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditor } from './support/editor-harness.mjs';
import { DEMO } from './support/stage2-cases.mjs';

test('real wizard draft cancellation preserves project and confirmation applies one cabinet', () => {
  const editor = createEditor({ without: ['sidebar', 'aiCore'] });
  editor.context.input = structuredClone(DEMO);
  editor.run(`var wizardSession = null, sidebar = {classList:{add(){},remove(){}}}, changeWizard = {show(v){globalThis.wizardView=v},hide(){}};
    var aiCore={cancel(){}}; drawModel=()=>{};
    products.push(newCabinet(input,0,0)); generateDraftAssemblyPlan();`);
  editor.prepare();
  const before = editor.run('JSON.stringify(projectInputs())');
  editor.run(`wizardSession={kind:'create',aiPreview:true,baseSerial:serial,title:'AI',values:{...input,name:'AI',width:600,height:720,depth:560,shelves:0,doors:0,drawers:0,divider:false,dividerCount:0}}; refreshWizard()`);
  assert.equal(editor.run('JSON.stringify(projectInputs())'), before);
  assert.equal(editor.run('wizardView.readOnly'), true);
  assert.equal(editor.run('wizardView.errors.length'), 0);
  assert.ok(editor.run('wizardView.previewParts.length') > 0);
  editor.run('cancelWizard()');
  assert.equal(editor.run('JSON.stringify(projectInputs())'), before);
  editor.run(`wizardSession={kind:'create',aiPreview:true,baseSerial:serial,title:'AI',values:{...input,name:'AI',width:600,height:720,depth:560,shelves:0,doors:0,drawers:0,divider:false,dividerCount:0}}; refreshWizard(); applyWizard()`);
  assert.equal(editor.run('products.length'), 2);
  assert.equal(editor.run('products[1].parameters.width'), 600);
});
