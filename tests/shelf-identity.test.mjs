import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { prepareCandidate } from '../project-transaction.mjs';
import { createIntegrityCheck, createNormalizer } from '../project-integrity.mjs';
import * as identity from '../panel-identity.mjs';
import { adaptTechTemplate } from '../tech-data/assembly-adapter.mjs';

const source = fs.readFileSync(new URL('../assembly-editor.js', import.meta.url), 'utf8');
const functions = [...source.matchAll(/^function \w+\([^]*?^\}/gm)].map(match => match[0]).join('\n');
const template = JSON.parse(fs.readFileSync(new URL('../tech-data/base-module-pack.json', import.meta.url), 'utf8'))
  .templates.find(item => item.id === 'base');

function editor() {
  const context = vm.createContext({ ...identity, structuredClone, prepareCandidate, createIntegrityCheck, createNormalizer,
    parameters: { ...adaptTechTemplate(template).parameters, shelves: 3, divider: false } });
  vm.runInContext(`let serial=0; const materialCodePattern=/^[a-z0-9_-]{1,40}$/; const products=[]; let selected={};
    const approachVectors={front:1};let projectResources={assemblyPlan:{operations:[]},diagnostics:[]};
    ${functions}
    syncInputs=()=>{}; buildEditor=()=>{}; renderModel=()=>syncPanelIdentities(); renderTree=()=>syncPanelIdentities();
    const cabinet=newCabinet(parameters); products.push(cabinet);
    const shelves=()=>generatedParts(cabinet).filter(part=>part.name.startsWith('Полка'));`, context);
  return code => vm.runInContext(code, context);
}

test('editor keeps the lost target when the middle shelf is removed and a new one inserted', () => {
  const run = editor();
  assert.equal(run('shelves()[1].id'), identity.legacyShelfId(1));
  run(`cabinet.overrides[shelves()[2].id]={...shelves()[2],width:500};
    projectResources.assemblyPlan={operations:[{id:'op',productId:cabinet.id,targetPartId:shelves()[1].id}]};
    commitEdit(draft=>{bindInDraft(draft,draft.resources.assemblyPlan.operations[0])});`);
  const [first, middle, last] = JSON.parse(run('JSON.stringify(shelves().map(part=>part.id))'));
  assert.ok(identity.decodePanelKey(middle));
  assert.equal(run('projectResources.assemblyPlan.operations[0].targetPartId'), middle);

  run('changeShelf(cabinet,1,"remove")');
  assert.deepEqual(JSON.parse(run('JSON.stringify(shelves().map(part=>part.id))')), [first, last]);
  assert.equal(run('shelves()[1].width'), 500);
  run('changeShelf(cabinet,1,"insert")');
  const ids = JSON.parse(run('JSON.stringify(shelves().map(part=>part.id))'));
  assert.deepEqual([ids[0], ids[2]], [first, last]);
  assert.notEqual(ids[1], middle);
  assert.equal(run('projectResources.assemblyPlan.operations[0].targetPartId'), middle);
  assert.equal(run('validCabinet(cabinet.parameters)'), true);
});

test('count changes follow the end, copies get fresh keys and new cabinets inherit none', () => {
  const run = editor();
  run('commitEdit(draft=>{activateInDraft(draft.products.find(item=>item.id===cabinet.id),draft)})');
  const before = JSON.parse(run('JSON.stringify(shelves().map(part=>part.id))'));
  run('cabinet.parameters={...cabinet.parameters,shelves:2};syncPanelIdentities()');
  run('cabinet.parameters={...cabinet.parameters,shelves:3};syncPanelIdentities()');
  const after = JSON.parse(run('JSON.stringify(shelves().map(part=>part.id))'));
  assert.deepEqual(after.slice(0, 2), before.slice(0, 2));
  assert.notEqual(after[2], before[2]);
  run('const clone=newCabinet(cabinet.parameters)');
  assert.equal(run('clone.parameters.panelIdentity'), undefined);
  run('copyPanelIdentity(cabinet,clone)');
  assert.ok(JSON.parse(run('JSON.stringify(generatedParts(clone).map(part=>part.id))')).every(id => !after.includes(id)));
});

test('default values of the manual operation form satisfy native number validation', () => {
  for (const name of ['accessWidth', 'accessHeight']) {
    assert.match(source, new RegExp(`name="${name}" type="number" min="1" max="1000" value="100" step="1"`));
  }
});

