import { drillingOperation, verification } from './hardware-machining.mjs';
import { rectangularPanelFrame, panelPointToModel } from './panel-frame.mjs';
import { drillingVolumesIntersect } from './shelf-installation.mjs';

const hfUrl = 'https://d2.blum.com/services/BEC003/cme120440_ep_dok_bau_%24sen-au_%24aof_%24v1.pdf';
const hkUrl = 'https://d2.blum.com/services/BEC003/me171192_td_dok_bau_%24sen-ca_%24aof_%24v1.pdf';
const catalog = 'https://publications.blum.com/2026/catalogue/en/';
const legacy = 'https://d2.blum.com/services/BEC003/me17635231_fl_dok_bau_%24sen_%24aof_%24v1.pdf#page=2';
const hfSource = { document:'Blum AVENTOS Australia', version:'cme120440 v1', locator:'с. 8–17 · HF top Standard', url:`${hfUrl}#page=5` };
const hkSource = { document:'Blum AVENTOS HK top Technical Data Sheet', version:'TD-113/1 EN-CA 03.19', locator:'с. 2–5 · HK top Standard', url:`${hkUrl}#page=2` };
export const aventosSeries = {
  hfTop: { name:'HF top', generation:'top · Standard', source:hfSource, sets:[[2700,13500,'22F2510'],[10000,19300,'22F2810']] },
  hkTop: { name:'HK top', generation:'top · Standard', source:hkSource, sets:[[420,1610,'22K2310'],[930,2800,'22K2510'],[1730,5200,'22K2710'],[3200,9000,'22K2910']] },
  hf: { name:'HF', generation:'попереднє', url:'https://d2.blum.com/services/BEC003/me6027635_ep_dok_bau_%24sen-my_%24aof_%24v2.pdf#page=7' },
  hs: { name:'HS', generation:'попереднє', url:legacy, gap:'Потрібно звірити попередні артикули 20S та їхні монтажні бази.' },
  hsTop: { name:'HS top', generation:'top', url:`${hfUrl}#page=11`, gap:'Потрібно звірити таблицю KH/FG, важелі та кріплення 22S2210/22S2510/22S2810.' },
  hl: { name:'HL', generation:'попереднє', url:legacy, gap:'Потрібно звірити попередній комплект 20L і його карту свердління.' },
  hlTop: { name:'HL top', generation:'top', url:catalog, gap:'Потрібно звірити таблицю мас і важелі 22L за висотою та простором над корпусом.' },
  hk: { name:'HK', generation:'попереднє', url:legacy, gap:'Потрібна карта попереднього механізму; координати HK top не застосовуються.' },
  hkS: { name:'HK-S', generation:'компактний', url:`${hfUrl}#page=21`, gap:'Потрібно звірити варіант 20K2 та точки кріплення конкретного артикула.' },
  hkXS: { name:'HK-XS', generation:'компактний', url:`${hfUrl}#page=24`, gap:'Потрібно звірити 20K1101/20K1301/20K1501 разом із петлями та кількістю механізмів.' },
  hki: { name:'HKi', generation:'інтегрований', url:catalog, gap:'Потрібна перевірена карта фрезерування боковини для конкретного інтегрованого комплекту.' },
};

const optional = ['upperHeight','existingWidth','existingHeight','existingLowerHeight','ceiling','cornice','neighbour','hingeInset'];
const needed = ['left','right','top','bottom','middle','faceThickness','upperMass','lowerMass','handleMass'];
export function validAventosSetup(setup) {
  return setup && Object.hasOwn(aventosSeries, setup.series) && ['overlay','inset'].includes(setup.mounting) &&
    ['derive','check'].includes(setup.mode) &&
    needed.every(key => Number.isFinite(setup[key]) && setup[key] >= 0 && setup[key] <= 3000) &&
    optional.every(key => setup[key] == null || Number.isFinite(setup[key]) && setup[key] >= 0 && setup[key] <= 10000);
}

