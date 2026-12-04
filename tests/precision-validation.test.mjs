import { partLabel } from '../part-labels.mjs';
import { prepareCandidate } from '../project-transaction.mjs';
import { createIntegrityCheck, createNormalizer } from '../project-integrity.mjs';
import * as projectFormat from '../project-format.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { PROFILE_BASE, PROFILE_MATERIALS, precisionParts, validPrecisionConstruction } from '../cad-precision-profile.mjs';
import { buildPrecisionBom } from '../precision-bom.mjs';
import { validatePrecision, parsePrecisionReference } from '../precision-validation.mjs';
import { close, dimension, modelPointToWorld, worldPointToModel, bxf2PointToFurnix, kronasPointToFurnix } from '../geometry-precision.mjs';
import { exportUniversal } from '../universal-export.mjs';

const reference=JSON.parse(fs.readFileSync(new URL('../tech-data/precision/3860-2sb-reference.json',import.meta.url),'utf8'));
const mounting=JSON.parse(fs.readFileSync(new URL('../tech-data/precision/3860-2sb-mounting-source.json',import.meta.url),'utf8'));
const editor=fs.readFileSync(new URL('../assembly-editor.js',import.meta.url),'utf8');
const functions=[...editor.matchAll(/^function \w+\([^]*?^\}/gm)].map(m=>m[0]).join('\n');
const product=()=>({id:'control-2',type:'cabinet',name:'2.СБ',x:0,y:0,z:0,rotationY:0,parameters:structuredClone(PROFILE_BASE),overrides:{},customParts:[],hardwareComponents:[],connections:[]});
const bom=p=>buildPrecisionBom([p],precisionParts,PROFILE_MATERIALS,mounting);

