import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHardwareBomPanel} from '../hardware-bom-ui.mjs';
import {createEditor} from './support/editor-harness.mjs';
import {DEMO} from './support/stage2-cases.mjs';
import {PROFILE_BASE} from '../cad-precision-profile.mjs';
class Element extends EventTarget {
  constructor(tag){super();this.tagName=tag;this.children=[];this.value='';this.attributes={};}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=[...children];}
  setAttribute(k,v){this.attributes[k]=v;}
}
const all=e=>[e,...e.children.flatMap(all)];
const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const source = read('assembly-editor.js').replace(/\r\n/g, '\n');
const catalogue = JSON.parse(read('tech-data/blum-selector.json'));

function installHandler(editor, start, end = '\n};', bindings = '') {
  const index = source.indexOf(start);
  assert.ok(index >= 0);
  editor.run(`(() => { ${bindings}\n${source.slice(index, source.indexOf(end, index) + end.length)}\n})()`);
}

test('editor exports four assigned Blum hinges after updating a 1600 mm cabinet', async () => {
  const editor = createEditor();
  const {run, context} = editor;
  const downloads = [];
  const item = catalogue.items.find(item => item.article === '71B3550');
  Object.assign(context, {base:DEMO, catalogue, capture:(...args) => downloads.push(args)});
  run(`
    products.push(newCabinet(base));
    selectItem(products[0].id);
    downloadFile=capture;
    byId('construction-hardware-kind').value='hinges';
    byId('construction-hardware-catalog').value='BLUM';
    byId('hinge-maker').value='Blum';
    byId('hinge-model').value='71B3550';
    byId('hinge-mounting').value='overlay';
    byId('hinge-quantity').value='4';
    constructionCatalogs.set('BLUM', {items:catalogue.items.map(item => ({...item, manufacturer:catalogue.supplier}))});
    for (const id of [...constructionOptionsFields, 'update']) {
      byId(id).addEventListener=(_type, callback) => byId(id).fire=callback;
    }
    readForm=()=>({...base,height:1600});
  `);
  installHandler(editor, 'for (const id of constructionOptionsFields)', '\n});');
  run("byId('hinge-model').fire()");
  installHandler(editor, 'byId("update").addEventListener(', '\n');
  run("byId('update').fire()");
  assert.equal(run('products[0].parameters.height'), 1600);
  assert.equal(run('products[0].parameters.constructionOptions.hinges.article'), item.article);
  assert.equal(run('products[0].parameters.constructionOptions.hinges.quantity'), 4);

  const panel = createHardwareBomPanel({createElement:tag=>new Element(tag)}, {
    getSelected:() => run('products[0]'), getProducts:() => run('products'),
    download:context.capture, onError: message => { context.exportError = message; },
  });
  context.testHardwarePanel = panel;
  installHandler(editor, 'byId("hardware-csv").onclick =', '\n', 'const hardwareBomPanel=testHardwarePanel;');
  assert.equal(run('byId("hardware-csv").onclick()'), true);
  assert.equal(downloads.pop()[1], '\ufeffline_no;article;quantity\r\n1;71B3550;4');

  run('readResourceForm=()=>projectResources;readCollisionForm=()=>projectResources;updateRevisionOptions=()=>{};');
  installHandler(editor, 'byId("save").onclick =');
  run('byId("save").onclick()');
  assert.equal(downloads.at(-1)?.[0], 'furnix-project.json', run('byId("resource-status").textContent'));
  const saved = downloads.pop()[1];
  await editor.open(saved);
  assert.equal(run('byId("hardware-csv").onclick()'), true);
  assert.equal(downloads.pop()[1], '\ufeffline_no;article;quantity\r\n1;71B3550;4');

  installHandler(editor, 'byId("csv").onclick =');
  await run('byId("csv").onclick()');
  const [filename, csv] = downloads.pop();
  assert.equal(filename, 'furnix-project-parts.csv');
  assert.equal(csv.split('\r\n').length, 13);
  assert.ok(csv.includes('"1600"'));
  assert.ok(!csv.includes(item.article));

  context.drillButton = {};
  installHandler(editor, 'drillOperationsCsv.onclick =', '\n};', 'const drillOperationsCsv=drillButton;');
  await context.drillButton.onclick();
  assert.equal(downloads.length, 0);
  assert.match(run('byId("errors").textContent'), /Немає операцій свердління/);

  const configuration = catalogue.items.find(item => item.kind === 'hinges' && item.configurationId);
  context.configuration = configuration;
  run(`Object.assign(products[0].parameters.constructionOptions.hinges,
    {article:'', configurationId:configuration.configurationId, model:configuration.name})`);
  assert.equal(run('byId("hardware-csv").onclick()'), false);
  assert.match(context.exportError, /виберіть позицію з артикулом/);
  run('delete products[0].parameters.constructionOptions.hinges');
  assert.equal(run('byId("hardware-csv").onclick()'), false);
  assert.match(context.exportError, /Фурнітура не призначена виробам/);
  assert.equal(downloads.length, 0);
});

