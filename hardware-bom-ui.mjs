import { parseHardwareRules, projectHardwareBom, hardwareBomCsv, validHardwareSelection } from './hardware-bom-engine.mjs';

export function createHardwareBomPanel(document, api) {
  const root=document.createElement('section');root.id='hardware-bom-panel';
  const el=(tag,value,parent=root)=>{const e=document.createElement(tag);e.textContent=value;parent.append(e);return e;};
  el('h3','Hardware BOM · петли и системы ящиков');
  el('p','Петли включаются по выбранному артикулу и количеству из раздела «Фурнитура».');
  el('p','Умовні панелі шухляд не визначають фурнітуру. Потрібні конкретна конфігурація і незалежно перевірені правила ProDS/BXF2. Ручні hardwareComponents зберігаються окремо.');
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
  const importButton=el('button','Зберегти перевірений пакет правил у корпусі');importButton.type='button';
  const status=el('pre','UNVERIFIED');status.setAttribute('aria-live','polite');
  const table=document.createElement('table');root.append(table);
  const exportButton=el('button','CSV Hardware BOM');exportButton.type='button';exportButton.disabled=true;
  const debug=el('button','Звіт Hardware BOM JSON');debug.type='button';
  function selected(){const p=api.getSelected();if(!p || p.type!=='cabinet')throw new Error('Виберіть корпус');return p;}
  function fail(e){status.textContent=e.message;exportButton.disabled=true;}
  function result(){return projectHardwareBom(api.getProducts(), undefined, api.getHingeInstallation);}
  root.refreshHardware=()=>{
    const p=api.getSelected(),s=p?.parameters?.hardwareSystem;
    if(s) for(const key of Object.keys(fields)) fields[key].value=String(s[key]);
    const bom=result();exportButton.disabled=!bom.exportReady;
    status.textContent=`${bom.status} · ${bom.lines.length} рядків замовлення\n`+
      bom.results.map(r=>`${r.productId}: ${r.status} · ${r.components.length} компонентів · ${r.rule?.id??'немає перевіреного правила'}`).join('\n')+'\n'+
      bom.issues.map(i=>`${i.productId??''}: ${i.message}`).join('\n');
    table.replaceChildren();const header=document.createElement('tr');table.append(header);
    for(const h of ['Артикул','Сторона','Кількість','Одиниця'])el('th',h,header);
    for(const row of bom.lines){const tr=document.createElement('tr');table.append(tr);for(const v of [row.article,row.hand,row.quantity,row.unit])el('td',String(v),tr);}
    return bom;
  };
  apply.addEventListener('click',()=>{try{
    const p=selected(),selection=Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,key==='nominalLength'?Number(input.value):input.value.trim()]));
    if(!validHardwareSelection(selection))throw new Error('Заповніть модель, довжину й точний варіант конфігурації');
    api.update(p,{...p.parameters,hardwareSystem:selection});root.refreshHardware();
  }catch(e){fail(e);}});
  clear.addEventListener('click',()=>{try{const p=selected(),next={...p.parameters};delete next.hardwareSystem;delete next.hardwareRuleSet;api.update(p,next);root.refreshHardware();}catch(e){fail(e);}});
  importButton.addEventListener('click',async()=>{try{
    const p=selected();if(!consent.checked)throw new Error('Потрібна явна перевірка оригіналу правил; без неї UNVERIFIED');
    const f=file.files?.[0];if(!f)throw new Error('Виберіть JSON правил');if(f.size>2_000_000)throw new Error('Максимальний розмір 2 MB');
    const rules=parseHardwareRules(await f.text());
    if(api.getSelected()!==p)throw new Error('Вибір корпуса змінився; повторіть імпорт');
    api.update(p,{...p.parameters,hardwareRuleSet:rules});consent.checked=false;root.refreshHardware();
  }catch(e){fail(e);}});
  root.exportHardware=()=>{try{const bom=root.refreshHardware();api.download('furnix-hardware-bom.csv','\ufeff'+hardwareBomCsv(bom),'text/csv;charset=utf-8');return true;}catch(e){fail(e);api.onError?.(e.message);return false;}};
  exportButton.addEventListener('click',root.exportHardware);
  debug.addEventListener('click',()=>{try{api.download('furnix-hardware-bom.json',JSON.stringify(root.refreshHardware(),null,2),'application/json');}catch(e){fail(e);}});
  return root;
}