test('dedicated construction reproduces seven panels in six source positions independently of the generic drawer generator',()=>{
  const p=product(),parts=precisionParts(p);assert.equal(parts.length,7);
  for(const e of reference.parts){const rows=parts.filter(p=>p.position===e.id);assert.equal(rows.length,e.quantity);for(const r of rows){assert.equal(r.length,e.length);assert.equal(r.width,e.width);assert.equal(r.thickness,e.thickness);}}
  assert.equal(parts.find(p=>p.position==='2.4').width,488);
  assert.equal(parts.find(p=>p.position==='2.5').width,96);
  assert.equal(parts.find(p=>p.position==='2.1').length,620);
  assert.equal(parts.filter(p=>p.position==='2.6').length,2);
  assert.ok(parts.filter(p=>p.position==='2.6').every(p=>p.length===289&&p.width===745.5));
  const report=validatePrecision(reference,bom(p));
  assert.equal(report.counts.FAIL,0);assert.notEqual(report.status,'PASS');assert.equal(report.productionReady,false);
});
test('width/depth dependencies recalculate only affected geometry, retain stable IDs and do not mutate another cabinet',()=>{
  const p=product(),other=product(),before=JSON.stringify(other),initial=precisionParts(p);
  p.parameters.width=850.25;
  const wider=precisionParts(p);assert.deepEqual(wider.map(p=>p.id),initial.map(p=>p.id));
  assert.equal(wider.find(p=>p.position==='2.4').length,814.25);
  assert.equal(wider.find(p=>p.position==='2.6').width,845.75);
  assert.equal(wider.find(p=>p.position==='2.2').width,489);
  p.parameters.depth=499.5;
  const deeper=precisionParts(p);assert.equal(deeper.find(p=>p.position==='2.4').width,498.5);
  assert.equal(deeper.find(p=>p.position==='2.2').width,499.5);
  assert.equal(deeper.find(p=>p.position==='2.5').width,96);
  assert.equal(JSON.stringify(other),before);
  const b=bom(p);assert.equal(b.operations.filter(o=>o.type==='drilling').length,0);
  assert.ok(b.issues.some(i=>i.code==='RESIZED_MOUNTING'&&i.status==='NOT_SUPPORTED'));
  assert.ok(validatePrecision(reference,b).counts.FAIL>0);
});
test('real changes and fractional values are compared without integer rounding; tolerance is explicit',()=>{
  const p=product();p.overrides['part-3860-2sb-2.4']={length:714.09};
  assert.equal(precisionParts(p).find(p=>p.position==='2.4').length,714.09);
  const r=validatePrecision(reference,bom(p),{tolerance:0.1});
  assert.equal(r.findings.find(f=>f.category==='length'&&f.key.includes('2.4')).status,'PASS');
  const strict=validatePrecision(reference,bom(p),{tolerance:0.01});
  assert.equal(strict.findings.find(f=>f.category==='length'&&f.key.includes('2.4')).status,'FAIL');
  assert.equal(dimension(745.5),'745.5');assert.equal(close(0.4,0.8,0.1),false);
  assert.throws(()=>validatePrecision(reference,bom(p),{tolerance:NaN}));
  assert.equal(JSON.parse(JSON.stringify(precisionParts(product())))[5].width,745.5);
});
test('per-edge assignments retain decor, 0.4/0.8, sources and detect incorrect changes',()=>{
  const p=product(),part=precisionParts(p).find(p=>p.position==='2.2');
  assert.deepEqual(part.edgeBands.map(b=>b?.thickness??null),[0.4,0.8,0.8,0.4]);
  assert.equal(part.edgeBands[0].sizeEffect,'NOT_CONFIRMED');assert.equal(part.dimensions.edgeAllowance,null);
  p.parameters.construction.edgeOverrides={[part.id]:part.edgeBands.map(b=>({...b,article:'TEST',thickness:2}))};
  assert.equal(validPrecisionConstruction(p.parameters),true);
  const report=validatePrecision(reference,bom(p));assert.ok(report.findings.some(f=>f.category==='edge'&&f.status==='FAIL'));
  p.parameters.construction.edgeOverrides[part.id][0].thickness=NaN;assert.equal(validPrecisionConstruction(p.parameters),false);
});
test('parent BOM has sixteen rows, left/right are not merged, services are not drilling quantities',()=>{
  const p=product(),b=bom(p);
  assert.equal(b.hardware.length,15);assert.equal(b.services.length,1);assert.equal(b.services[0].quantity,8);
  assert.equal(b.hardware.filter(h=>h.article==='T51.7601').length,2);
  assert.equal(b.operations.filter(o=>o.type==='drilling').length,102);
  p.parameters.construction.bomOverrides={'2sb-bom-14':{article:'wrong',quantity:3,unit:'pcs'}};
  const report=validatePrecision(reference,bom(p));assert.ok(report.findings.some(f=>f.category==='hardware'&&f.status==='FAIL'));
});
test('missing diameter, countersink geometry and unsupported frames cannot receive production PASS',()=>{
  const b=bom(product());const holes=b.operations.filter(o=>o.type==='drilling');
  assert.equal(holes.filter(o=>o.diameter_mm==null).length,8);
  assert.equal(holes.filter(o=>o.note_source.includes('зенкер')).length,14);
  assert.equal(holes.filter(o=>o.worldPoint!==null).length,0);
  const report=validatePrecision(reference,b);assert.equal(report.counts.FAIL,0);assert.ok(report.counts.UNVERIFIED>0);assert.ok(report.counts.NOT_SUPPORTED>0);assert.equal(report.productionReady,false);
  holes[0].x_mm+=1;assert.ok(validatePrecision(reference,b).findings.some(f=>f.category==='sourceCoordinates'&&f.status==='FAIL'));
});
test('coordinate conversions handle rotation and inverse; external face mapping requires a verified basis',()=>{
  const p={x:120,y:40,z:-70,rotationY:90},point=[10.5,20,30.25];
  const world=modelPointToWorld(p,point),back=worldPointToModel(p,world);
  back.forEach((v,i)=>assert.ok(close(v,point[i],1e-8)));
  assert.ok(close(world[0],150.25,1e-8));assert.ok(close(world[2],-80.5,1e-8));
  assert.equal(bxf2PointToFurnix(point).status,'UNVERIFIED');assert.equal(kronasPointToFurnix(point).status,'UNVERIFIED');
  const frame={status:'VERIFIED',units:'mm',origin:[1,2,3],axes:[[0,0,-1],[0,1,0],[1,0,0]]};
  assert.deepEqual(bxf2PointToFurnix(point,frame).point,[31.25,22,-7.5]);
  assert.deepEqual(kronasPointToFurnix(point,frame).point,[31.25,22,-7.5]);
  assert.equal(bxf2PointToFurnix(point,{...frame,axes:[[1,0,0],[1,0,0],[0,0,1]]}).status,'FAIL');
});
test('JSON/CSV references validate IDs and numbers; scoped comparison avoids unrelated cabinets',()=>{
  const e=parsePrecisionReference('id,name,length,width,thickness,quantity\r\na,"quoted, name",10.5,20,18,1\r\n','csv');
  assert.equal(e.parts[0].name,'quoted, name');assert.equal(e.parts[0].length,10.5);
  assert.throws(()=>parsePrecisionReference('id,length,width,thickness,quantity\na,1,2,3,1\na,1,2,3,1','csv'));
  const p=product(),b=bom(p);b.panels.push({...b.panels[0],productId:'other',position:'unrelated'});
  assert.equal(validatePrecision(reference,b,{productId:p.id}).counts.FAIL,0);
  assert.ok(validatePrecision(reference,b).counts.FAIL>0);
});
test('dedicated part dispatch and fractional specification are integrated in actual editor functions',()=>{
  const p=product(),nodes=new Map();
  const context=vm.createContext({partLabel,precisionParts,validPrecisionConstruction,structuredClone,p,byId:id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);}});
  vm.runInContext(`let serial=0;const products=[p];let selected={productId:p.id};const materialCodePattern=/^[a-z0-9_-]{1,40}$/;const hardwareCategoryLabels={};`+functions,context);
  assert.equal(vm.runInContext('validCabinet(p.parameters)',context),true);
  assert.equal(vm.runInContext('generatedParts(p).length',context),7);
  vm.runInContext('updateProjectSpecification()',context);
  assert.ok(nodes.get('parts').innerHTML.includes('745.5'));assert.equal(nodes.get('count').textContent,7);
  p.parameters.drawers=1;assert.equal(vm.runInContext('validCabinet(p.parameters)',context),false);
});
test('unverified profile cannot silently export as legacy one-edge production data',()=>{
  const p=product();const source={id:'p',edgeThickness:0.4,materials:PROFILE_MATERIALS,hardware:[],products:[{id:p.id,name:p.name,parts:precisionParts(p).map(part=>({...part,materialCode:part.material}))}]};
  const result=exportUniversal(source,{name:'Test'});assert.equal(result.json,null);assert.ok(result.errors.some(e=>e.includes('UNVERIFIED')));
});

