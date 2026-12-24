import { partLabel } from './part-labels.mjs';
import { parseHardwareRules, parseHingeRules, projectHardwareBom, hardwareBomCsv, validHardwareSelection } from './hardware-bom-engine.mjs';

export function createHardwareBomPanel(document, api) {
  const root=document.createElement('section');root.id='hardware-bom-panel';
  const el=(tag,value,parent=root)=>{const e=document.createElement(tag);e.textContent=value;parent.append(e);return e;};
  el('h3','Комплектація · Hardware BOM');
  el('p','Довідкові посилання не додають кількості. У «Фурнітура» виберіть артикул, тип накладання й кількість петель. Для шухляд задайте систему й підтверджені правила.');
  el('p','Петлі включаються за вибраним артикулом і кількістю з розділу «Фурнітура».');
  el('p','Умовні панелі шухляд не визначають фурнітуру. Потрібні конкретна конфігурація і незалежно перевірені правила ProDS/BXF2. Ручні hardwareComponents зберігаються окремо.');
  el('p','Петлі використовують окремий контракт category=hinge: точні габарити, дзеркальна геометрія дверей, pcs/pr/set і hand left/right/pair/none. Поточна робоча настройка кріплення — 3 мм; це не незалежне підтвердження Blum. Параметри присадки з PDF не імпортуються в цей BOM.');
  const fields={};
  for(const [key,label,value] of [['manufacturer','Виробник','Blum'],['system','Система','MOVENTO'],['model','Модель','760H4500S'],['nominalLength','Номінальна довжина, мм','450'],['variant','Варіант / код завершеної конфігурації','']]) {
    const l=el('label',label);const input=document.createElement('input');input.type=key==='nominalLength'?'number':'text';input.value=value;input.maxLength=240;l.append(input);fields[key]=input;
  }
  const apply=el('button','Вибрати систему для корпуса');apply.type='button';
  const clear=el('button','Прибрати вибір системи');clear.type='button';
  el('p','Імпорт нижче приймає нормалізований пакет furnix.hardware-rules v1, а не довільний BXF/XML/ZIP. VERIFIED має спиратися на незалежну перевірку оригіналу; сам прапорець у файлі не доводить сумісність.');
  const file=document.createElement('input');file.type='file';file.accept='.json';file.setAttribute('aria-label','Перевірені правила Hardware BOM');root.append(file);
  const consentLabel=el('label','Я перевірив джерело, його SHA-256, конфігурацію, склад і одиниці комплектів');
  const consent=document.createElement('input');consent.type='checkbox';consentLabel.append(consent);
  const importButton=el('button','Зберегти пакет правил у корпусі');importButton.type='button';
  const hingeDraftButton=el('button','Підключити чернетку Blum Novyj-korpus · UNVERIFIED');hingeDraftButton.type='button';
  const status=el('pre','UNVERIFIED');status.setAttribute('aria-live','polite');
  const viewLabel=el('label','Подання комплектації');
  const view=document.createElement('select');view.id='hardware-bom-view';viewLabel.append(view);
  for(const [value,label] of [['purchase','Для закупівлі'],['installation','За місцем встановлення']]) {
    el('option',label,view).value=value;
  }
  view.value='purchase';
  const list=el('div','');list.id='hardware-bom-lines';
  const exportButton=el('button','CSV Hardware BOM');exportButton.type='button';exportButton.disabled=true;
  const debug=el('button','Звіт Hardware BOM JSON');debug.type='button';
  function selected(){const p=api.getSelected();if(!p || p.type!=='cabinet')throw new Error('Виберіть корпус');return p;}
  function fail(e){status.textContent=e.message;exportButton.disabled=true;}
  function result(){return projectHardwareBom(api.getProducts(), undefined, api.getHingeInstallation, api.getShelfInstallation);}
  let visibleRows = new Map();
  const expandedRows = new Set();
  function showLocation(location, parent) {
    const {productId, doorId, sideId, side, label} = location;
    const node=el('div','',parent);
    if (!doorId) {
      el('p',label || 'Місце встановлення не задано',node);
      return;
    }
    const right=side==='right';
    const door=partLabel(api.getPartName?.(productId,doorId) || (right?'Фасад 2':'Фасад 1'));
    const panel=partLabel(api.getPartName?.(productId,sideId) || (right?'Боковина правая':'Боковина левая'));
    el('p',`${door} → ${panel}`,node);
    for (const [partId,caption] of [[doorId,'Показати в 3D'],[sideId,'Показати боковину в 3D']]) {
      const button=el('button',caption,node);button.type='button';
      button.addEventListener('click',()=>api.showPart?.(productId,partId));
    }
  }
  function renderRows(bom) {
    for(const [key,row] of visibleRows) {
      if(row.open) expandedRows.add(key);
      else expandedRows.delete(key);
    }
    visibleRows=new Map();
    list.replaceChildren();
    if (view.value==='installation') {
      const cabinets=new Map();
      for (const installation of bom.installations) {
        const {productId, productName, components}=installation;
        if(!cabinets.has(productId)) {
          const cabinet=el('section','',list);el('h4',productName,cabinet);cabinets.set(productId,cabinet);
        }
        const node=el('div','',cabinets.get(productId));
        showLocation(installation,node);
        const entries=el('ul','',node);
        for(const item of components) el('li',`${item.article} × ${item.quantity} ${item.unit}`,entries);
      }
      return;
    }
    for(const row of bom.lines) {
      const key=JSON.stringify([row.manufacturer,row.article,row.variant,row.hand,row.unit]);
      const entry=el('details','',list);entry.open=expandedRows.has(key);visibleRows.set(key,entry);
      const position=[row.manufacturer,row.article,row.variant,row.hand==='none'?'':row.hand].filter(Boolean).join(' · ');
      el('summary',`${position} × ${row.quantity} ${row.unit}`,entry);
      for(const location of row.sources) {
        const node=el('div','',entry);
        el('strong',`${location.productName} · ${location.quantity} ${row.unit}`,node);
        showLocation(location,node);
      }
    }
  }
  view.addEventListener('change',()=>root.refreshHardware());
  root.refreshHardware=()=>{
    const p=api.getSelected(),s=p?.parameters?.hardwareSystem;
    if(s) for(const key of Object.keys(fields)) fields[key].value=String(s[key]);
    const bom=result();
    const precision = api.isPrecision?.(p);
    const reason = precision ? '' : bom.issues.map(issue => issue.message).join(' ');
    exportButton.disabled=!precision && !bom.exportReady;
    exportButton.textContent = precision ? 'CSV Hardware BOM · діагностика вузла' : 'CSV Hardware BOM';
    api.setExportState?.(exportButton.disabled, reason, exportButton.textContent);
    status.textContent=precision ? 'Контрольна комплектація вибраного вузла · UNVERIFIED. Невідомі одиниці та сторони залишаються порожніми.' :
      `${bom.status} · ${bom.lines.length} рядків замовлення\n`+
      bom.results.map(r=>`${r.productId}: ${r.status} · ${r.components.length} компонентів · ${r.rule?.id??'немає перевіреного правила'}`).join('\n')+'\n'+
      bom.issues.map(i=>`${i.productId??''}: ${i.message}`).join('\n');
    if (precision) list.replaceChildren();
    else renderRows(bom);
    return bom;
  };
  apply.addEventListener('click',()=>{try{
    const p=selected(),selection=Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,key==='nominalLength'?Number(input.value):input.value.trim()]));
    if(!validHardwareSelection(selection))throw new Error('Заповніть модель, довжину й точний варіант конфігурації');
    api.update(p,{...p.parameters,hardwareSystem:selection});root.refreshHardware();
  }catch(e){fail(e);}});
  clear.addEventListener('click',()=>{try{const p=selected(),next={...p.parameters};delete next.hardwareSystem;delete next.hardwareRuleSet;delete next.hingeRuleSet;api.update(p,next);root.refreshHardware();}catch(e){fail(e);}});
  importButton.addEventListener('click',async()=>{try{
    const p=selected();if(!consent.checked)throw new Error('Потрібна явна перевірка оригіналу правил; без неї UNVERIFIED');
    const f=file.files?.[0];if(!f)throw new Error('Виберіть JSON правил');if(f.size>2_000_000)throw new Error('Максимальний розмір 2 MB');
    const raw=JSON.parse((await f.text()).replace(/^\ufeff/,''));
    const rules=raw?.format==='furnix.hardware-hinge-rules' ? parseHingeRules(raw) : parseHardwareRules(raw);
    if(api.getSelected()!==p)throw new Error('Вибір корпуса змінився; повторіть імпорт');
    const next={...p.parameters};
    if (rules.format==='furnix.hardware-hinge-rules') {
      const rule=rules.rules[0];
      next.hingeRuleSet=rules;
      next.hingeSelection={...rule.selector};
      next.hingeGeometry={...rule.geometry};
    } else next.hardwareRuleSet=rules;
    api.update(p,next);consent.checked=false;root.refreshHardware();
  }catch(e){fail(e);}});
  hingeDraftButton.addEventListener('click',async()=>{try{
    const p=selected();
    const response=await fetch('./tech-data/hardware-rules/blum-novyj-korpus-hinge.json');
    if(!response.ok)throw new Error(`Чернетка Blum недоступна (${response.status})`);
    const rules=parseHingeRules(await response.json());
    const rule=rules.rules[0];
    api.update(p,{...p.parameters,hingeRuleSet:rules,hingeSelection:{...rule.selector},hingeGeometry:{...rule.geometry}});
    root.refreshHardware();
  }catch(e){fail(e);}});
  root.exportHardware=()=>{
    const product = api.getSelected();
    if (api.isPrecision?.(product)) return api.exportPrecision(product).catch(error => {
      status.textContent = error.message;
      api.onError?.(error.message);
      return false;
    });
    try {
      const bom = root.refreshHardware();
      const compact = hardwareBomCsv(bom);
      api.download('furnix-hardware-bom.csv', '\ufeff'+compact, 'text/csv;charset=utf-8');
      return true;
    } catch (e) { fail(e); api.onError?.(e.message); return false; }
  };
  exportButton.addEventListener('click',root.exportHardware);
  debug.addEventListener('click',()=>{try{api.download('furnix-hardware-bom.json',JSON.stringify(root.refreshHardware(),null,2),'application/json');}catch(e){fail(e);}});
  return root;
}
