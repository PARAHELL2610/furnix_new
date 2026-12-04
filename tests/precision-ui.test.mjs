import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createPrecisionPanel } from '../precision-ui.mjs';
import { precisionParts } from '../cad-precision-profile.mjs';

class Element extends EventTarget {
  constructor(tag){super();this.tagName=tag;this.children=[];this.style={};this.value='';this.attributes={};}
  append(...children){this.children.push(...children);if(this.tagName==='select'&&!this.value&&children[0])this.value=children[0].value;}
  replaceChildren(...children){this.children=[];this.append(...children);}
  setAttribute(k,v){this.attributes[k]=v;}
  get options(){return this.children;}
}
const all=e=>[e,...e.children.flatMap(all)];
test('precision panel adds a real profile, compares fresh model, exposes exact dimensions and blocks production',async()=>{
  let p=null,downloaded;const materials=[];const originalFetch=globalThis.fetch;
  globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(new URL('../'+url.replace('./',''),import.meta.url),'utf8'))});
  try{
    const panel=createPrecisionPanel({createElement:tag=>new Element(tag)},{getSelected:()=>p,getParts:precisionParts,getMaterials:()=>materials,
      add:(parameters,sourceMaterials)=>{materials.push(...sourceMaterials);p={id:'UI-profile',name:'Test',type:'cabinet',parameters,overrides:{},customParts:[],connections:[],hardwareComponents:[]};},
      update:(product,parameters)=>{product.parameters=parameters;},download:(...args)=>{downloaded=args;}});
    all(panel).find(e=>e.tagName==='button'&&e.textContent.startsWith('Додати контрольний')).dispatchEvent(new Event('click'));
    assert.ok(p);assert.equal(precisionParts(p).length,7);
    await panel.comparePrecision();
    const report=all(panel).find(e=>e.tagName==='pre');assert.ok(report.textContent.includes('FAIL 0'),report.textContent);
    assert.ok(all(panel).some(e=>e.tagName==='td'&&e.textContent==='745.5'));
    assert.ok(all(panel).find(e=>e.tagName==='button'&&e.textContent==='Виробниче підтвердження заблоковане').disabled);
    const exportButton=all(panel).find(e=>e.tagName==='button'&&e.textContent==='Скачати звіт порівняння JSON');
    assert.equal(exportButton.disabled,false);
    p.parameters.width=850;panel.refreshPrecision();assert.equal(exportButton.disabled,true);
    await panel.comparePrecision();assert.ok(!report.textContent.includes('FAIL 0'));
    assert.equal(panel.getMountingSource().holes.length,102);
    assert.equal(downloaded,undefined);
  }finally{globalThis.fetch=originalFetch;}
});
