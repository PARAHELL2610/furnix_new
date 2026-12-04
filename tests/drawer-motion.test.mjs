// A drawer moves as a whole: none of its own panels may stay behind and be reported as an obstacle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditor } from './support/editor-harness.mjs';

const cabinet = { name: 'Тумба', width: 600, height: 720, depth: 560, thickness: 18, shelves: 0,
  divider: false, back: true, color: 'white', doors: 0, drawers: 2 };

test('narrow and wide drawer cabinets move without hitting their own carcass', () => {
  for (const width of [450, 675, 840]) {
    const editor = createEditor();
    editor.context.input = { ...structuredClone(cabinet), width, drawers: 3 };
    assert.equal(editor.run('products.push(newCabinet(input));JSON.stringify(checkMotionAndZones().issues.filter(issue=>!issue.startsWith("Інформація:")))'), '[]', `width ${width}`);
  }
});

test('every panel of a drawer travels with it and the drawers do not report each other', () => {
  const editor = createEditor();
  editor.context.input = structuredClone(cabinet);
  editor.run('products.push(newCabinet(input))');
  const read = code => JSON.parse(editor.run(`JSON.stringify(${code})`));
  const parts = read('generatedParts(products[0]).filter(part=>part.name.startsWith("Шухляда ")).map(part=>part.name)');
  const moving = read('getMotionAssemblies(products[0]).filter(m=>m.kind==="drawer").flatMap(m=>m.parts.map(e=>e.part.name))');
  assert.equal(parts.length, 12);
  // The decorative front is wider than it is tall and stays above the floor; cut sizes are unchanged.
  const front = read('(()=>{const p=generatedParts(products[0]).find(p=>p.name==="Шухляда 1 декоративний фасад");const b=boundsOf(partBox(p,products[0]));return {cut:[p.length,p.width],width:b[0].max-b[0].min,height:b[1].max-b[1].min,bottom:b[1].min,frame:panelFrameForPart(p,products[0]).axes[0]};})()');
  assert.deepEqual(front.cut, [552, 160]);
  assert.deepEqual([front.width, front.height, front.frame], [552, 160, [1, 0, 0]]);
  assert.ok(front.bottom > 0);
  const bottom = read('(()=>{const p=generatedParts(products[0]).find(p=>p.name==="Шухляда 1 дно");const b=boundsOf(partBox(p,products[0]));return {cut:[p.length,p.width],across:b[0].max-b[0].min,along:b[2].max-b[2].min,frame:panelFrameForPart(p,products[0]).axes.slice(0,2)};})()');
  assert.deepEqual(bottom.cut, [495, 530]);
  assert.deepEqual([bottom.across, bottom.along], [530, 495]);
  assert.deepEqual(bottom.frame, [[0, 0, 1], [1, 0, 0]]);
  assert.deepEqual([...moving].sort(), [...parts].sort());
  assert.deepEqual(read('checkMotionAndZones().issues.filter(issue=>!issue.startsWith("Інформація:"))'), []);
});

// Panels of one drawer are never compared by the collision check, so the box is verified here.
const overlapping = `(()=>{const out=[];const parts=generatedParts(products[0]).filter(p=>p.name.startsWith("Шухляда "));
  const boxes=parts.map(p=>boundsOf(partBox(p,products[0])));
  for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++)
    {const shared=[0,1,2].map(a=>Math.min(boxes[i][a].max,boxes[j][a].max)-Math.max(boxes[i][a].min,boxes[j][a].min));
     // The bottom enters each side wall by exactly the groove depth; nothing else may share volume.
     const grooved=[parts[i],parts[j]].some(p=>p.orientation==="drawer-bottom")&&[parts[i],parts[j]].some(p=>p.orientation==="drawer-side");
     if(shared.every(v=>v>0.001)&&!(grooved&&Math.abs(shared[0]-4)<0.001))out.push(parts[i].name+" / "+parts[j].name);}
  return out;})()`;
const depthSpan = name => `(()=>{const b=boundsOf(partLocalBox(generatedParts(products[0]).find(p=>p.name==="Шухляда 1 ${name}"),products[0]))[2];
  return [b.min,b.max].map(v=>v+products[0].parameters.depth/2);})()`;

test('the panels of a drawer box do not pass through each other, with or without doors', () => {
  for (const doors of [0, 2]) for (const thickness of [16, 18, 25]) {
    const editor = createEditor();
    editor.context.input = { ...structuredClone(cabinet), doors, thickness };
    editor.run('products.push(newCabinet(input))');
    const read = code => JSON.parse(editor.run(`JSON.stringify(${code})`));
    const label = `doors ${doors}, thickness ${thickness}`;
    assert.deepEqual(read(overlapping), [], label);
    const [facade, front, side, rear] = ['декоративний фасад', 'передня конструктивна стінка', 'боковина левая', 'зад'].map(name => read(depthSpan(name)));
    assert.equal(facade[0], front[1], label);
    assert.equal(front[0], side[1], label);
    assert.equal(side[0], rear[1], label);
    assert.ok(rear[0] >= 0, label);
    assert.equal(facade[1], doors ? 558 : 562 + thickness, label);
    // The bottom fills the box between the front and rear walls and enters both sides by 4 mm.
    assert.deepEqual(read(depthSpan('дно')), side, label);
    const widths = read(`(()=>{const parts=generatedParts(products[0]);const span=name=>boundsOf(partLocalBox(parts.find(p=>p.name==="Шухляда 1 "+name),products[0]))[0];
      return [span("боковина левая").max-span("дно").min,span("дно").max-span("боковина правая").min];})()`);
    assert.deepEqual(widths.map(value => Math.round(value * 1000) / 1000), [4, 4], label);
  }
});

test('drawers behind doors are inside the carcass and move without conflicts once the doors open', () => {
  const editor = createEditor();
  editor.context.input = { ...structuredClone(cabinet), doors: 2 };
  editor.run('products.push(newCabinet(input))');
  const read = code => JSON.parse(editor.run(`JSON.stringify(${code})`));
  assert.deepEqual(read('checkMotionAndZones().issues.filter(issue=>!issue.startsWith("Інформація:"))'), []);
  assert.deepEqual(read('generatedParts(products[0]).filter(p=>/^Фасад \\d+$/.test(p.name)).map(p=>[p.length,p.width])'), [[714, 295.5], [714, 295.5]]);
  // Doors that open too little still stand in the way of the drawers.
  editor.run('projectResources.collisionSettings.doorOpenAngle=20');
  assert.ok(read('checkMotionAndZones().issues').some(issue => issue.includes('(відкрито)') && issue.includes('Фасад')));
});