test('actual native save and reopen handlers retain construction rules, edge metadata and fractional dimensions',async()=>{
  const p=product(),part=precisionParts(p)[5];
  p.parameters.construction.rules.facadeWidthAllowance=4.25;
  p.parameters.construction.edgeOverrides={[part.id]:part.edgeBands.map(b=>({...b,article:'USER-EDGE'}))};
  p.parameters.construction.bomOverrides={'2sb-bom-14':{article:'T51.7601',quantity:2,unit:'pcs'}};
  const nodes=new Map(),alerts=[];let saved;
  const byId=id=>{if(!nodes.has(id))nodes.set(id,{value:'',replaceChildren(){},click(){}});return nodes.get(id);};
  byId('sheet').value='2800x2070';byId('kerf').value='4';byId('edgeThickness').value='0.4';
  const collision={doorOpenAngle:95,singleDoorHinge:'left',drawerExtension:400,angularStep:5,linearStep:25,clearance:10,toolAccessDepth:100,toolAccessWidth:80,showSweptEnvelope:true};
  const resources={id:'roundtrip',revision:0,history:[],materials:structuredClone(PROFILE_MATERIALS),remnants:[],cutSettings:{trim:10,minRemnant:300,machineLength:0,machineWidth:0},collisionSettings:collision,environmentZones:[],assemblyPlan:{operations:[]},estimates:[],liftCalculations:[],liftSpecificationItems:[]};
  const ctx=vm.createContext({...projectFormat,prepareCandidate,createIntegrityCheck,createNormalizer,p,resources,byId,structuredClone,precisionParts,validPrecisionConstruction,
    alert:message=>alerts.push(message),capture:(_name,text)=>{saved=text;}});
  vm.runInContext(`let serial=0;const products=[p];let selected={productId:p.id};let projectResources=resources;
    const materialCodePattern=/^[a-z0-9_-]{1,40}$/;const materialColorPattern=/^#[0-9a-f]{6}$/i;const estimateLimit=100;
    const defaultCollisionSettings=()=>resources.collisionSettings;const defaultAssemblyPlan=()=>({operations:[]});
    const defaultSupplierProfile=()=>undefined;const defaultMaterialCatalog=()=>[];
    let cutPlanResult=[],cutPlanSignature='',jointDraft=false,hardwareDraft=false;
    const liftControls={refreshStorage(){}};const undoHistory={reset(){},observe(){}};`+functions,ctx);
  vm.runInContext(`readResourceForm=()=>resources;readCollisionForm=()=>resources;updateRevisionOptions=()=>{};
    downloadFile=capture;renderResourceControls=()=>{};syncInputs=()=>{};renderTree=()=>{};buildEditor=()=>{};
    frameAssembly=()=>{};renderUndoControls=()=>{};renderModel=()=>{};`,ctx);
  function handler(start){const index=editor.indexOf(start);assert.ok(index>=0);return editor.slice(index,editor.indexOf('\n};',index)+4);}
  vm.runInContext(handler('byId("save").onclick ='),ctx);byId('save').onclick();
  assert.ok(saved,byId('resource-status').textContent);const data=JSON.parse(saved);
  assert.equal(data.version,5);assert.equal(data.products[0].parameters.construction.rules.facadeWidthAllowance,4.25);
  vm.runInContext('products.splice(0,products.length)',ctx);
  vm.runInContext(handler('byId("file").onchange ='),ctx);
  await byId('file').onchange({target:{files:[{text:async()=>saved}],value:'file'}});
  assert.deepEqual(alerts,[]);
  const opened=vm.runInContext('products[0]',ctx);assert.ok(opened);
  assert.equal(opened.parameters.construction.rules.facadeWidthAllowance,4.25);
  assert.equal(precisionParts(opened)[5].width,745.75);
  assert.equal(precisionParts(opened)[5].edgeBands[0].article,'USER-EDGE');
  assert.equal(opened.parameters.construction.bomOverrides['2sb-bom-14'].unit,'pcs');
  assert.equal(vm.runInContext('validVersionSnapshot(projectResources.history[0])',ctx),true);
});