test('copied operations map live targets and internal order, keeping lost and external references raw', () => {
  const run = editor();
  run(`commitEdit(draft=>{activateInDraft(draft.products.find(item=>item.id===cabinet.id),draft)});
    const live=shelves()[0].id;
    const base={productId:cabinet.id,dependsOn:[]};
    const operations=[{...base,id:'a',targetPartId:live},{...base,id:'b',targetPartId:'p1:x:shelf:y',dependsOn:['a','other']},
      {id:'other',productId:'elsewhere',targetPartId:'part-1',dependsOn:[]}];
    const clone=newCabinet(cabinet.parameters);
    const map=copyPanelIdentity(cabinet,clone);
    let n=0;
    const copies=copyProductOperations(operations,cabinet.id,clone.id,map,()=>'new-'+(++n));`);
  const copies = JSON.parse(run('JSON.stringify(copies)'));
  assert.deepEqual(copies.map(item => item.id), ['new-1', 'new-2']);
  assert.ok(copies.every(item => item.productId === run('clone.id')));
  assert.equal(copies[0].targetPartId, run('map.get(live)'));
  assert.equal(copies[1].targetPartId, 'p1:x:shelf:y');
  assert.deepEqual(copies[1].dependsOn, ['new-1', 'other']);
  assert.equal(run('operations[0].targetPartId'), run('live'));
});

test('every generated panel gets a unique key; constant roles survive, a re-enabled back is new', () => {
  const run = editor();
  run('cabinet.parameters={...cabinet.parameters,dividerCount:1,doors:2,drawers:2,back:true}');
  const names = () => JSON.parse(run('JSON.stringify(generatedParts(cabinet).map(part=>[part.name,part.id]))'));
  const legacy = names();
  run(`projectResources.assemblyPlan={operations:generatedParts(cabinet).map((part,i)=>({id:'op'+i,productId:cabinet.id,targetPartId:part.id}))};
    commitEdit(draft=>{bindInDraft(draft,draft.resources.assemblyPlan.operations[0])});`);
  const keyed = names();
  assert.deepEqual(keyed.map(([name]) => name), legacy.map(([name]) => name));
  assert.ok(keyed.every(([, id]) => identity.decodePanelKey(id)));
  assert.equal(new Set(keyed.map(([, id]) => id)).size, keyed.length);
  assert.deepEqual(JSON.parse(run('JSON.stringify(projectResources.assemblyPlan.operations.map(o=>o.targetPartId))')), keyed.map(([, id]) => id));

  const idOf = (list, name) => list.find(item => item[0] === name)?.[1];
  run('cabinet.parameters={...cabinet.parameters,back:false,doors:1,width:900};syncPanelIdentities()');
  run('cabinet.parameters={...cabinet.parameters,back:true,doors:2};syncPanelIdentities()');
  const after = names();
  for (const name of ['Боковина левая', 'Дно', 'Фасад 1', 'Шухляда 2 перед', 'Перегородка 1']) {
    assert.equal(idOf(after, name), idOf(keyed, name), name);
  }
  for (const name of ['Задняя стенка', 'Фасад 2']) assert.notEqual(idOf(after, name), idOf(keyed, name), name);
  assert.equal(run('validCabinet(cabinet.parameters)'), true);
});

test('a shelf-only identity loads, completes without rebinding lost references by name', () => {
  const run = editor();
  run(`cabinet.parameters={...cabinet.parameters,panelIdentity:{version:1,productKey:'old',shelves:['a','b','c']}};
    projectResources.assemblyPlan={operations:[{id:'lost',productId:cabinet.id,targetPartId:'part-%D0%9F%D0%BE%D0%BB%D0%BA%D0%B0%202'},
      {id:'side',productId:cabinet.id,targetPartId:identity_legacy('Дно')}]};`.replace("identity_legacy('Дно')", 'legacyPanelId("Дно")'));
  assert.equal(run('validCabinet(cabinet.parameters)'), true);
  run('commitEdit(draft=>{activateInDraft(draft.products.find(item=>item.id===cabinet.id),draft)})');
  const [lost, side] = JSON.parse(run('JSON.stringify(projectResources.assemblyPlan.operations.map(o=>o.targetPartId))'));
  assert.ok(lost.startsWith('part-'));
  assert.equal(run('findPartById(getProductParts(cabinet),projectResources.assemblyPlan.operations[0].targetPartId)'), undefined);
  assert.equal(side, 'p1:old:bottom:main');
  assert.equal(run('shelves()[1].id'), 'p1:old:shelf:b');
  assert.equal(run('validPanelIdentity({version:1,productKey:"x",shelves:[],dividers:[]})'), false);
});
