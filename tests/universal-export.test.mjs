import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {adaptTechTemplate} from '../tech-data/assembly-adapter.mjs';
import {exportUniversal, validateUniversal, materialKey} from '../universal-export.mjs';
import {createUniversalExportPanel} from '../universal-export-ui.mjs';

const source = fs.readFileSync(new URL('../assembly-editor.js',import.meta.url),'utf8');
const functions = [...source.matchAll(/^function \w+\([^]*?^\}/gm)].map(m=>m[0]).join('\n');
const template = JSON.parse(fs.readFileSync(new URL('../tech-data/base-module-pack.json',import.meta.url),'utf8')).templates.find(t=>t.id==='base');
function fixture(two = false, edited = false) {
  const ctx=vm.createContext({parameters:adaptTechTemplate(template).parameters});
  vm.runInContext(`let serial=0; const materialCodePattern=/^[a-z0-9_-]{1,40}$/;`+functions,ctx);
  vm.runInContext(`const a=newCabinet(parameters);const b=newCabinet(parameters);`,ctx);
  if (edited) vm.runInContext(`const part=generatedParts(a)[0];a.overrides[part.id]={...part,length:701};a.customParts.push({...part,id:'custom',name:'Extra',length:333});`,ctx);
  const cabinets=vm.runInContext(two?'[a,b]':'[a]',ctx);
  const result={id:'p',edgeThickness:0.4,materials:[
    {code:'oak',name:'Oak',article:'real-oak',grain:'none',sheetWidth:2800,sheetLength:2070},
    {code:'hdf',name:'ХДФ',article:'real-hdf',grain:'none',sheetWidth:2800,sheetLength:2070},
  ],hardware:[],products:cabinets.map(product=>({id:product.id,name:product.name,parts:
    vm.runInContext(`getProductParts(${product===cabinets[0]?'a':'b'})`,ctx).map(part=>({...part,materialCode:part.material==='ХДФ'?'hdf':'oak'}))}))};
  return JSON.parse(JSON.stringify(result));
}
const options={name:'Test',edge:{article:'actual-edge',name:'Edge',type:'ABS',laser:false,width:22,thickness:0.4},glue:{type:'PUR',color:'transparent'}};
test('actual base 600×720×560 exports nine parts and two cabinets export eighteen with unique links',()=>{
  for (const two of [false,true]) {
    const s=fixture(two), before=JSON.stringify(s), result=exportUniversal(s,options);
    assert.deepEqual(result.errors,[]);
    assert.equal(result.data.details.length,two?18:9);
    assert.equal(new Set(result.data.details.map(d=>d.id)).size,result.data.details.length);
    assert.ok(result.data.details.every(d=>result.data.products.some(p=>p.id===d.productId)));
    assert.equal(JSON.stringify(s),before);
    assert.deepEqual(JSON.parse(result.json),result.data);
    assert.ok(result.data.details.some(d=>d.material===0));
  }
});
test('custom sizes and extra parts are retained; thickness and material identity split groups',()=>{
  const actual=exportUniversal(fixture(false,true),options);
  assert.deepEqual(actual.errors,[]);assert.equal(actual.data.details.length,10);
  assert.equal(actual.data.details[0].l,701);assert.equal(actual.data.details.at(-1).l,333);
  const s=fixture();s.products[0].parts[0].length=701;
  s.products[0].parts.push({...s.products[0].parts[0],id:'extra',thickness:16});
  s.materials.push({...s.materials[0],code:'other',article:'other'});
  s.products[0].parts.push({...s.products[0].parts[0],id:'other',materialCode:'other'});
  const r=exportUniversal(s,options);assert.deepEqual(r.errors,[]);
  assert.equal(r.data.details.length,11);assert.equal(r.data.details[0].l,701);
  assert.equal(r.data.materials.length,4);
});
test('edge L1/L2/W1/W2 mapping follows CSV В/Н/Л/П; zero is a valid reference',()=>{
  const s=fixture();
  for(let i=0;i<4;i++) {
    s.products[0].parts[0].edges=[0,1,2,3].map(x=>x===i);
    const r=exportUniversal(s,options),e=r.data.details[0].edges;
    assert.equal(e[['top','bottom','left','right'][i]],0);
    assert.equal(Object.values(e).filter(x=>x===null).length,3);
  }
});
test('invalid dimensions, references, duplicate IDs and thickness contradictions are detected',()=>{
  const s=fixture(); s.products[0].parts[0].length=-1;s.materials[0].thickness=10;
  assert.ok(exportUniversal(s,options).errors.length);
  const d=exportUniversal(fixture(),options).data;
  d.details[0].material=999;d.details[1].productId='missing';d.details[2].edges.top=999;
  d.details[3].w=10;d.details[4].id=d.details[5].id;
  assert.ok(validateUniversal(d).length>=5);
});
test('missing articles, unsupported furniture and directional grain are blocked without invented data',()=>{
  const s=fixture();delete s.materials[0].article;s.materials[0].grain='directional';
  s.hardware.push({name:'Pair',measure:'unknown',count:2});
  const r=exportUniversal(s,options);assert.equal(r.json,null);
  assert.equal(r.data.materials[0].article,null);assert.equal(r.data.materials[0].texture_direction,null);
  assert.equal(r.data.furnitures[0].measure,'unknown');assert.equal(r.data.furnitures[0].service_type,null);
  s.materials[0].article='actual';s.hardware[0]={name:'Pair',article:'actual-pair',measure:'pr',count:2};
  const fixed=exportUniversal(s,{...options,materials:{[materialKey('oak',18)]:{texture_direction:'across'}}});
  assert.deepEqual(fixed.errors,[]);assert.equal(fixed.data.furnitures[0].measure,'pr');
});
test('no machining, pre-cutting, multiplicity or sliding system is fabricated',()=>{
  const r=exportUniversal(fixture(),options);
  assert.ok(!('sliding_system' in r.data));
  for(const d of r.data.details) {
    assert.ok(!('preCutting' in d));assert.ok(!('multiplicity' in d));
    for(const field of ['holes','rects','corners','bevels','contour','mills','cutouts']) assert.deepEqual(d[field],[]);
  }
});

