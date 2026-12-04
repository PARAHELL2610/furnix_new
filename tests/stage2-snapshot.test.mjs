import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditor } from './support/editor-harness.mjs';
import { DEMO } from './support/stage2-cases.mjs';
import { referenceIntersect } from './support/obb-reference.mjs';

function random(seed) {
  let state = seed;
  return () => { state = (state * 1664525 + 1013904223) % 4294967296; return state / 4294967296; };
}

function randomAxes(next) {
  // A random rotation built from two Gram–Schmidt vectors; every third box stays axis aligned.
  if (next() < 0.33) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const unit = v => { const n = Math.hypot(...v) || 1; return v.map(x => x / n); };
  const a = unit([next() - 0.5, next() - 0.5, next() - 0.5]);
  const raw = [next() - 0.5, next() - 0.5, next() - 0.5];
  const dot = raw.reduce((sum, x, i) => sum + x * a[i], 0);
  const b = unit(raw.map((x, i) => x - dot * a[i]));
  return [a, b, [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]];
}

test('the broad phase never changes the result of the exact intersection test', () => {
  const editor = createEditor();
  const exact = editor.context;
  const next = random(7);
  let hits = 0;
  for (let i = 0; i < 60000; i++) {
    const box = spread => ({ center: [next() * spread, next() * spread, next() * spread],
      size: [1 + next() * 600, 1 + next() * 600, 1 + next() * 30], axes: randomAxes(next) });
    const spread = [100, 600, 1500][i % 3];
    const a = box(spread), b = box(spread);
    const clearance = [-2, 0, 10, 100][i % 4];
    const expected = referenceIntersect(a, b, clearance);
    exact.a = a; exact.b = b; exact.c = clearance;
    assert.equal(editor.run('orientedBoxesIntersect(a,b,c)'), expected, JSON.stringify({ a, b, clearance }));
    if (expected) hits++;
  }
  assert.ok(hits > 5000 && hits < 55000, String(hits));
});

test('calculating a snapshot changes neither the project nor the published results, and repeats exactly', () => {
  const editor = createEditor();
  editor.context.input = structuredClone(DEMO);
  editor.run(`for(let i=0;i<3;i++)products.push(newCabinet(input,i*1210,0));generateDraftAssemblyPlan();
    projectResources.environmentZones=[{id:'z',name:'Труба',type:'pipe',x:0,y:500,z:700,width:300,height:300,depth:300}];`);
  editor.prepare();
  const state = () => editor.run('JSON.stringify({products,projectResources,selected,latestProjectIssues:typeof latestProjectIssues==="undefined"?null:latestProjectIssues})');
  const before = state();
  const read = () => editor.run('JSON.stringify((s=>({issues:s.issues,motion:s.collision.issues,zones:[...s.collision.highlighted],order:s.analysis.issues,parts:[...s.parts.values()]}))(computeSnapshot()))');
  const first = read();
  assert.equal(read(), first);
  assert.equal(state(), before);
  const result = JSON.parse(first);
  assert.ok(result.motion.length > 0);
  assert.deepEqual(result.zones, ['z']);
});

test('a corner drag previews without touching the project and commits once on release', () => {
  const editor = createEditor();
  editor.context.input = structuredClone(DEMO);
  editor.run(`products.push(newCabinet(input,0,0));selected={productId:products[0].id};var cornerDrag=null,controls={},drawn=[],renders=[];
    drawModel=()=>drawn.push(products[0].parameters.width);renderModel=()=>renders.push(1);
    syncInputs=renderTree=buildEditor=renderUndoControls=()=>{};`);
  const begin = () => editor.run(`cornerDrag={product:products[0],before:{parameters:products[0].parameters,x:0,y:0,z:0},signs:[1,1,1],
    horizontalAxis:0,horizontal:[1,0],vertical:[0,-1],startX:0,startY:0,controlsEnabled:true,pointerId:1,frame:null,
    handle:{hasPointerCapture:()=>false}}`);
  const state = () => editor.run('JSON.stringify(products)');
  const before = state();
  begin();
  editor.run('applyCornerResize(cornerDrag,{clientX:100,clientY:0});applyCornerResize(cornerDrag,{clientX:200,clientY:0})');
  assert.equal(state(), before);
  assert.deepEqual(JSON.parse(editor.run('JSON.stringify(drawn)')), [1300, 1400]);
  editor.run('finishCornerDrag({pointerId:1},true)');
  assert.equal(state(), before);
  assert.equal(editor.run('renders.length'), 1);
  begin();
  editor.run('finishCornerDrag({pointerId:1,clientX:50,clientY:0})');
  assert.equal(editor.run('products[0].parameters.width'), 1250);
  assert.equal(editor.run('renders.length'), 2);
});
