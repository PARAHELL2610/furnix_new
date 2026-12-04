import { PROFILE_BASE, PROFILE_BASE_1SB, PROFILE_MATERIALS, PROFILE_MATERIALS_1SB, PROFILES, isPrecisionProfile, profileOf, validPrecisionConstruction } from './cad-precision-profile.mjs';
import { buildPrecisionBom } from './precision-bom.mjs';
import { parsePrecisionReference, validatePrecision } from './precision-validation.mjs';
import { dimension } from './geometry-precision.mjs';

export function createPrecisionPanel(document, api) {
  const root=document.createElement('section');root.id='precision-validation-panel';
  const text=(tag,value,parent=root)=>{const e=document.createElement(tag);e.textContent=value;parent.append(e);return e;};
  text('h3','FURNIX Precision Validation · 3860');
  text('p','Контрольні вузли: 1.СБ — 17 панелей разом із коробами двох шухляд (стінки 16 мм; у кресленні 10 мм); 2.СБ — 5 панелей корпуса + 2 фасади. 750×638×489 — номінальний тестовий ввід.');
  const add=text('button','Додати контрольний корпус 3860-2SB');add.type='button';
  const addFirst=text('button','Додати контрольний корпус 3860-1SB (з коробами шухляд MOVENTO)');addFirst.type='button';
  const optionDetails=document.createElement('details');root.append(optionDetails);text('summary','Конструктивні параметри',optionDetails);
  const options=document.createElement('fieldset');optionDetails.append(options);text('legend','Конструктивні параметри вибраного контрольного корпуса',options);
  const fields={};
  const input=(key,label,value,parent=options)=>{const l=text('label',label,parent);const i=document.createElement('input');i.type='number';i.step='any';i.min='0';i.value=String(value);l.append(i);fields[key]=i;return i;};
  for(const [key,label] of [['bottomDepthInset','Відступ глибини дна, мм'],['rearHeightInset','Зменшення висоти задньої стінки, мм'],['stretcherDepth','Глибина стяжки, мм'],['facadeHeightAllowance','Сумарна різниця висоти корпуса і двох фасадів, мм'],['facadeWidthAllowance','Сумарна різниця ширини корпуса й фасада, мм'],['facadeGap','Зазор фасадів у схематичній 3D-моделі, мм']])input(key,label,PROFILE_BASE.construction.rules[key]);
  const apply=text('button','Перерахувати конструктивні параметри',options);apply.type='button';
  text('p','Правила відтворюють один кресленик; їхня дія при інших габаритах не є підтвердженою технологією. Отвори після зміни геометрії автоматично НЕ масштабуються.');
  const system=text('p','Blum MOVENTO: 760H4500S, NL450. Монтаж, комплектність, 18/18.6 мм дно та обробки стінок — UNVERIFIED. ProDS не підключено.');
  const edgeDetails=document.createElement('details');root.append(edgeDetails);text('summary','Кромки конкретної деталі',edgeDetails);
  const edgeForm=document.createElement('fieldset');edgeDetails.append(edgeForm);text('legend','Ребра карти top/bottom/left/right',edgeForm);
  const partSelect=document.createElement('select');partSelect.setAttribute('aria-label','Деталь для кромкування');edgeForm.append(partSelect);
  const edgeFields=[];
  for(const side of ['top','bottom','left','right']) {
    const row=document.createElement('fieldset');edgeForm.append(row);text('legend',side,row);
    const inputs={};for(const [key,label] of [['article','Артикул'],['decor','Декор'],['thickness','Товщина, мм (0 — без кромки)'],['width','Ширина, мм'],['manufacturer','Виробник']]){
      const l=text('label',label,row),i=document.createElement('input');i.type=['thickness','width'].includes(key)?'number':'text';i.step='any';if(i.type==='number')i.min='0';else i.maxLength=160;l.append(i);inputs[key]=i;
    }edgeFields.push(inputs);
  }
  function loadEdges(){const p=api.getSelected();if(!isPrecisionProfile(p))return;const part=api.getParts(p).find(p=>p.id===partSelect.value);if(!part)return;
    edgeFields.forEach((fields,i)=>{for(const [key,input]of Object.entries(fields))input.value=part.edgeBands?.[i]?.[key] ?? (key==='thickness'?0:'');});}
  partSelect.addEventListener('change',loadEdges);
  const applyEdges=text('button','Призначити кромки деталі (без автоматичних припусків)',edgeForm);applyEdges.type='button';
  applyEdges.addEventListener('click',()=>{try{const p=api.getSelected();if(!isPrecisionProfile(p))throw new Error('Виберіть контрольний корпус');
    const next=structuredClone(p.parameters);next.construction.edgeOverrides ||= {};
    next.construction.edgeOverrides[partSelect.value]=edgeFields.map(f=>Number(f.thickness.value)===0?null:{article:f.article.value||null,decor:f.decor.value||null,thickness:Number(f.thickness.value),width:Number(f.width.value),manufacturer:f.manufacturer.value||null});
    if(!validPrecisionConstruction(next))throw new Error('Перевірте товщину, ширину та реквізити кромок');api.update(p,next);root.refreshPrecision();
  }catch(e){showError(e);}});
  const hardwareDetails=document.createElement('details');root.append(hardwareDetails);text('summary','Редагування рядка фурнітури / послуги',hardwareDetails);
  const hardwareForm=document.createElement('fieldset');hardwareDetails.append(hardwareForm);text('legend','Окремі ліві й праві компоненти',hardwareForm);
  const hardwareSelect=document.createElement('select');hardwareForm.append(hardwareSelect);
  const articleLabel=text('label','Артикул',hardwareForm),articleInput=document.createElement('input');articleInput.maxLength=160;articleLabel.append(articleInput);
  const quantityInput=input('hardwareQuantity','Кількість',1,hardwareForm);
  const unitSelect=document.createElement('select');for(const unit of ['','pcs','pr','set','rm','service']){const o=document.createElement('option');o.value=unit;o.textContent=unit||'Не підтверджено';unitSelect.append(o);}hardwareForm.append(unitSelect);
  function loadHardware(){const p=api.getSelected();if(!isPrecisionProfile(p))return;const mounting=mountingFor(p);if(!mounting)return;const i=Number(hardwareSelect.value),row=mounting.hardware[i];if(!row)return;const override=p.parameters.construction.bomOverrides?.[`${profileOf(p).key}-bom-${i+1}`];articleInput.value=override?.article??row.article;quantityInput.value=override?.quantity??row.quantity;unitSelect.value=override?.unit??'';}
  hardwareSelect.addEventListener('change',loadHardware);
  const applyHardware=text('button','Зберегти реквізити рядка BOM (статус UNVERIFIED)',hardwareForm);applyHardware.type='button';
  applyHardware.addEventListener('click',()=>{try{const p=api.getSelected();if(!isPrecisionProfile(p)||!mountingFor(p))throw new Error('Спочатку завантажте контрольний корпус і натисніть «Порівняти»');const next=structuredClone(p.parameters);
    next.construction.bomOverrides ||= {};next.construction.bomOverrides[`${profileOf(p).key}-bom-${Number(hardwareSelect.value)+1}`]={article:articleInput.value,quantity:Number(quantityInput.value),unit:unitSelect.value||null};
    if(!validPrecisionConstruction(next))throw new Error('Перевірте реквізити BOM');api.update(p,next);root.refreshPrecision();
  }catch(e){showError(e);}});
  const threshold=input('tolerance','Поріг порівняння, мм (не виробничий допуск)',0.1,root);threshold.max='10';
  const file=document.createElement('input');file.type='file';file.accept='.json,.csv';file.setAttribute('aria-label','Завантажити еталон JSON або CSV');root.append(file);
  const check=text('button','Порівняти вибраний корпус з еталоном');check.type='button';
  const exportBom=text('button','Скачати фактичну BOM / операції JSON');exportBom.type='button';
  const exportReport=text('button','Скачати звіт порівняння JSON');exportReport.type='button';exportReport.disabled=true;
  const approval=text('button','Виробниче підтвердження заблоковане');approval.type='button';approval.disabled=true;
  const report=text('pre','Завантажте контрольний вузол і натисніть «Порівняти».');report.style.whiteSpace='pre-wrap';report.setAttribute('aria-live','polite');
  const tables=document.createElement('div');root.append(tables);
  const sources={};let custom=null,pending=null,lastReport=null,listed=null;
  const mountingFor=p=>sources[profileOf(p)?.key]?.mounting ?? null;
  function listHardware(){const p=api.getSelected(),m=mountingFor(p);if(!m||listed===m)return;listed=m;
    hardwareSelect.replaceChildren();m.hardware.forEach((h,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=`${i+1}. ${h.name}`;hardwareSelect.append(o);});}
  async function load(){
    if(pending)return pending;
    pending=(async()=>{
      await Promise.all(Object.values(PROFILES).map(async({key})=>{
        const [reference,mounting]=await Promise.all(['reference','mounting-source'].map(async kind=>{
          const name=`3860-${key}-${kind}.json`,response=await fetch('./tech-data/precision/'+name);if(!response.ok)throw new Error('Немає файла '+name);return response.json();}));
        sources[key]={reference:parsePrecisionReference(JSON.stringify(reference)),mounting};
      }));
      listHardware();loadHardware();
    })();
    try{await pending;}catch(e){pending=null;throw e;}
  }
  function showError(e){report.textContent='Помилка: '+e.message;exportReport.disabled=true;lastReport=null;}
  function actual(){const p=api.getSelected();if(!p)throw new Error('Виберіть корпус');return {product:p,bom:buildPrecisionBom([p],api.getParts,api.getMaterials(),mountingFor(p))};}
  function table(title,rows,columns){
    const details=document.createElement('details');details.open=title.startsWith('Панелі');tables.append(details);text('summary',`${title} · ${rows.length}`,details);
    const t=document.createElement('table');details.append(t);const head=document.createElement('tr');t.append(head);columns.forEach(([key,label])=>text('th',label,head));
    for(const row of rows){const tr=document.createElement('tr');t.append(tr);for(const [key] of columns){const v=row[key];text('td',v==null?'UNVERIFIED':typeof v==='number'?dimension(v):typeof v==='object'?JSON.stringify(v):String(v),tr);}}
  }
  function display(bom){
    tables.replaceChildren();
    table('Панелі',bom.panels,[['position','Поз.'],['name','Деталь'],['length','Довжина'],['width','Ширина'],['thickness','Товщина'],['quantity','К-ть'],['article','Артикул'],['material','Матеріал'],['status','Статус']]);
    table('Профілі',bom.profiles,[['position','Поз.'],['name','Назва'],['length','Довжина'],['quantity','К-ть'],['status','Статус']]);
    table('Фурнітура та покупні вироби',bom.hardware,[['id','ID'],['article','Артикул'],['name','Назва'],['quantity','К-ть'],['unit','Од.'],['status','Статус']]);
    table('Фурнітура коробів шухляд',bom.drawerHardware,[['assemblyId','Вузол'],['article','Артикул'],['name','Назва'],['quantity','К-ть'],['status','Статус']]);
    table('Пази дна (виведені, не з карт)',bom.derivedOperations,[['partId','Деталь'],['depth_mm','Глибина'],['width_mm','Ширина'],['offset_from_bottom_mm','Відступ'],['status','Статус']]);
    table('Послуги (не кількість отворів)',bom.services,[['article','Артикул'],['name','Назва'],['quantity','К-ть'],['status','Статус']]);
    table('Обробки: координати джерела',bom.operations,[['partId','Деталь'],['number','№'],['type','Тип'],['face_source','Сторона'],['anchor_source','Прив’язка'],['x_mm','X'],['y_mm','Y'],['diameter_mm','Ø'],['depth_source_mm','Глибина'],['status','Статус']]);
    table('Матеріали',bom.materials,[['material','Матеріал'],['thickness','Товщина'],['quantity','К-ть'],['area_m2','Площа м²']]);
    table('Кромки по ребрах (артикули й припуски не підтверджені)',bom.edges,[['partId','Деталь'],['edgeIndex','Ребро 0/1/2/3'],['decor','Декор'],['thickness','Товщина'],['width','Ширина'],['article','Артикул']]);
  }
  for(const [button,base,materials] of [[add,PROFILE_BASE,PROFILE_MATERIALS],[addFirst,PROFILE_BASE_1SB,PROFILE_MATERIALS_1SB]])
    button.addEventListener('click',()=>{try{api.add(structuredClone(base),structuredClone(materials));root.refreshPrecision();}catch(e){showError(e);}});
  apply.addEventListener('click',()=>{try{
    const p=api.getSelected();if(!isPrecisionProfile(p))throw new Error('Виберіть контрольний корпус');
    const next=structuredClone(p.parameters);for(const key of Object.keys(PROFILE_BASE.construction.rules))if(fields[key])next.construction.rules[key]=Number(fields[key].value);
    if(!validPrecisionConstruction(next))throw new Error('Недопустимі конструктивні параметри');api.update(p,next);root.refreshPrecision();
  }catch(e){showError(e);}});
  async function compare(){
    exportReport.disabled=true;lastReport=null;
    try{await load();const {bom,product}=actual();lastReport=validatePrecision(custom ?? sources[(profileOf(product) ?? PROFILES['3860-2SB']).key].reference,bom,{productId:product.id,tolerance:Number(threshold.value)});display(bom);
      report.textContent=`${lastReport.status} · PASS ${lastReport.counts.PASS}, FAIL ${lastReport.counts.FAIL}, UNVERIFIED ${lastReport.counts.UNVERIFIED}, NOT_SUPPORTED ${lastReport.counts.NOT_SUPPORTED}\nГотовність до виробництва: НІ\nПоріг ${lastReport.tolerance_mm} мм — лише програмне порівняння.\n\n`+
        lastReport.findings.filter(f=>f.status!=='PASS').slice(0,100).map(f=>`${f.status} · ${f.category} · ${f.key}: ${f.detail}`).join('\n');exportReport.disabled=false;
    }catch(e){showError(e);}
  }
  check.addEventListener('click',compare);
  file.addEventListener('change',async()=>{try{const f=file.files?.[0];if(!f)return;if(f.size>5_000_000)throw new Error('Ліміт еталона 5 MB');custom=parsePrecisionReference(await f.text(),f.name.toLowerCase().endsWith('.csv')?'csv':'json');await compare();}catch(e){showError(e);}});
  exportBom.addEventListener('click',async()=>{try{await load();const {bom}=actual();api.download('furnix-precision-bom-UNVERIFIED.json',JSON.stringify(bom,null,2),'application/json');}catch(e){showError(e);}});
  exportReport.addEventListener('click',async()=>{await compare();if(lastReport)api.download('furnix-precision-report.json',JSON.stringify(lastReport,null,2),'application/json');});
  root.refreshPrecision=()=>{
    const p=api.getSelected();if(isPrecisionProfile(p)){for(const key of Object.keys(p.parameters.construction.rules))if(fields[key])fields[key].value=p.parameters.construction.rules[key];system.textContent=`Blum MOVENTO: ${p.parameters.construction.drawerSystem.model}, NL ${p.parameters.construction.drawerSystem.nominalLength}. Монтаж UNVERIFIED. ${profileOf(p).drawerBoxes?'Короби шухляд побудовані: 17 панелей.':'Внутрішні деталі ящиків не входять у 7 панелей.'}`;listHardware();}
    if(isPrecisionProfile(p)){const selectedId=partSelect.value;partSelect.replaceChildren();for(const part of api.getParts(p)){const o=document.createElement('option');o.value=part.id;o.textContent=`${part.position} · ${part.name}`;partSelect.append(o);}if([...partSelect.options].some(o=>o.value===selectedId))partSelect.value=selectedId;loadEdges();loadHardware();}
    report.textContent='Дані могли змінитися. Натисніть «Порівняти» для актуального звіту.';exportReport.disabled=true;lastReport=null;
  };
  root.getMountingSource=(p=api.getSelected())=>(mountingFor(p) ?? sources['2sb']?.mounting ?? null);
  root.ensureSources=load;
  root.comparePrecision=compare;
  return root;
}
