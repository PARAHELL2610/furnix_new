import { partLabel } from './part-labels.mjs';
import { drawerBottomGrooves } from './drawer-grooves.mjs';
// External universal v1.0, draft profile. No geometry or browser dependencies.
export const EDGE_SIDES = ['top', 'bottom', 'left', 'right'];
const positive = n => typeof n === 'number' && Number.isFinite(n) && n > 0;
const present = v => typeof v === 'string' && v.trim().length > 0;
export function materialKey(code, thickness) { return JSON.stringify([code, thickness]); }
export function exportUniversal(source, options = {}) {
  const errors = [], warnings = ['Чернетковий профіль: сумісність із приймачем ще не підтверджена.',
    'Обробки, присадка, ескізні з’єднання та контури не передані.'];
  const data = {schema_version: 1, creator: {name: 'FURNIX', version: '1.0'},
    project: {id: source.id, name: options.name || '', units: 'mm'},
    materials: [], edges: [], glue: null, products: [], furnitures: [], details: []};
  if (!present(data.project.name)) errors.push('Укажіть назву проєкту.');
  if (source.id == null || source.id === '') errors.push('Відсутній ID проєкту.');
  const groups = new Map(), productIds = new Set();
  const hasEdges = source.products.some(p => p.parts.some(d => Array.isArray(d.edges) && d.edges.some(Boolean)));
  if (hasEdges) {
    const e = options.edge || {};
    if (!present(e.article) || !present(e.name) || !['default','ABS','PVC','aluminum','laser'].includes(e.type) ||
        typeof e.laser !== 'boolean' || !positive(e.width) || !positive(e.thickness)) errors.push('Заповніть артикул, назву, тип, лазерність, ширину й товщину крайки.');
    if (positive(source.edgeThickness) && e.thickness !== source.edgeThickness) errors.push('Товщина крайки не збігається з налаштуванням FURNIX.');
    data.edges.push({...e});
    const g = options.glue || {};
    if (!['PUR','EVA'].includes(g.type) || !['transparent','white'].includes(g.color)) errors.push('Укажіть тип і колір клею.');
    data.glue = {id: g.id ?? null, type: g.type, color: g.color};
  } else warnings.push('Клей не задано (null): деталей із крайкою немає; допустимість null потребує підтвердження.');
  for (const product of source.products) {
    if (product.id == null || product.id === '' || productIds.has(product.id)) errors.push('Відсутній або повторний ID виробу.');
    productIds.add(product.id);
    data.products.push({id: product.id, name: product.name});
    product.parts.forEach((part, index) => {
      const label = `${product.name} / ${partLabel(part.name)}`;
      if (part.verification && part.verification !== 'VERIFIED') errors.push(`${label}: виробничі дані UNVERIFIED; контрольний профіль не можна видавати за підтверджений експорт.`);
      if (part.edgeBands?.some(Boolean)) errors.push(`${label}: індивідуальні кромки/обробки потребують окремого підтвердженого адаптера; один загальний тип кромки не є еквівалентом.`);
      if (![part.length,part.width,part.thickness].every(positive)) errors.push(`${label}: недопустимі розміри.`);
      const key = materialKey(part.materialCode, part.thickness);
      if (!groups.has(key)) {
        const catalog = source.materials.find(m => m.code === part.materialCode);
        const m = {...catalog, ...options.materials?.[key]};
        if (!catalog) errors.push(`${label}: матеріал ${part.materialCode} відсутній у каталозі.`);
        if (positive(catalog?.thickness) && catalog.thickness !== part.thickness) errors.push(`${label}: товщина каталогу суперечить деталі.`);
        if (!present(m.article)) errors.push(`${label}: немає артикула матеріалу.`);
        if (![m.sheetWidth,m.sheetLength].every(positive)) errors.push(`${label}: укажіть розміри листа.`);
        const direction = m.texture_direction ?? (m.grain === 'none' ? 'none' : null);
        if (!['along','across','none'].includes(direction) || (m.grain === 'directional' && direction === 'none')) errors.push(`${label}: явно виберіть along/across для текстури.`);
        groups.set(key, data.materials.length);
        data.materials.push({id: m.code, article: m.article ?? null, name: m.name || part.materialCode,
          type: m.type ?? null, width: m.sheetWidth, height: m.sheetLength, thickness: part.thickness, texture_direction: direction});
      }
      if (part.edges && (!Array.isArray(part.edges) || part.edges.length !== 4 || part.edges.some(v => typeof v !== 'boolean'))) errors.push(`${label}: непідтримувані дані крайок.`);
      data.details.push({id: `detail-${data.products.length}-${index + 1}`, productId: product.id, name: part.name,
        count: 1, l: part.length, h: part.width, w: part.thickness, material: groups.get(key),
        edges: Object.fromEntries(EDGE_SIDES.map((side, i) => [side, part.edges?.[i] ? 0 : null])),
        holes: [], rects: [], corners: [], bevels: [], contour: [], mills: [], cutouts: []});
    });
  }
  const grooves = source.products.reduce((total, product) => total + drawerBottomGrooves(product.parts).length, 0);
  if (grooves) warnings.push(`Пази під дно шухляд не передані (боковин із пазом: ${grooves}): вкажіть їх виробництву окремо.`);
  for (const [i, original] of (source.hardware || []).entries()) {
    const h = {...original, ...options.hardware?.[i]};
    if (!present(h.article) || !present(h.name) || !['rm','set','pr','pcs','шт'].includes(h.measure) || !positive(h.count)) errors.push(`Фурнітура ${h.name || i + 1}: потрібні артикул, одиниця та кількість.`);
    data.furnitures.push({article: h.article, name: h.name, measure: h.measure, count: h.count, service_type: null});
  }
  if (!data.details.length) errors.push('У проєкті немає деталей.');
  errors.push(...validateUniversal(data));
  return {data, errors: [...new Set(errors)], warnings, json: errors.length ? null : JSON.stringify(data, null, 2)};
}
export function validateUniversal(data) {
  const errors = [], ids = new Set(), products = new Set(data.products.map(p => p.id));
  for (const d of data.details) {
    if (ids.has(d.id)) errors.push('Повторний ID деталі.');
    ids.add(d.id);
    if (!products.has(d.productId)) errors.push('Неправильний productId.');
    if (![d.l,d.h,d.w].every(positive)) errors.push('Недопустимі розміри деталі.');
    const m = data.materials[d.material];
    if (!Number.isInteger(d.material) || !m) errors.push('Неправильний індекс матеріалу.');
    else if (m.thickness !== d.w) errors.push('Товщина матеріалу й деталі не збігається.');
    for (const e of Object.values(d.edges)) if (e !== null && (!Number.isInteger(e) || !data.edges[e])) errors.push('Неправильний індекс крайки.');
  }
  return errors;
}