test('panel blocks incomplete export, downloads valid JSON, and rechecks changed project',()=>{
  class Element extends EventTarget {
    constructor(tag){super();this.tagName=tag;this.children=[];this.value='';this.style={};}
    append(...items){this.children.push(...items);}
    replaceChildren(...items){this.children=items;}
    setAttribute(){}
  }
  const document={createElement:tag=>new Element(tag)};
  const s=fixture();s.products[0].parts.forEach(d=>d.edges=[false,false,false,false]);
  let downloaded;
  const panel=createUniversalExportPanel(document,()=>s,(...args)=>{downloaded=args;});
  panel.refreshUniversal();
  const save=panel.children.at(-1),check=panel.children[4];
  assert.equal(save.disabled,false);
  save.dispatchEvent(new Event('click'));
  assert.equal(downloaded[0],'furnix-universal-v1.json');
  assert.equal(JSON.parse(downloaded[1]).details.length,9);
  downloaded=null;s.products[0].parts[0].length=-1;
  save.dispatchEvent(new Event('click'));
  assert.equal(downloaded,null);assert.equal(save.disabled,true);
  s.products[0].parts[0].length=720;delete s.materials[0].article;
  check.dispatchEvent(new Event('click'));assert.equal(save.disabled,true);
  const inputs=panel.children[3].children.flatMap(e=>e.children||[]).filter(e=>e.tagName==='label').flatMap(e=>e.children);
  inputs.find(e=>e.tagName==='input').value='actual';
  check.dispatchEvent(new Event('click'));assert.equal(save.disabled,false);
});
