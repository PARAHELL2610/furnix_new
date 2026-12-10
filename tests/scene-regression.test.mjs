import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { prepareCandidate } from '../project-transaction.mjs';
import { evaluateGraph } from '../dependency-graph.mjs';
import { buildProjectGraph } from '../product-graph.mjs';
import { createIntegrityCheck, createNormalizer } from '../project-integrity.mjs';
import { adaptTechTemplate } from '../tech-data/assembly-adapter.mjs';
import { partLabel } from '../part-labels.mjs';

const source = fs.readFileSync(new URL('../assembly-editor.js', import.meta.url), 'utf8');
const functions = [...source.matchAll(/^function \w+\([^]*?^\}/gm)].map(m => m[0]).join('\n');
const template = JSON.parse(fs.readFileSync(new URL('../tech-data/base-module-pack.json', import.meta.url), 'utf8')).templates.find(t => t.id === 'base');
function context() {
  const nodes = new Map();
  const ctx = vm.createContext({
    prepareCandidate, createIntegrityCheck, createNormalizer, evaluateGraph, buildProjectGraph, partLabel,
    parameters: adaptTechTemplate(template).parameters,
    byId: id => { if (!nodes.has(id)) nodes.set(id, {}); return nodes.get(id); },
  });
  vm.runInContext(`let serial=0; const materialCodePattern=/^[a-z0-9_-]{1,40}$/; const products=[]; let selected={};
    const identityAxes=[[1,0,0],[0,1,0],[0,0,1]];
    let latestCollisionIssues=[];let highlightedEnvironmentZoneIds=new Set();
    const approachVectors={front:1};const projectResources={assemblyPlan:{operations:[]},diagnostics:[],environmentZones:[],collisionSettings:{doorOpenAngle:95,singleDoorHinge:'left',drawerExtension:400,angularStep:5,linearStep:25,clearance:10,toolAccessDepth:0,toolAccessWidth:0}};
    const hardwareCategoryLabels={};` + functions, ctx);
  return { ctx, nodes, run: code => vm.runInContext(code, ctx) };
}

test('configured rear panels retain dimensions, material and placement through JSON', () => {
  const {run} = context();
  run(`const cabinet = newCabinet({...parameters, back:true});
    const originalBack = generatedParts(cabinet).find(part => part.orientation === 'back');
    cabinet.parameters.constructionOptions = {...cabinet.parameters.constructionOptions,
      backPanel: {material:'cabinet', thickness:16, width:450, height:500, offset:4, fixing:'screws'}};
    const restored = JSON.parse(JSON.stringify(cabinet));
    const configuredBack = generatedParts(restored).find(part => part.orientation === 'back');`);
  assert.equal(run('originalBack.thickness'), 3);
  assert.equal(run('configuredBack.thickness'), 16);
  assert.equal(run('configuredBack.length'), 450);
  assert.equal(run('configuredBack.width'), 500);
  assert.equal(run('configuredBack.z'), -12);
  assert.equal(run('configuredBack.material'), run('cabinet.parameters.color'));
  assert.equal(run("restored.parameters.back = false; generatedParts(restored).some(part => part.orientation === 'back')"), false);
});

test('template adds a separate cabinet and selected specification has nine parts', () => {
  const {run,nodes}=context();
  run(`const old=newCabinet({...parameters,width:1200,height:2200,depth:600,name:'Tall'});products.push(old);
    selectItem=id=>{selected={productId:id};}; frameAssembly=()=>{};
    const added=addCabinet(parameters);updateProjectSpecification();`);
  assert.equal(run('products.length'),2);
  assert.equal(run('added.x'),1000);
  assert.equal(run('products[0].parameters.height'),2200);
  assert.equal(run('generatedParts(added).length'),9);
  assert.equal(nodes.get('count').textContent,9);
  assert.equal(nodes.get('specification-product').textContent,`Корпус: ${template.name} · ID ${run('added.id')}`);
});

