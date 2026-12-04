import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createEditor } from './support/editor-harness.mjs';
import { DEMO } from './support/stage2-cases.mjs';
import { planAventos, calculateAventosInstallation } from '../aventos-installation.mjs';
import { preparePackage } from '../manufacturing/package.mjs';

const source = fs.readFileSync(new URL('../assembly-editor.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const read = (editor, expression) => JSON.parse(editor.run(`JSON.stringify(${expression})`));
const input = { ...DEMO, width:600, height:560, depth:320, shelves:0, divider:false, doors:1 };
const hk = { series:'hkTop', mode:'derive', mounting:'overlay', left:3,right:3,top:3,bottom:3,middle:3,
  faceThickness:18, upperMass:4,lowerMass:0,handleMass:0.2 };
const hf = { ...hk, series:'hfTop', upperHeight:285,upperMass:3,lowerMass:2,hingeInset:80 };

function project() {
  const editor = createEditor();
  const downloads = [];
  Object.assign(editor.context, { input, hk, hf, drillButton:{}, capture:(name,data)=>downloads.push({name,data}) });
  editor.run(`products.push(newCabinet(input));selectItem(products[0].id);downloadFile=capture;
    readResourceForm=()=>projectResources;readCollisionForm=()=>projectResources;updateRevisionOptions=()=>{};`);
  for (const [prefix,start] of [
    ['const drillOperationsCsv=drillButton;', 'drillOperationsCsv.onclick ='], ['', 'byId("save").onclick ='],
  ]) {
    const index = source.indexOf(start);
    editor.run(`(() => { ${prefix}\n${source.slice(index, source.indexOf('\n};',index)+4)}\n})()`);
  }
  return {editor,downloads};
}

test('HK top and HF top use different documented geometry, factors and gap checks', () => {
  const single = planAventos(input,hk);
  assert.deepEqual(single.errors,[]);
  assert.deepEqual(single.fronts.map(f=>[f.width,f.height]),[[594,554]]);
  assert.equal(Math.round(single.factor),2464);
  assert.equal(single.match[2],'22K2710');
  const fold = planAventos(input,hf);
  assert.deepEqual(fold.errors,[]);
  assert.deepEqual(fold.fronts.map(f=>[f.width,f.height]),[[594,285],[594,266]]);
  assert.equal(fold.factorHeight,579);
  assert.equal(fold.factor,3010.8);
  assert.equal(fold.match[2],'22F2510');
  assert.ok(fold.kit.some(x=>x.article==='22F3200'));
  const invalid = planAventos(input,{...hf,mode:'check',existingWidth:600,existingHeight:285,existingLowerHeight:265,upperMass:12});
  assert.match(invalid.errors.join(' '),/600 мм, потрібно 594.*265 мм, потрібно 266/);
  assert.match(invalid.errors.join(' '),/додаткові петлі/);
  assert.ok(planAventos(input,{...hk,series:'hki'}).errors.length);
});

test('applied series regenerates front parts and drilling, persists, and reaches diagnostics', async () => {
  const {editor,downloads}=project();
  const {run}=editor;
  run('applyAventos(products[0],hk)');
  const first = read(editor,'getAventosInstallation(products[0])');
  assert.equal(first.operations.length,8);
  assert.equal(first.unverified.length,8);
  assert.deepEqual(first.operations.slice(0,4).map(op=>[op.x,op.y,op.diameter,op.depth]),[[37,36,5,11.5],[69,36,5,11.5],[133,36,5,11.5],[165,36,5,11.5]]);
  assert.deepEqual(first.operations[0].axis,[0,0,-1]);
  assert.deepEqual(first.operations[4].axis,[0,0,1]);
  assert.equal(run('generatedParts(products[0]).find(part=>part.aventosRole).length'),554);
  assert.match(run('updateProjectSpecification(); byId("parts").innerHTML'), /22K2710/);
  const collision = calculateAventosInstallation(read(editor,'products[0]'),read(editor,'generatedParts(products[0])'), part => {
    const p=input;
    return [part.x-p.width/2,part.y,part.z-p.depth/2];
  }, [first.operations[0]]);
  assert.equal(collision.operations[0].status,'CONFLICT');
  run('applyAventos(products[0],hf)');
  const second=read(editor,'getAventosInstallation(products[0])');
  assert.equal(second.operations.length,12);
  assert.ok(second.operations.every(op=>op.article!=='22K2710'));
  assert.deepEqual(second.operations.filter(op=>op.diameter===35).map(op=>[op.article,op.x,op.y,op.depth]),[
    ['70T5550.TL',80,21.5,12.6],['70T5550.TL',514,21.5,12.6],['78Z5500T',80,23.5,12.6],['78Z5500T',514,23.5,12.6],
  ]);
  run('renderModel();renderModel();byId("save").onclick()');
  await editor.open(downloads[0].data);
  assert.equal(run('getAventosInstallation(products[0]).operations.length'),12);
  await editor.context.drillButton.onclick();
  assert.equal(downloads[1].name,'furnix-drill-operations.csv');
  assert.match(downloads[1].data,/"101";"116";"5";"11.5";"Механізм AVENTOS 22F2510/);
  const manufacturing=read(editor,'manufacturingSource()');
  const frontIds=read(editor,'generatedParts(products[0]).filter(part=>part.aventosRole).map(part=>part.id)');
  assert.deepEqual(manufacturing.products[0].parts.filter(part=>frontIds.includes(part.id)).map(part=>[part.length,part.width]),[[285,594],[266,594]]);
  const bundle=preparePackage({source:manufacturing,profileId:'kronas',packageId:'drilling'});
  assert.equal(bundle.ready,false);
  assert.equal(bundle.operations.filter(op=>op.aventos).length,12);
  assert.ok(bundle.findings.some(item=>item.reason.includes('не передає присадку AVENTOS')));
  assert.equal(bundle.diagnostic.name,'furnix-kronas-v1-DIAGNOSTIC-NOT-FOR-PRODUCTION.json');
});
