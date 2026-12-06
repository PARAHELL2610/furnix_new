import { partLabel } from './part-labels.mjs';
import { describeGroove, drawerBottomGrooves } from './drawer-grooves.mjs';
import {hardwareKinds} from './hardware-catalog.mjs';
import {referenceBomRows} from './reference-catalog.mjs';
import {countertopEdgeLengths, countertopNetDimensions} from './countertop.mjs';
import {readCountertopProfiles} from './countertop-profiles.mjs';

const sections = [
  ['panelParts', 'Панельні деталі'],
  ['profiles', 'Профілі'],
  ['systemHardware', 'Системна фурнітура'],
  ['fasteners', 'Метизи та корпусні кріплення'],
  ['operations', 'Виробничі операції'],
  ['materialsAndEdges', 'Матеріали та крайки'],
];
const text = value => value == null ? '' : String(value);
const esc = value => text(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function buildInterfaceBom({ products = [], getParts, drawerBom = null, resources = {}, referenceCards }) {
  const bom = { format: 'furnix.unified-bom', version: 1, status: 'UNVERIFIED', sections: Object.fromEntries(sections.map(([key]) => [key, []])), issues: [] };
  const productNames = new Map(products.map(p => [p.id, p.name]));
  if (resources.countertop) {
    const slab = resources.countertop;
    const {width, depth, area} = countertopNetDimensions(slab.vertices, slab.cutouts);
    const dimensions = [width, depth, slab.thickness].join(' × ') + ' мм';
    const item = {productId:'', nodeId:'countertop', manufacturer:'', article:slab.material?.article || '', status:'DRAFT'};
    bom.sections.panelParts.push({...item, section:'panelParts', name:'Стільниця · ' + dimensions,
      quantity:1, unit:'pcs', dimensions, source:'Контур стільниці'});
    if (slab.material) bom.sections.materialsAndEdges.push({...item, section:'materialsAndEdges',
      name:slab.material.name, quantity:area / 1e6, unit:'m²', source:'Стільниця · чиста площа'});
    const profiles = new Map(readCountertopProfiles().map(profile => [profile.id, profile.name]));
    for (const [id, length] of Object.entries(countertopEdgeLengths(slab.vertices, slab.edgeAssignments).byProfile)) {
      bom.sections.profiles.push({...item, section:'profiles', article:'', name:profiles.get(id) || id,
        quantity:length, unit:'mm', source:'Стільниця · зовнішні торці', status:'UNVERIFIED'});
    }
  }
  for (const product of products) {
    if (product.type !== 'cabinet') continue;
    const parts = getParts(product) || [];
    for (const row of referenceBomRows(product, parts, referenceCards)) bom.sections[row.section].push(row);
    const materialTotals = new Map();
    for (const part of parts) {
      bom.sections.panelParts.push({section:'panelParts',name:partLabel(part.name),manufacturer:'',article:'',quantity:1,unit:'pcs',productId:product.id,nodeId:part.id,dimensions:[part.length,part.width,part.thickness].join(' × '),source:part.ruleSource || 'FURNIX geometry',status:'UNVERIFIED'});
      const material = part.material || product.parameters.color || 'unknown';
      const key = material + '|' + part.thickness;
      materialTotals.set(key, (materialTotals.get(key) || 0) + part.length * part.width / 1e6);
      (part.edges || []).forEach((edge,index) => {
        if (!edge) return;
        bom.sections.materialsAndEdges.push({section:'materialsAndEdges',name:'Крайка · ' + partLabel(part.name) + ' · сторона ' + (index+1),manufacturer:'',article:'',quantity:index < 2 ? part.length : part.width,unit:'mm',productId:product.id,nodeId:part.id,source:'edge flags; article and technology unverified',status:'UNVERIFIED'});
      });
    }
    for (const [key,area] of materialTotals) {
      const bits=key.split('|');
      bom.sections.materialsAndEdges.push({section:'materialsAndEdges',name:'Матеріал ' + bits[0] + ' · ' + bits[1] + ' мм',manufacturer:'',article:'',quantity:area,unit:'m²',productId:product.id,nodeId:product.id,source:'net panel area; sheet nesting and trim excluded',status:'DRAFT'});
    }
    for (const item of product.hardwareComponents || []) {
      bom.sections.fasteners.push({section:'fasteners',name:(item.type || 'Кріплення') + ' ' + (item.model || ''),manufacturer:item.manufacturer || '',article:item.article || '',quantity:Number(item.quantity) || 1,unit:item.unit || 'pcs',productId:product.id,nodeId:item.installationPoint?.partAId || item.installationPoint?.partId || product.id,source:'manually entered component',status:'DRAFT'});
    }
    for (const groove of drawerBottomGrooves(parts)) {
      bom.sections.operations.push({section:'operations',name:partLabel(groove.partName) + ' · ' + describeGroove(groove),manufacturer:'',article:'',quantity:1,unit:'operation',productId:product.id,nodeId:groove.partId,source:'derived from drawer panels; machining approval required',status:'UNVERIFIED'});
    }
    for (const joint of product.connections || []) {
      bom.sections.operations.push({section:'operations',name:joint.name || 'З’єднувальний вузол',manufacturer:'',article:'',quantity:null,unit:'coordinates required',productId:product.id,nodeId:joint.id,source:'joint method: ' + (joint.method || 'confirmat') + '; verified drilling rule required',status:'UNVERIFIED'});
    }
    const choices=product.parameters?.constructionOptions || {};
    if (choices.backPanel?.fixing && product.parameters?.back) {
      bom.sections.operations.push({section:'operations',name:'Кріплення задньої стінки: ' + choices.backPanel.fixing,manufacturer:'',article:'',quantity:null,unit:'points',productId:product.id,nodeId:product.id,source:'pitch, offsets and fastener rule require validation',status:'UNVERIFIED'});
    }
    for (const [kind, [label]] of Object.entries(hardwareKinds)) {
      const choice = kind === 'hinges' ? choices.hinges : choices.hardware?.[kind];
      if (!choice || !(choice.manufacturer || choice.model || choice.article)) continue;
      bom.sections.systemHardware.push({section:'systemHardware',name:choice.model || label,manufacturer:choice.manufacturer || '',article:choice.article || '',quantity:choice.quantity ?? null,unit:'rule required',productId:product.id,nodeId:product.id,source:choice.supplier ? choice.supplier + ' · manual catalogue selection' : 'manual selection',status:'UNVERIFIED'});
    }
    if (product.parameters?.hardwareSystem) {
      const result=drawerBom?.results?.find(row=>row.productId===product.id);
      const components=result?.components || [];
      if (!components.length) bom.sections.systemHardware.push({section:'systemHardware',name:[product.parameters.hardwareSystem.manufacturer,product.parameters.hardwareSystem.system,product.parameters.hardwareSystem.model].filter(Boolean).join(' '),manufacturer:product.parameters.hardwareSystem.manufacturer || '',article:'',quantity:null,unit:'set',productId:product.id,nodeId:product.id,source:'no matching verified rule',status:'UNVERIFIED'});
      for(const item of components) bom.sections.systemHardware.push({section:'systemHardware',name:item.name || item.article,manufacturer:product.parameters.hardwareSystem.manufacturer || '',article:item.article || '',quantity:item.quantity,unit:item.unit || 'pcs',productId:product.id,nodeId:item.connectionId || product.id,source:result?.rule?.id || 'hardware rule',status:result?.status==='PASS'?'VERIFIED':'UNVERIFIED'});
    }
  }
  for (const operation of resources.assemblyPlan?.operations || []) {
    bom.sections.operations.push({section:'operations',name:operation.name || operation.kind,manufacturer:'',article:'',quantity:1,unit:'operation',productId:operation.productId || '',nodeId:operation.targetPartId || '',source:'assembly plan; process approval required',status:'DRAFT'});
  }
  for (const lift of resources.liftSpecificationItems || []) {
    bom.sections.systemHardware.push({section:'systemHardware',name:(lift.systemName || '') + ' ' + (lift.modelName || ''),manufacturer:lift.manufacturer || '',article:lift.article || '',quantity:lift.quantity,unit:lift.unit || 'pcs',productId:lift.productId || '',nodeId:lift.id || '',source:'saved lift calculation',status:'DRAFT'});
  }
  if (drawerBom?.issues?.length) bom.issues.push('Hardware BOM: ' + drawerBom.issues.map(i=>i.message).join('; '));
  if (bom.sections.operations.some(row=>row.status==='UNVERIFIED')) bom.issues.push('Для деяких з’єднань і монтажних операцій не завантажені перевірені координатні правила.');
  if (bom.sections.systemHardware.some(row=>row.status==='UNVERIFIED')) bom.issues.push('Для частини системної фурнітури не підтверджені артикули та кількість.');
  return bom;
}

export function interfaceBomCsv(bom, manufacturer = '') {
  const rows=[['Розділ','Найменування','Виробник','Артикул','Кількість','Од. вим.','Виріб','Вузол','Джерело правила','Статус']];
  for(const rowsInSection of Object.values(bom.sections)) for(const row of rowsInSection) {
    if(manufacturer && row.manufacturer!==manufacturer) continue;
    rows.push([row.section,row.name,row.manufacturer,row.article,row.quantity,row.unit,productName(row.productId),row.nodeId,row.source,row.status]);
  }
  return rows.map(row=>row.map(value=>'"'+text(value).replaceAll('"','""')+'"').join(';')).join('\r\n');
}
function productName(id){return id || ''}

export function createInterfaceBomPanel(document, api) {
  const root=document.createElement('details');root.id='interface-bom-panel';
  root.innerHTML='<summary>Єдина специфікація BOM · UNVERIFIED</summary><p id="interface-bom-status" role="status"></p><label>Постачальник<select id="interface-bom-supplier"><option value="">Усі постачальники</option></select></label><div class="interface-bom-actions"><button type="button" id="interface-bom-json">BOM JSON</button><button type="button" id="interface-bom-csv">BOM CSV (Excel)</button></div><div id="interface-bom-sections"></div>';
  const refresh=()=>{
    const bom=buildInterfaceBom({products:api.getProducts(),getParts:api.getParts,drawerBom:api.getDrawerBom(),resources:api.getResources(),referenceCards:api.getReferenceCards?.()});
    root.bom=bom;
    const status=root.querySelector('#interface-bom-status');
    status.textContent='Статус: '+bom.status+'. UNVERIFIED — потрібна перевірка правил. '+[...new Set(bom.issues)].join(' ');
    const supplier=root.querySelector('#interface-bom-supplier'),selected=supplier.value;
    const names=[...new Set(Object.values(bom.sections).flat().map(row=>row.manufacturer).filter(Boolean))].sort();
    supplier.innerHTML='<option value="">Усі постачальники</option>'+names.map(name=>'<option value="'+esc(name)+'">'+esc(name)+'</option>').join('');
    if(names.includes(selected))supplier.value=selected;
    root.querySelector('#interface-bom-sections').innerHTML=sections.map(([key,label])=>{
      const rows=bom.sections[key];
      return '<section><h4>'+label+' ('+rows.length+')</h4>'+(!rows.length?'<p class="note">Немає даних у проєкті.</p>':'<div class="interface-bom-scroll"><table><thead><tr><th>Найменування</th><th>Виробник</th><th>Артикул</th><th>Кількість</th><th>Од.</th><th>Виріб / вузол</th><th>Статус</th></tr></thead><tbody>'+rows.map(row=>'<tr><td>'+esc(row.name)+'</td><td>'+esc(row.manufacturer)+'</td><td>'+esc(row.article)+'</td><td>'+esc(row.quantity)+'</td><td>'+esc(row.unit)+'</td><td>'+esc(row.productId)+' / '+esc(row.nodeId)+'</td><td>'+esc(row.status)+'</td></tr>').join('')+'</tbody></table></div>')+'</section>';
    }).join('');
    return bom;
  };
  root.refreshInterfaceBom=refresh;
  root.querySelector('#interface-bom-json').addEventListener('click',()=>api.download('furnix-unified-bom.json',JSON.stringify(refresh(),null,2),'application/json'));
  root.querySelector('#interface-bom-csv').addEventListener('click',()=>api.download('furnix-unified-bom.csv','\ufeff'+interfaceBomCsv(refresh(),root.querySelector('#interface-bom-supplier').value),'text/csv;charset=utf-8'));
  refresh();
  return root;
}
