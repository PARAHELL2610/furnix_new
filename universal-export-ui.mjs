import {exportUniversal, materialKey} from './universal-export.mjs';

export function createUniversalExportPanel(document, getSource, download) {
  const root = document.createElement('section');
  const title = document.createElement('h3'); title.textContent = 'Універсальний JSON v1.0';
  const note = document.createElement('p');
  note.textContent = 'Чернетковий профіль. Сумісність із приймаючою системою ще не підтверджена. Реквізити нижче використовуються лише для цього експорту.';
  const form = document.createElement('div'), report = document.createElement('pre');
  report.style.whiteSpace = 'pre-wrap'; report.setAttribute('aria-live', 'polite');
  const refresh = document.createElement('button'); refresh.type = 'button'; refresh.textContent = 'Оновити дані проєкту';
  const check = document.createElement('button'); check.type = 'button'; check.textContent = 'Перевірити';
  const save = document.createElement('button'); save.type = 'button'; save.textContent = 'Скачати furnix-universal-v1.json'; save.disabled = true;
  root.append(title, note, refresh, form, check, report, save);
  let fields = [], values = new Map(), renderedSignature;
  function field(parent, key, label, initial = '', choices, number = false) {
    const wrapper = document.createElement('label'); wrapper.textContent = label;
    const input = document.createElement(choices ? 'select' : 'input');
    if (choices) for (const [value, text] of choices) {
      const option = document.createElement('option'); option.value = value; option.textContent = text; input.append(option);
    }
    else { input.type = number ? 'number' : 'text'; if (number) input.step = 'any'; }
    input.value = values.has(key) ? values.get(key) : initial ?? '';
    wrapper.append(input); parent.append(wrapper);
    fields.push({key, input, number});
    input.addEventListener('input', () => { values.set(key, input.value); save.disabled = true; report.textContent = 'Реквізити змінено. Натисніть «Перевірити».'; });
  }
  function read() {
    const options = {materials: {}, hardware: {}};
    for (const {key,input,number} of fields) {
      values.set(key,input.value);
      const [group, id, prop] = JSON.parse(key);
      const value = number ? (input.value === '' ? undefined : Number(input.value)) : input.value;
      if (group === 'name') options.name = value;
      else if (group === 'materials' || group === 'hardware') (options[group][id] ||= {})[prop] = value;
      else (options[group] ||= {})[prop] = value;
    }
    if (options.edge) options.edge.laser = options.edge.laser === 'true' ? true : options.edge.laser === 'false' ? false : undefined;
    return options;
  }
  const k = (...parts) => JSON.stringify(parts);
  function render() {
    read(); fields = []; form.replaceChildren();
    const source = getSource(); renderedSignature = JSON.stringify(source);
    field(form,k('name'),'Назва проєкту', 'FURNIX');
    const seen = new Set();
    for (const p of source.products) for (const d of p.parts) {
      const key = materialKey(d.materialCode,d.thickness); if (seen.has(key)) continue; seen.add(key);
      const m = source.materials.find(m => m.code === d.materialCode) || {};
      const group = document.createElement('fieldset'), legend = document.createElement('legend');
      legend.textContent = `${m.name || d.materialCode} · ${d.thickness} мм`; group.append(legend); form.append(group);
      if (!m.article) field(group,k('materials',key,'article'),'Артикул матеріалу');
      if (!m.sheetWidth) field(group,k('materials',key,'sheetWidth'),'Ширина листа, мм','',null,true);
      if (!m.sheetLength) field(group,k('materials',key,'sheetLength'),'Довжина листа, мм','',null,true);
      if (m.grain !== 'none') field(group,k('materials',key,'texture_direction'),'Текстура відносно довжини деталі','', [['','Оберіть'],['along','along'],['across','across']]);
    }
    if (source.products.some(p => p.parts.some(d => Array.isArray(d.edges) && d.edges.some(Boolean)))) {
      const group = document.createElement('fieldset'), legend = document.createElement('legend'); legend.textContent = 'Крайка та клей'; group.append(legend); form.append(group);
      for (const [prop,label] of [['article','Артикул крайки'],['name','Назва крайки']]) field(group,k('edge','',prop),label);
      field(group,k('edge','','type'),'Тип крайки','',[['','Оберіть'],...['default','ABS','PVC','aluminum','laser'].map(x=>[x,x])]);
      field(group,k('edge','','laser'),'Лазерна крайка','',[['','Оберіть'],['false','Ні'],['true','Так']]);
      field(group,k('edge','','width'),'Ширина крайки, мм','',null,true);
      field(group,k('edge','','thickness'),'Товщина крайки, мм',source.edgeThickness,null,true);
      field(group,k('glue','','type'),'Клей','',[['','Оберіть'],['PUR','PUR'],['EVA','EVA']]);
      field(group,k('glue','','color'),'Колір клею','',[['','Оберіть'],['transparent','Прозорий'],['white','Білий']]);
    }
    source.hardware.forEach((h,i) => {
      const group = document.createElement('fieldset'), legend = document.createElement('legend'); legend.textContent = h.name; group.append(legend); form.append(group);
      if (!h.article) field(group,k('hardware',i,'article'),'Артикул');
      if (!['rm','set','pr','pcs','шт'].includes(h.measure)) field(group,k('hardware',i,'measure'),'Одиниця','',[['','Оберіть'],...['rm','set','pr','pcs','шт'].map(x=>[x,x])]);
      if (!(typeof h.count === 'number' && Number.isFinite(h.count) && h.count > 0)) field(group,k('hardware',i,'count'),'Кількість','',null,true);
    });
    inspect();
  }
  function inspect() {
    const source = getSource(), result = exportUniversal(source, read());
    report.textContent = `${result.data.project.name}: виробів ${result.data.products.length}, деталей ${result.data.details.length}, матеріалів ${result.data.materials.length}.\n\n${[...result.errors.map(x=>'Помилка: '+x),...result.warnings].join('\n')}`;
    save.disabled = result.errors.length > 0;
    return result;
  }
  refresh.addEventListener('click',render);
  check.addEventListener('click',() => JSON.stringify(getSource()) !== renderedSignature ? render() : inspect());
  save.addEventListener('click',() => {
    if (JSON.stringify(getSource()) !== renderedSignature) { render(); return; }
    const result = inspect(); if (result.json) download('furnix-universal-v1.json',result.json,'application/json;charset=utf-8');
  });
  root.refreshUniversal = render;
  return root;
}
