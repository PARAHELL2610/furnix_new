import * as projectFormat from '../project-format.mjs';
import { prepareCandidate } from '../project-transaction.mjs';
import { createIntegrityCheck, createNormalizer } from '../project-integrity.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {calculateHardwareBom, syncHardwareBom, projectHardwareBom, hardwareBomCsv,
  parseHardwareRules, validateHardwareRules, validHardwareSelection, compareHardwareBom} from '../hardware-bom-engine.mjs';
import {PROFILE_BASE,precisionParts,validPrecisionConstruction} from '../cad-precision-profile.mjs';

const editor=fs.readFileSync(new URL('../assembly-editor.js',import.meta.url),'utf8');
const functions=[...editor.matchAll(/^function \w+\([^]*?^\}/gm)].map(m=>m[0]).join('\n');
const expected=JSON.parse(fs.readFileSync(new URL('./fixtures/bom_2x_expected.json',import.meta.url),'utf8'));
const selection={manufacturer:'TEST ONLY',system:'synthetic',model:'unit-test-runner',nominalLength:450,variant:'synthetic-A'};
// Deliberately fictitious articles. These test arithmetic, never a Blum bill of materials.
function rules(){return {format:'furnix.hardware-rules',version:1,rules:[{
  id:'synthetic-unit-rule',version:'test-1',selector:structuredClone(selection),complete:true,
  scope:{width:[600,800],height:[600,800],depth:[489,550],thickness:[18,18],drawers:[1,4]},
  source:{kind:'ProDS',document:'SYNTHETIC UNIT TEST, NOT MANUFACTURER DATA',version:'test',locator:'unit-test',sha256:'0'.repeat(64)},
  review:{status:'VERIFIED',by:'unit-test-only',at:'2026-11-27',evidence:'Synthetic test only'},
  components:[
    {id:'runner',article:'TEST-RUNNER-PAIR',name:'Synthetic pair',kind:'purchase',unit:'pr',hand:'pair',basis:'per-drawer',quantity:1},
    {id:'lock-L',article:'TEST-LOCK',name:'Synthetic left',kind:'purchase',unit:'pcs',hand:'left',basis:'per-drawer',quantity:1},
    {id:'lock-R',article:'TEST-LOCK',name:'Synthetic right',kind:'purchase',unit:'pcs',hand:'right',basis:'per-drawer',quantity:1},
    {id:'case',article:'TEST-CASE',name:'Synthetic cabinet item',kind:'purchase',unit:'set',hand:'none',basis:'per-cabinet',quantity:1},
  ],
}]};}
function cabinet(){return {id:'case-1',name:'Test',type:'cabinet',x:0,y:0,z:0,rotationY:0,connections:[],parameters:{...structuredClone(PROFILE_BASE),x:0,z:0,hardwareSystem:structuredClone(selection)},hardwareComponents:[{id:'manual-1'}],overrides:{},customParts:[]};}

test('independent engine calculates pairs and handed components without doubling a pair',()=>{
  const p=cabinet();const bom=calculateHardwareBom(p,rules());
  assert.equal(bom.status,'PASS');assert.deepEqual(bom.components.map(c=>c.quantity),[2,2,2,1]);
  assert.deepEqual(bom.components.map(c=>c.hand),['pair','left','right','none']);
  const project=projectHardwareBom([p],rules());
  assert.equal(project.lines.length,4);assert.equal(project.lines[1].article,project.lines[2].article);
  assert.equal(hardwareBomCsv(project),'line_no;article;quantity\r\n1;TEST-RUNNER-PAIR;2\r\n2;TEST-LOCK;2\r\n3;TEST-LOCK;2\r\n4;TEST-CASE;1');
});

test('repeated recalculation replaces derived model, preserves manual hardware, and updates dependent quantities only',()=>{
  const p=cabinet(),r=rules();syncHardwareBom(p,r);const ids=p.hardwareBom.components.map(c=>c.id),snapshot=JSON.stringify(p.hardwareBom);
  for(let i=0;i<10;i++)syncHardwareBom(p,r);
  assert.equal(JSON.stringify(p.hardwareBom),snapshot);assert.deepEqual(p.hardwareComponents,[{id:'manual-1'}]);
  p.parameters.drawers=1;syncHardwareBom(p,r);
  assert.deepEqual(p.hardwareBom.components.map(c=>c.quantity),[1,1,1,1]);assert.deepEqual(p.hardwareBom.components.map(c=>c.id),ids);
  p.parameters.drawers=0;syncHardwareBom(p,r);assert.equal(p.hardwareBom.components.length,0);
  p.parameters.drawers=2;p.parameters.depth=300;syncHardwareBom(p,r);
  assert.equal(p.hardwareBom.status,'UNVERIFIED');assert.equal(p.hardwareBom.components.length,0);
});

