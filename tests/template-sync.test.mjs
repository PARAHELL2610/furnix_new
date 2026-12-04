// Stage 1: the tree, the 3D scene and the specification show one project model.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createEditor } from './support/editor-harness.mjs';
import { adaptTechTemplate, mountTechTemplates } from '../tech-data/assembly-adapter.mjs';

const editorSource = fs.readFileSync(new URL('../assembly-editor.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const pack = JSON.parse(fs.readFileSync(new URL('../tech-data/base-module-pack.json', import.meta.url), 'utf8'));
const base = adaptTechTemplate(pack.templates.find(row => row.id === 'base')).parameters;
const tall = { ...base, name: 'Високий шкаф', width: 1200, height: 2200, depth: 600, shelves: 4 };

// The real renderModel, drawModel and selectItem over a scene that only remembers its objects.
function scene() {
  const editor = createEditor({ without: ['modelGroup', 'rightSidebar', 'universalExportPanel', 'hardwareBomPanel', 'interfaceBomPanel', 'workspaceNavigation'] });
  const real = name => editorSource.match(new RegExp(`^function ${name}\\([^]*?^\\}`, 'm'))[0];
  editor.run(`var modelGroup={children:[],remove(object){this.children.splice(this.children.indexOf(object),1);}};
    var THREE={Color:class{lerp(){return this;}getHex(){return 0;}}};var sketchMode=null;
    ${real('renderModel')}\n${real('selectItem')}
    addBox=(box,color,selection,key)=>{modelGroup.children.push({key,visible:true,userData:{selection},traverse(fn){fn(this);}});};
    addFastener=()=>{};addOverlayBox=()=>{};renderAssemblyPlan=()=>{};renderFacadeSketch=()=>{};renderFurnitureSetPanel=()=>{};
    syncConstructionOptionsUi=()=>{};materialDisplayColor=()=>0;projectResources.collisionSettings.showSweptEnvelope=false;`);
  editor.context.input = structuredClone({ tall, base });
  editor.run('byId("assembly-plan").open=false;projectResources.sheetSettings=readSheetSettings();products.push(newCabinet(input.tall,0,0));selected={productId:products[0].id,partId:null,connectionId:null,hardwareComponentId:null};renderModel();');
  return editor;
}
const json = (editor, code) => JSON.parse(editor.run(`JSON.stringify(${code})`));
const objects = editor => json(editor, 'modelGroup.children.map(object=>object.key).sort()');
const owners = editor => [...new Set(objects(editor).map(key => key.split(':')[0]))].sort();
const ids = editor => json(editor, 'products.map(product=>product.id)');
const spec = editor => [editor.run('byId("specification-product").textContent'), editor.run('byId("count").textContent')];

test('adding a template keeps the tall cabinet in the data and the scene and selects the new one', () => {
  const editor = scene();
  const [tallId] = ids(editor);
  editor.run('addCabinet(input.base)');
  const [first, added] = ids(editor);
  assert.equal(first, tallId);
  assert.notEqual(added, tallId);
  assert.equal(editor.run('selected.productId'), added);
  assert.deepEqual(owners(editor), [tallId, added].sort());
  assert.deepEqual(spec(editor), [`Корпус: ${base.name} · ID ${added}`, 9]);
  editor.run(`selectItem(products[0].id)`);
  assert.equal(spec(editor)[0], `Корпус: Високий шкаф · ID ${tallId}`);
});

test('replacing removes only the target from data, scene and checks, and takes its place', () => {
  const editor = scene();
  editor.run('addCabinet({...input.base,name:"Сусід"});selectItem(products[0].id,generatedParts(products[0])[0].id)');
  const [tallId, neighbour] = ids(editor);
  const target = json(editor, 'replacementTarget()');
  assert.deepEqual([target.id, target.name, target.partName], [tallId, 'Високий шкаф', 'Боковина ліва']);
  const before = editor.run('JSON.stringify(products[1])');
  editor.run('products[0].y=0;replaceCabinet(selected.productId,input.base)');
  const [replacement, kept] = ids(editor);
  assert.equal(kept, neighbour);
  assert.notEqual(replacement, tallId);
  assert.equal(editor.run('JSON.stringify(products[1])'), before);
  assert.deepEqual(json(editor, '[products[0].x,products[0].z,selected.productId,selected.partId]'), [0, 0, replacement, null]);
  assert.deepEqual(owners(editor), [replacement, neighbour].sort());
  assert.ok(json(editor, 'validateProject()').every(issue => !issue.includes('Високий шкаф')));
});

test('a refused replacement keeps the project and the selection', () => {
  const editor = scene();
  editor.run('selectItem(products[0].id,generatedParts(products[0])[1].id)');
  const state = () => [editor.run('JSON.stringify(products)'), editor.run('JSON.stringify(selected)'), objects(editor)];
  const before = state();
  assert.equal(editor.run('replaceCabinet(selected.productId,{...input.base,width:1})'), null);
  assert.equal(editor.run('replaceCabinet("product-absent",input.base)'), null);
  assert.deepEqual(state(), before);
  assert.match(editor.run('selected={productId:null};replacementTarget().reason'), /не вибрано виріб/);
});

test('undo of a replacement restores the replaced cabinet and moves the selection to it', () => {
  const editor = scene();
  editor.run(`undoHistory=createUndoHistory({serialize:()=>JSON.stringify(projectInputs()),restore:text=>writeProjectInputs(JSON.parse(text))});
    undoHistory.reset();addCabinet(input.base);selectItem(products[0].id);undoHistory.reset();`);
  const before = ids(editor);
  editor.run('replaceCabinet(products[0].id,input.base);renderResourceControls=()=>{};refreshMaterialSelects=()=>{};stepUndoHistory(-1)');
  assert.deepEqual(ids(editor), before);
  assert.equal(editor.run('selected.productId'), before[0]);
  assert.deepEqual(owners(editor), [...before].sort());
});

test('three rebuilds give the same products, parts, objects and selection', () => {
  const editor = scene();
  editor.run('addCabinet(input.base);selectItem(products[1].id,generatedParts(products[1])[0].id)');
  const state = () => [editor.run('JSON.stringify(products.map(p=>[p.id,p.name,generatedParts(p).map(part=>part.id)]))'),
    editor.run('JSON.stringify(selected)'), objects(editor), spec(editor)];
  const before = state();
  for (let press = 0; press < 3; press++) {
    editor.run('renderModel()');
    assert.deepEqual(state(), before);
  }
  assert.equal(new Set(before[2]).size, before[2].length);
});

test('a 3D pick selects the same detail; hidden layers, drafts and unknown products are skipped', () => {
  const editor = scene();
  editor.run('addCabinet(input.base);var side=generatedParts(products[1])[0].id;selectItem(products[0].id)');
  editor.run(`var wanted={productId:products[1].id,partId:side};
    var openedTabs=[];var workspaceNavigation={select:(...call)=>openedTabs.push(call)};
    var hits=[{object:{visible:false,userData:{selection:{productId:products[0].id}}}},{object:{visible:true,userData:{}}},{object:{visible:true,userData:{selection:wanted}}}];`);
  assert.equal(editor.run('selectFromScene(pickSceneSelection(hits))'), true);
  assert.deepEqual(json(editor, '[selected.productId,selected.partId]'), json(editor, '[wanted.productId,side]'));
  assert.equal(spec(editor)[0], `Корпус: ${base.name} · ID ${editor.run('products[1].id')}`);
  assert.deepEqual(json(editor, 'openedTabs'), [['project', false]]);
  assert.equal(editor.run('selectFromScene({productId:"product-draft"})'), false);
  assert.equal(editor.run('var wizardSession={};selectFromScene({productId:products[0].id})'), false);
  assert.equal(editor.run('selected.partId'), editor.run('side'));
});

test('a saved project with two cabinets opens with the same composition', async () => {
  const editor = scene();
  editor.run('addCabinet(input.base)');
  const composition = target => json(target, 'products.map(p=>[p.name,p.x,p.z,p.parameters.width,p.parameters.height,generatedParts(p).map(part=>part.name)])');
  const saved = editor.run('JSON.stringify(projectDocument())');
  const reopened = createEditor();
  await reopened.open(saved);
  assert.deepEqual(composition(reopened), composition(editor));
  assert.equal(new Set(ids(reopened)).size, 2);
  assert.equal(reopened.run('selected.partId'), null);
});

// A minimal DOM: enough for the template list.
function fakeDom() {
  const create = () => {
    const node = { children: [], dataset: {}, listeners: {}, textContent: '', value: '',
      append(child) { this.children.push(child); },
      replaceChildren() { this.children = []; this.textContent = ''; },
      addEventListener(type, run) { this.listeners[type] = run; },
      setAttribute() {},
      get childElementCount() { return this.children.length; } };
    return node;
  };
  const host = create();
  host.ownerDocument = { createElement: create };
  const all = node => [node, ...node.children.flatMap(all)];
  return { host, find: predicate => all(host).filter(predicate) };
}

test('the library offers both commands and explains why replacing is unavailable', async () => {
  const { host, find } = fakeDom();
  const calls = [];
  let target = { id: null, reason: 'не вибрано виріб.' };
  const library = await mountTechTemplates(host, {
    validate: () => true, replacement: () => target,
    add: parameters => calls.push(['add', parameters.name]),
    replace: (id, parameters) => calls.push(['replace', id, parameters.name]),
    fetcher: async path => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8')) }),
  });
  const buttons = action => find(node => node.dataset.templateAction === action);
  const status = () => find(node => node.id === 'tech-replace-target')[0].textContent;
  assert.ok(buttons('add').length > 0);
  assert.equal(buttons('replace').length, buttons('add').length);
  assert.ok(buttons('replace').every(button => button.disabled));
  assert.match(status(), /недоступна: не вибрано виріб/);
  target = { id: 'product-7', name: 'Пенал', partName: 'Дно', reason: '' };
  library.refresh();
  assert.ok(buttons('replace').every(button => !button.disabled));
  assert.equal(status(), 'Буде замінено корпус «Пенал» (вибрана деталь «Дно» належить йому).');
  buttons('add')[0].listeners.click();
  buttons('replace')[0].listeners.click();
  assert.deepEqual(calls.map(call => call[0]), ['add', 'replace']);
  assert.equal(calls[1][1], 'product-7');
});