export function planAventos(p, setup) {
  const series = aventosSeries[setup?.series];
  if (!series?.sets) return { series, fronts:[], kit:[], errors:[
    'Для цього покоління доступний довідник. Геометрію, підбір та присадку FURNIX ще не розраховує.',
    series?.gap || 'Потрібно звірити монтажну карту попереднього покоління та точні артикули.',
  ] };
  if (!validAventosSetup(setup)) return { series, fronts:[], kit:[], errors:['Перевірте числові параметри фасадів.'] };
  const folded = setup.series === 'hfTop';
  const { width:W, height:H, depth:D, thickness:T } = p;
  const interior = { width: W - 2*T, height: H - 2*T, depth: D };
  const errors = [], movement = [];
  const { left, right, top, bottom, faceThickness: thickness } = setup;
  const middle = folded ? setup.middle : 0;
  const inset = setup.mounting === 'inset';
  const openingWidth = inset ? interior.width : W;
  const openingHeight = inset ? interior.height : H;
  const width = openingWidth - left - right;
  const sum = openingHeight - top - bottom - middle;
  const upper = folded ? setup.upperHeight ?? sum / 2 : sum;
  const lower = folded ? sum - upper : 0;
  const centerX = (inset ? T : 0) + left + width / 2;
  const upperEdge = H - (inset ? T : 0) - top;
  const overlay = { left:T-left, right:T-right, top:T-top, bottom:T-bottom };
  const front = (role, height, edge, mass) => ({ role, width, height, thickness, x:centerX, y:edge-height/2, z:D+1.5+thickness/2, mass });
  const fronts = [front(folded ? 'Верхній фасад' : 'Цільний фасад', upper, upperEdge, setup.upperMass)];
  if (folded) fronts.push(front('Нижній фасад', lower, upperEdge-upper-middle, setup.lowerMass));
  if (width <= 0 || upper <= 0 || folded && lower <= 0) errors.push('Задані зазори не залишають місця для фасадів.');
  if (folded && upper < lower) errors.push(`Верхній фасад ${upper} мм нижчий за нижній ${lower} мм. Blum вимагає більшу стулку зверху.`);
  if (inset) errors.push('Розміри вкладного фасаду показано. Монтажна схема цього комплекту підтверджена для накладного фасаду.');
  if (!inset && Math.min(...Object.values(overlay)) < 0) errors.push('Зазори мають залишати невід’ємне накладання на всі крайки прорізу.');
  const gaps = [
    {label:'Ліворуч', value:left, min:null}, {label:'Праворуч', value:right, min:null},
    {label:'Зверху', value:top, min:folded ? 1.5 : null}, {label:'Знизу', value:bottom, min:null},
    ...(folded ? [{label:'Між стулками, MD 0', value:middle, min:3}] : []),
    {label:'Від площини корпуса до тильного боку', value:1.5, min:1.5},
  ];
  for (const gap of gaps) if (gap.min != null && gap.value < gap.min) errors.push(`${gap.label}: ${gap.value} мм, мінімум ${gap.min} мм.`);
  if (folded && ![3,4,5,6].includes(middle)) errors.push(`Міжфасадний зазор ${middle} мм: таблиця для MD 0 задає 3, 4, 5 або 6 мм.`);
  if (folded && ![14,15,16,17].includes(overlay.top)) errors.push(`Верхнє накладання ${overlay.top} мм: для 70T5550.TL та MD 0 потрібні 14–17 мм.`);
  if (!folded && overlay.top > 25.4) errors.push(`Верхнє накладання ${overlay.top} мм перевищує 25,4 мм.`);
  const bounds = folded ? [480,1200,1800,264] : [205,600,1800,187];
  if (H < bounds[0] || H > bounds[1]) errors.push(`KH ${H} мм: допустимо ${bounds[0]}–${bounds[1]} мм.`);
  if (W > bounds[2]) errors.push(`KB ${W} мм: максимум ${bounds[2]} мм.`);
  if (D < bounds[3]) errors.push(`LT ${D} мм без внутрішньої задньої стінки: мінімум ${bounds[3]} мм.`);
  if (T <= 11.5) errors.push(`Боковина ${T} мм не залишає матеріалу за глухим отвором 11,5 мм.`);
  if (thickness < 16 || thickness > 28) errors.push(`Товщина фасаду ${thickness} мм: межі реалізованої схеми для деревинної плити 16–28 мм.`);
  if (setup.upperMass <= 0 || folded && setup.lowerMass <= 0) errors.push('Укажіть масу кожної стулки окремо від ручки.');
  const factorHeight = folded && upper !== lower ? 2*upper+top+bottom+middle : H;
  const factorMass = setup.upperMass + (folded ? setup.lowerMass + setup.handleMass : 2*setup.handleMass);
  const factor = factorHeight * factorMass;
  const match = series.sets.filter(([min,max]) => factor >= min && factor <= max).at(-1);
  if (!match) errors.push(`LF ${+factor.toFixed(2)} поза межами ${series.sets[0][0]}–${series.sets.at(-1)[1]} для двох механізмів.`);
  if (!folded && factorMass > 18) errors.push(`Розрахункова маса ${factorMass} кг перевищує 18 кг для двох HK top.`);
  const arm = folded && [[480,610,'22F3200',443],[600,910,'22F3500',512],[840,1200,'22F3900',632]]
    .find(([min,max,,minimumLH]) => factorHeight >= min && factorHeight <= max && interior.height >= minimumLH);
  if (folded && !arm) errors.push(`Для TKH ${factorHeight} мм і LH ${interior.height} мм не підібрано пару важелів.`);
  if (!folded && interior.height < 173) errors.push(`LH ${interior.height} мм: мінімум 173 мм.`);
  if (folded && (W >= 1200 || Math.max(setup.upperMass,setup.lowerMass+setup.handleMass) >= 12)) {
    errors.push('Для цієї ширини або маси потрібні додаткові петлі. Реалізований комплект має по дві верхні та середні петлі.');
  }
  if (setup.mode === 'check') {
    for (const [label, expected, actual] of [
      ['ширина', width, setup.existingWidth], ['висота верхнього або цільного фасаду', upper, setup.existingHeight],
      ...(folded ? [['висота нижнього фасаду', lower, setup.existingLowerHeight]] : []),
    ]) if (!Number.isFinite(actual) || Math.abs(actual-expected)>0.01) errors.push(`${label}: введено ${actual ?? '—'} мм, потрібно ${expected} мм.`);
  }
  const minAbove = folded ? upper*0.44+38 : upper*0.29+thickness-T;
  const corniceLimit = folded ? null : ({16:68,19:57,22:47,26:33,28:27})[thickness] ?? null;
  if (setup.ceiling == null) movement.push('Не задано відстань до стелі.');
  else if (setup.ceiling < minAbove) movement.push(`До стелі ${setup.ceiling} мм, потрібно ${+minAbove.toFixed(2)} мм.`);
  if (setup.cornice == null) movement.push('Не задано виступ карниза або кришки.');
  else if (setup.cornice > 0 && (corniceLimit == null || setup.cornice > corniceLimit)) movement.push('Виступ карниза поза підтвердженою таблицею для цієї товщини або серії.');
  if (setup.neighbour == null) movement.push('Не задано зазор до сусіднього фасаду або стіни.');
  else if (!folded && setup.neighbour < 5) movement.push(`До стіни ${setup.neighbour} мм, потрібно щонайменше 5 мм; MF відкривання — 2 мм.`);
  movement.push('Немає еталонної кінематичної моделі та перевірки сусідніх перешкод по траєкторії.');
  const kit = match ? [
    {article:match[2], quantity:1, label:'Комплект двох механізмів'},
    ...(folded ? [
      ...(arm ? [{article:arm[2], quantity:1, label:'Комплект важелів'}] : []),
      {article:'78Z5500T12', quantity:1, label:'Комплект петель і планок'},
      {article:'22.8000', quantity:1, label:'Комплект накладок'},
    ] : [
      {article:'20S4200', quantity:2, label:'Кріплення деревинного фасаду'},
      {article:'22K8000.NA', quantity:1, label:'Комплект накладок'},
    ]),
  ] : [];
  return { series, setup, folded, fronts, interior, overlay, gaps, errors, movement, minAbove, corniceLimit, factorHeight, factorMass, factor, match, kit };
}