test('missing, draft, incompatible and ambiguous rules fail closed and cannot export stale articles',()=>{
  const p=cabinet();assert.equal(calculateHardwareBom(p).status,'UNVERIFIED');
  const r=rules();r.rules[0].review.status='UNVERIFIED';assert.equal(calculateHardwareBom(p,r).status,'UNVERIFIED');
  r.rules[0].review.status='VERIFIED';r.rules.push({...structuredClone(r.rules[0]),id:'ambiguous'});
  assert.equal(calculateHardwareBom(p,r).status,'UNVERIFIED');
  assert.throws(()=>hardwareBomCsv(projectHardwareBom([p])),/UNVERIFIED/);
  p.parameters.hardwareSystem.variant='different';assert.equal(calculateHardwareBom(p,rules()).status,'UNVERIFIED');
  p.parameters.hardwareSystem=selection;p.overrides={panel:{length:500}};assert.equal(calculateHardwareBom(p,rules()).status,'UNVERIFIED');
  const bad=rules();bad.rules[0].components[0].kind='service';assert.ok(validateHardwareRules(bad).length);
  bad.rules[0].components[0].kind='purchase';bad.rules[0].source.sha256='';assert.throws(()=>parseHardwareRules(bad),/SHA-256/);
  assert.throws(()=>parseHardwareRules(expected),/furnix.hardware-rules/);
});

test('actual newCabinet selects hardware engine without filling legacy hardwareComponents',()=>{
  const ctx=vm.createContext({syncHardwareBom,parameters:{...structuredClone(PROFILE_BASE),hardwareSystem:selection,hardwareRuleSet:rules()}});
  vm.runInContext('let serial=0;'+functions,ctx);const p=vm.runInContext('newCabinet(parameters)',ctx);
  assert.equal(p.hardwareBom.status,'PASS');assert.equal(p.hardwareComponents.length,0);assert.equal(p.hardwareBom.components.length,4);
  const clone={...structuredClone(p),id:'copy-1'};syncHardwareBom(clone);
  assert.ok(clone.hardwareBom.components.every(c=>c.id.startsWith('copy-1:')));
  const whole=projectHardwareBom([p,clone]);assert.deepEqual(whole.lines.map(r=>r.quantity),[4,4,4,2]);
});

test('real bom_2x_expected.json is a comparison input only: missing Blum rules remain UNVERIFIED with sixteen missing rows',()=>{
  const ctx=vm.createContext({syncHardwareBom,parameters:{...structuredClone(PROFILE_BASE),hardwareSystem:{manufacturer:'Blum',system:'MOVENTO',model:'760H4500S',nominalLength:450,variant:'not-yet-confirmed'}}});
  vm.runInContext('let serial=0;'+functions,ctx);const p=vm.runInContext('newCabinet(parameters)',ctx);
  const actual=projectHardwareBom([p]);const comparison=compareHardwareBom(actual,expected);
  assert.equal(actual.status,'UNVERIFIED');assert.equal(actual.lines.length,0);assert.equal(comparison.status,'FAIL');
  assert.equal(comparison.findings.filter(f=>f.line_no).length,16);
  assert.equal(expected.items.filter(r=>r.kind==='service').length,1);
  assert.deepEqual(expected.items.filter(r=>r.article==='T51.7601').map(r=>r.variant),['left','right']);
  assert.ok(!fs.readFileSync(new URL('../hardware-bom-engine.mjs',import.meta.url),'utf8').includes('bom_2x_expected.json'));
  const altered=structuredClone(expected);altered.items[0].quantity=999;
  compareHardwareBom(actual,altered);assert.equal(calculateHardwareBom(p).components.length,0);
});

test('comparison detects altered output, duplicate numbering and absent rows rather than normalizing away handed lines',()=>{
  const actual=projectHardwareBom([cabinet()],rules());
  const independent=[{line_no:1,article:'TEST-RUNNER-PAIR',quantity:2},{line_no:2,article:'TEST-LOCK',quantity:2},
    {line_no:3,article:'TEST-LOCK',quantity:2},{line_no:4,article:'TEST-CASE',quantity:1}];
  assert.equal(compareHardwareBom(actual,independent).status,'PASS');
  actual.lines[2].quantity=4;assert.equal(compareHardwareBom(actual,independent).status,'FAIL');
  independent[3].line_no=3;assert.throws(()=>compareHardwareBom(actual,independent),/sequential/);
});

test('actual hardware-csv dispatch uses BOM engine and separate legacy export remains available',()=>{
  let called=0;const button={};const ctx=vm.createContext({byId:()=>button,hardwareBomPanel:{exportHardware:()=>++called}});
  const line=editor.split('\n').find(l=>l.startsWith('byId("hardware-csv").onclick ='));
  vm.runInContext(line,ctx);button.onclick();assert.equal(called,1);
  assert.ok(editor.includes('manualHardwareCsv.onclick = () => {'));
  assert.ok(editor.includes('downloadFile("furnix-hardware-components.csv"'));
});

