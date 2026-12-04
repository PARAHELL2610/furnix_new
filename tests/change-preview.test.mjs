import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditor } from './support/editor-harness.mjs';
import { DEMO } from './support/stage2-cases.mjs';

function editor() {
  const editor = createEditor();
  editor.context.input = structuredClone(DEMO);
  editor.run(`const cabinet=newCabinet(input,0,0);products.push(cabinet);generateDraftAssemblyPlan();`);
  editor.prepare();
  const describe = mutate => JSON.parse(editor.run(`(()=>{const base=projectInputs();const next=buildCandidate(${mutate}).state;
    return JSON.stringify(describeChange(base,next,cabinet.id,previewRules()))})()`));
  const state = () => editor.run('JSON.stringify(projectInputs())+selected.productId');
  return { editor, describe, state };
}
const parameters = values => `draft=>{Object.assign(draft.products[0].parameters,${JSON.stringify(values)})}`;

test('a pure resize has no consequences and can be applied at once', () => {
  const { describe, state } = editor();
  const before = state();
  const result = describe(parameters({ width: 1100 }));
  assert.equal(result.significant, false);
  assert.deepEqual(result.parameters, [{ key: 'width', label: 'Ширина', from: '1200', to: '1100' }]);
  assert.ok(result.resized.includes('Дно'));
  assert.deepEqual(result.removed, []);
  assert.equal(state(), before);
});

test('removed panels and lost operations are listed and make the change significant', () => {
  const { describe } = editor();
  const result = describe(parameters({ shelves: 2 }));
  assert.equal(result.significant, true);
  assert.deepEqual(result.count, { from: 12, to: 10 });
  assert.deepEqual(result.removed, ['Полка 3', 'Полка 4']);
  assert.deepEqual(result.lostOperations, ['Установити: Полиця 3', 'Установити: Полиця 4']);
});

test('a manual edit is offered for a decision only when its parametric value moves, and is kept by default', () => {
  const { editor: instance, describe } = editor();
  instance.run(`const bottom=generatedParts(cabinet).find(p=>p.name==='Дно');
    cabinet.overrides[bottom.id]={name:'Дно',length:700,width:600,thickness:18,x:bottom.x,y:bottom.y,z:bottom.z};`);
  const unrelated = describe(parameters({ shelves: 4, color: 'white' }));
  assert.deepEqual(unrelated.manualEdits, []);
  const result = describe(parameters({ width: 900 }));
  assert.equal(result.manualEdits.length, 1);
  assert.deepEqual(result.manualEdits[0].values.find(item => item.key === 'length'), { key: 'length', label: 'довжина', kept: 700, recalculated: 864 });
  assert.equal(result.significant, true);
  const kept = JSON.parse(instance.run(`(()=>{const s=buildCandidate(${parameters({ width: 900 })}).state;return JSON.stringify(Object.values(s.products[0].overrides))})()`));
  assert.equal(kept[0].length, 700);
  const recalculated = JSON.parse(instance.run(`(()=>{const s=buildCandidate(draft=>{draft.products[0].parameters.width=900;
    recalculateOverride(draft.products[0],generatedParts(cabinet).find(p=>p.name==='Дно').id,previewRules())}).state;return JSON.stringify(s.products[0].overrides)})()`));
  assert.deepEqual(recalculated, {});
});

test('a new cabinet is described with its parts, area and neighbour without being added', () => {
  const { editor: instance, state } = editor();
  const before = state();
  const result = JSON.parse(instance.run(`(()=>{const extra=newCabinet({...input,name:'Нове',width:600,height:720,depth:560,shelves:1},2000,0);
    const base=projectInputs();const next=buildCandidate(draft=>{draft.products.push(extra)}).state;
    return JSON.stringify(describeNewCabinet(base,next,extra.id,previewRules()))})()`));
  assert.equal(result.count, 9);
  assert.equal(result.neighbour, DEMO.name);
  assert.ok(result.area > 2 && result.area < 3);
  assert.equal(state(), before);
});