test('drill CSV still exports coordinates from the precision source', async () => {
  const editor = createEditor();
  const {run, context} = editor;
  let downloaded;
  Object.assign(context, {
    profile:structuredClone(PROFILE_BASE), drillButton:{},
    mounting:JSON.parse(read('tech-data/precision/3860-2sb-mounting-source.json')),
    capture:(...args) => { downloaded = args; },
  });
  run('products.push(newCabinet(profile));downloadFile=capture;');
  installHandler(editor, 'drillOperationsCsv.onclick =', '\n};',
    'const drillOperationsCsv=drillButton, precisionPanel={ensureSources:async()=>{},getMountingSource:()=>mounting};');
  await context.drillButton.onclick();
  assert.equal(downloaded[0], 'furnix-drill-operations.csv');
  assert.equal(downloaded[1].split('\r\n').filter(row => row.includes('"drilling"')).length, 102);
});
test('hardware UI persists selection, displays UNVERIFIED, blocks CSV, exports diagnostic JSON and never invents articles',()=>{
  let downloaded=null;
  const p={id:'UI-1',type:'cabinet',parameters:{width:750,height:638,depth:489,thickness:18,drawers:2},hardwareComponents:[{id:'manual'}]};
  const panel=createHardwareBomPanel({createElement:tag=>new Element(tag)},{getSelected:()=>p,getProducts:()=>[p],
    update:(product,parameters)=>{product.parameters=parameters;},download:(...args)=>{downloaded=args;}});
  const nodes=all(panel),inputs=nodes.filter(e=>e.tagName==='input'&&e.type==='text');
  inputs.at(-1).value='unconfirmed-configuration';
  nodes.find(e=>e.tagName==='button'&&e.textContent==='Вибрати систему для корпуса').dispatchEvent(new Event('click'));
  assert.equal(p.parameters.hardwareSystem.model,'760H4500S');assert.equal(p.hardwareBom.status,'UNVERIFIED');
  assert.equal(p.hardwareBom.components.length,0);assert.equal(p.hardwareComponents.length,1);
  assert.ok(nodes.find(e=>e.tagName==='pre').textContent.includes('UNVERIFIED'));
  assert.ok(nodes.find(e=>e.tagName==='button'&&e.textContent==='CSV Hardware BOM').disabled);
  assert.equal(panel.exportHardware(),false);assert.equal(downloaded,null);
  nodes.find(e=>e.tagName==='button'&&e.textContent==='Звіт Hardware BOM JSON').dispatchEvent(new Event('click'));
  assert.equal(JSON.parse(downloaded[1]).status,'UNVERIFIED');
  nodes.find(e=>e.tagName==='button'&&e.textContent==='Прибрати вибір системи').dispatchEvent(new Event('click'));
  assert.equal(p.parameters.hardwareSystem,undefined);assert.equal(p.hardwareBom.status,'UNVERIFIED');
});