test('actual Update model handler preserves hardware settings while recalculating cabinet parameters',()=>{
  const p=cabinet();p.parameters.hardwareRuleSet=rules();const nodes=new Map();let update;
  const constructionOptions = {
    hinges: {manufacturer:'Blum', supplier:'BLUM', configurationId:'AP-test', mounting:'overlay', quantity:4},
    hardware: {lifts: {article:'test-lift', quantity:1}},
    backPanel: {fixing:'screws', pitch:150},
  };
  p.parameters.constructionOptions = constructionOptions;
  const byId=id=>{if(!nodes.has(id))nodes.set(id,{addEventListener:(_event,callback)=>{update=callback;},textContent:''});return nodes.get(id);};
  const next={...structuredClone(PROFILE_BASE),width:760,name:'Changed',x:0,z:0};
  const ctx=vm.createContext({...projectFormat,prepareCandidate,createIntegrityCheck,createNormalizer,p,next,byId,structuredClone,syncHardwareBom,validHardwareSelection,validateHardwareRules,validPrecisionConstruction,precisionParts});
  vm.runInContext('const materialCodePattern=/^[a-z0-9_-]{1,40}$/;const products=[p];const projectResources={assemblyPlan:{operations:[]},diagnostics:[]};'+functions,ctx);
  vm.runInContext('selectedProduct=()=>p;readForm=()=>next;syncInputs=()=>{};renderTree=()=>{};buildEditor=()=>{};renderModel=()=>syncHardwareBom(p);',ctx);
  vm.runInContext(editor.split(/\r?\n/).find(line=>line.startsWith('byId("update").addEventListener(')),ctx);update();
  assert.equal(p.parameters.width,760);assert.equal(p.parameters.hardwareSystem.model,selection.model);
  assert.equal(p.hardwareBom.status,'PASS');assert.equal(p.hardwareBom.input.width,760);
  assert.equal(p.parameters.hardwareRuleSet.rules[0].id,'synthetic-unit-rule');
  assert.deepEqual(structuredClone(p.parameters.constructionOptions),constructionOptions);
});

test('native project save/reopen retains system and rules, discards forged derived BOM and rebuilds with new product IDs',async()=>{
  const p=cabinet();p.hardwareComponents=[];p.parameters.hardwareRuleSet=rules();syncHardwareBom(p);
  const nodes=new Map(),alerts=[];let saved;
  const byId=id=>{if(!nodes.has(id))nodes.set(id,{value:'',replaceChildren(){},click(){}});return nodes.get(id);};
  byId('sheet').value='2800x2070';byId('kerf').value='4';byId('edgeThickness').value='0.4';
  const collision={doorOpenAngle:95,singleDoorHinge:'left',drawerExtension:400,angularStep:5,linearStep:25,clearance:10,toolAccessDepth:100,toolAccessWidth:80,showSweptEnvelope:true};
  const resources={id:'hardware-roundtrip',revision:0,history:[],materials:[],remnants:[],cutSettings:{trim:10,minRemnant:300,machineLength:0,machineWidth:0},collisionSettings:collision,environmentZones:[],assemblyPlan:{operations:[]},estimates:[],liftCalculations:[],liftSpecificationItems:[]};
  // Use actual material fixtures only for native resource validation, never for hardware calculation.
  const {PROFILE_MATERIALS}=await import('../cad-precision-profile.mjs');resources.materials=structuredClone(PROFILE_MATERIALS);
  const ctx=vm.createContext({...projectFormat,prepareCandidate,createIntegrityCheck,createNormalizer,p,resources,byId,structuredClone,precisionParts,validPrecisionConstruction,syncHardwareBom,validHardwareSelection,validateHardwareRules,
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
  function handler(start){const i=editor.indexOf(start);assert.ok(i>=0);return editor.slice(i,editor.indexOf('\n};',i)+4);}
  vm.runInContext(handler('byId("save").onclick ='),ctx);byId('save').onclick();assert.ok(saved);
  const data=JSON.parse(saved);assert.equal(data.products[0].hardwareBom.components[0].quantity,2);
  data.products[0].hardwareBom.components[0].quantity=999;saved=JSON.stringify(data);
  vm.runInContext('products.splice(0,products.length)',ctx);vm.runInContext(handler('byId("file").onchange ='),ctx);
  await byId('file').onchange({target:{files:[{text:async()=>saved}],value:'file'}});
  assert.deepEqual(alerts,[]);const opened=vm.runInContext('products[0]',ctx);
  assert.equal(opened.parameters.hardwareSystem.model,'unit-test-runner');
  assert.equal(opened.hardwareBom.components[0].quantity,2);assert.ok(opened.hardwareBom.components[0].id.startsWith(opened.id+':'));
  assert.equal(opened.hardwareComponents.length,0);assert.equal(vm.runInContext('validVersionSnapshot(projectResources.history[0])',ctx),true);
});