test('internal facade gap is accepted while real internal overlaps remain reported', () => {
  const {run}=context();
  run('const base=newCabinet(parameters);products.push(base);');
  assert.equal(run('validateMotionAndZones().length'),0);
  run(`const door=generatedParts(base).find(p=>p.name==='Фасад 2');base.overrides[door.id]={...door,x:door.x-100};`);
  assert.ok(run('validateMotionAndZones().some(i=>i.includes("конфлікт руху"))'));
});

test('clearance between different cabinets remains active', () => {
  const {run}=context();
  run(`const a=newCabinet(parameters);const b=newCabinet(parameters,605,0);products.push(a,b);`);
  assert.ok(run('validateMotionAndZones().length > 0'));
  run('b.x=1000;');
  assert.equal(run('validateMotionAndZones().length'),0);
});

test('cleanup detaches objects, traverses nested resources, and disposes shared resources once', () => {
  const {ctx,run}=context();
  class Group {
    constructor(){this.children=[];this.parent=null;}
    add(child){this.children.push(child);child.parent=this;}
    remove(child){const at=this.children.indexOf(child);if(at>=0){this.children.splice(at,1);child.parent=null;}}
    traverse(fn){fn(this);this.children.forEach(child=>child.traverse(fn));}
  }
  const group=new Group(),nested=new Group(),mesh=new Group();
  let geometryCalls=0,materialCalls=0;
  const geometry={dispose(){geometryCalls++;}},material={dispose(){materialCalls++;}};
  nested.geometry=geometry;mesh.geometry=geometry;mesh.material=[material,material];
  nested.add(mesh);group.add(nested);ctx.group=group;
  run('disposeGroup(group)');
  assert.equal(group.children.length,0);assert.equal(nested.parent,null);
  assert.equal(geometryCalls,1);assert.equal(materialCalls,1);
  for(let i=0;i<3;i++){group.add(nested);run('disposeGroup(group)');assert.equal(group.children.length,0);assert.equal(nested.parent,null);}
});


test('rebuilding and deleting a cabinet keeps scene keys and specification in sync', () => {
  const {run,nodes}=context();
  run(`const modelGroup={children:[],remove(object){this.children.splice(this.children.indexOf(object),1);object.parent=null;}};
    const THREE={Color:class {lerp(){return this;}getHex(){return 0;}}};
    const undoHistory={observe(){}};const sketchMode=null;const voiceSetPreviewBoxes=[];
    analyzeAssemblyPlan=()=>({issues:[]});validateProject=()=>[];renderAssemblyPlan=()=>{};
    renderFacadeSketch=()=>{};displayGeometryIssues=()=>{};renderFurnitureSetPanel=()=>{};renderUndoControls=()=>{};
    syncConstructionOptionsUi=()=>{};
    materialDisplayColor=()=>0;projectResources.collisionSettings.showSweptEnvelope=false;
    addBox=(box,color,selection,key)=>{const object={key,parent:modelGroup,traverse(fn){fn(this);}};modelGroup.children.push(object);};
    const old=newCabinet({...parameters,width:1200,height:2200,depth:600,name:'Tall'});
    const base=newCabinet(parameters,1000,0);products.push(old,base);selected={productId:base.id};
    renderModel();const firstObjects=[...modelGroup.children];const firstKeys=modelGroup.children.map(o=>o.key).sort().join('|');
    renderModel();renderModel();`);
  assert.equal(run('modelGroup.children.map(o=>o.key).sort().join("|")'),run('firstKeys'));
  assert.ok(run('firstObjects.every(o=>o.parent===null)'));
  assert.equal(run('new Set(modelGroup.children.map(o=>o.key)).size'),run('modelGroup.children.length'));
  run('products.splice(0,1);renderModel();');
  assert.equal(run('modelGroup.children.length'),9);
  assert.ok(run('modelGroup.children.every(o=>o.key.startsWith(base.id+":"))'));
  assert.equal(nodes.get('count').textContent,9);
});