test('actual full-spec CSV is built from the same precision BOM, preserves fractions and separates services',()=>{
  const p=product();const ctx=vm.createContext({p,precisionParts,validPrecisionConstruction,buildPrecisionBom,
    precisionPanel:{getMountingSource:()=>mounting}});
  vm.runInContext('const products=[p];const projectResources={materials:[]};'+functions,ctx);
  const rows=vm.runInContext('specificationRows()',ctx);
  assert.equal(rows.filter(r=>r[0]==='panel').length,7);
  assert.equal(rows.filter(r=>r[0]==='hardware').length,15);
  assert.equal(rows.filter(r=>r[0]==='service').length,1);
  assert.equal(rows.filter(r=>r[0]==='operation').length,106);
  assert.equal(rows.find(r=>r[0]==='panel'&&r[4]==='Фасад шухляди 1')[7],745.5);
});
test('wrong edge decor, duplicate part identity and modified cut geometry are failures',()=>{
  const b=bom(product());b.panels[0].edgeBands[2].decor='WRONG';
  assert.ok(validatePrecision(reference,b).findings.some(f=>f.category==='edgeMetadata'&&f.status==='FAIL'));
  b.panels[6].id=b.panels[5].id;assert.ok(validatePrecision(reference,b).findings.some(f=>f.category==='identity'&&f.status==='FAIL'));
  b.operations.find(o=>o.type!=='drilling').radius_mm=15;
  assert.ok(validatePrecision(reference,b).findings.some(f=>f.category==='sourceCut'&&f.status==='FAIL'));
});