export function calculateAventosInstallation(product, parts, getCenter, existing = []) {
  const plan = planAventos(product.parameters, product.parameters.constructionOptions?.aventos);
  const operations = [], unverified = [];
  if (plan.errors.length || !plan.match) return { ...plan, operations, unverified };
  const { width:W, height:H, depth:D, thickness:T } = product.parameters;
  const frontParts = parts.filter(part => part.aventosRole);
  const sides = parts.filter(part => part.orientation === 'vertical' &&
    Math.abs(Math.abs(getCenter(part)[0]) - (W-T)/2) < 1e-6);
  if (sides.length !== 2 || frontParts.length !== plan.fronts.length ||
     sides.some(part => part.thickness !== T || part.width !== D || part.length !== H)) {
    return { ...plan, operations, unverified:[{ reason:'Опорні боковини або фасади відрізняються від розрахунку.' }] };
  }
  const drill = (part, feature, local, direction, side, face, x, y, diameter, depth, article, kind, locator) => {
    const frame = rectangularPanelFrame(part, getCenter(part));
    const radius = diameter/2;
    if (local[0] < radius || local[0] > frame.length-radius || local[1] < radius ||
       local[1] > frame.width-radius || depth >= frame.thickness) {
      unverified.push({partId:part.id, x,y, article, reason:'Отвір виходить за межі деталі або проходить наскрізь.'});
      return;
    }
    operations.push(drillingOperation({ productId:product.id, partId:part.id, instance:`aventos:${plan.setup.series}`,
      frame, feature, point:panelPointToModel(frame, local), direction, side, face, x,y, diameter,depth,article,kind,
      anchor:part.aventosRole ? 'X від лівої, Y від верхньої крайки' : 'X від передньої, Y від верхньої крайки', aventos:true,
      source:{...plan.series.source,locator}, status:verification.VALIDATED }));
  };
  for (const part of sides) {
    const sign = Math.sign(getCenter(part)[0]);
    const pattern = plan.folded ? [101,229].flatMap(x => [H < 520 ? 93.5 : 116,H < 520 ? 157.5 : 180].map(y => [x,y]))
      : [37,69,133,165].map(x => [x,36]);
    for (const [x,y] of pattern) drill(part,`side:${x}:${y}`,[H-y,D-x,-sign*T/2],[sign,0,0],
      sign < 0 ? 'n-max' : 'n-min', sign < 0 ? 'Права внутрішня пласть' : 'Ліва внутрішня пласть',
      x,y,5,11.5,plan.match[2],'Механізм AVENTOS', plan.folded ? 'с. 14 · системні гвинти' : 'с. 4 · системні гвинти');
  }
  for (const [index,part] of frontParts.entries()) {
    const target = plan.fronts[index];
    if (Math.abs(part.length-target.height) > 1e-6 || Math.abs(part.width-target.width) > 1e-6 || part.thickness !== target.thickness) {
      unverified.push({partId:part.id, reason:'Розміри деталі змінені після розрахунку фасадів.'});
      continue;
    }
    if (plan.folded) {
      const positions = [plan.setup.hingeInset,part.width-plan.setup.hingeInset];
      const article = index === 0 ? '70T5550.TL' : '78Z5500T';
      const y = 17.5 + (index === 0 ? plan.overlay.top - 11 : 9 - plan.setup.middle);
      if (!Number.isFinite(plan.setup.hingeInset) || plan.setup.hingeInset < 25 || part.width-2*plan.setup.hingeInset < 45) {
        unverified.push({partId:part.id, article, reason:'Укажіть симетричний відступ осей чашок від бічних крайок за проєктом.'});
      } else {
        for (const x of positions) drill(part,`cup:${x}`,[part.length-y,part.width-x,-part.thickness/2],[0,0,1],
          'n-min','Тильна пласть',x,y,35,12.6,article,'Чашка петлі','с. 16 · Screw-on assembly, MD 0');
      }
      unverified.push({partId:part.id, article:'175H3100', reason:'Потрібні глибини напрямних під шурупи петель і карти монтажних планок верхньої панелі, середньої петлі та важелів.'});
    } else {
      const y0 = 62 + plan.overlay.top;
      for (const x of [12.5+plan.overlay.left,part.width-12.5-plan.overlay.right]) for (let i=0;i<4;i++) {
        unverified.push({partId:part.id, article:'20S4200',x,y:y0+32*i,reason:'Схема Blum задає центр шурупа. Діаметр і глибина напрямного отвору не підтверджені.'});
      }
    }
  }
  for (const [index, op] of operations.entries()) {
    if (!existing.some(other => drillingVolumesIntersect(op, other)) &&
        !operations.some((other,i) => i !== index && drillingVolumesIntersect(op, other))) continue;
    op.status = verification.CONFLICT;
    op.reason = 'Отвір AVENTOS перетинається з іншою присадкою цієї деталі.';
  }
  return { ...plan, operations, unverified };
}
