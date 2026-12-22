import {SupplierRegistry, identifier, materialKey, panelSides, populated, positive, text, transformPanelPoint} from './core.mjs';
import { hasDrillingApproval } from '../hardware-machining.mjs';

const operationKeys = ['holes', 'rects', 'corners', 'bevels', 'contour', 'mills', 'cutouts'];
const pendingKeys = ['operations', 'machining', 'multiplicity', 'slidingSystem', 'sliding_system'];
const materialTypes = [null, 'ЛДСП', 'МДФ', 'Скло', 'Дзеркало', 'Постформінг', 'default'];
const directions = [null, 'along', 'across', 'none'];
const edgeTypes = ['default', 'ABS', 'PVC', 'aluminum', 'laser'];
const measures = ['rm', 'set', 'pr', 'pcs', 'шт'];
const serviceTypes = [null, 'slidingSystem', 'assembly', 'none'];
const lookup = (table, key) => Object.hasOwn(table ?? {}, key) ? table[key] : undefined;
const confirmed = mapping => mapping?.status === 'confirmed' && text(mapping.source);
const mm = value => Number.isFinite(value) ? Number(value.toFixed(3)) || 0 : value;
const mappedIndex = (array, indexes, key, create) => {
  if (!indexes.has(key)) {
    indexes.set(key, array.length);
    array.push(create());
  }
  return indexes.get(key);
};

const actions = {
  holes: 'Передайте цю присадку окремим завданням або виберіть пакет без свердління.',
  geometry: 'Узгодьте обробку з KRONAS; поки вона є в деталі, пакет у цьому форматі не формується.',
};

function frontHoles(part, issue) {
  if (!populated(part.holes)) return [];
  if (part.operationFrame !== 'panel-front-lower-left-mm' || !Array.isArray(part.holes) ||
      part.holes.some(hole => hole?.side !== 'front' || hole.vector != null || hole.z != null ||
        ![hole.x, hole.y].every(Number.isFinite))) {
    issue('присадка потребує підтвердженої локальної системи координат KRONAS', actions.holes);
    return [];
  }
  const {turns = 0, mirror = false} = part.operationOrientation ?? {};
  if (![0, 1, 2, 3].includes(turns) || typeof mirror !== 'boolean') {
    issue('невідома орієнтація присадки', actions.holes);
    return [];
  }
  if (part.holes.some(hole => !hasDrillingApproval(hole))) {
    issue('присадка потребує підтверджених параметрів і технічного джерела', actions.holes);
    return [];
  }
  const [length, height] = turns % 2 ? [part.width, part.length] : [part.length, part.width];
  return part.holes.map(({x, y, diam, depth, comment}) => {
    const point = transformPanelPoint({x, y}, length, height, {turns, mirror});
    return {x: mm(point.x), y: mm(point.y), z: null, diam: mm(diam), side: 'front',
      depth: mm(depth), vector: null, comment: comment ?? ''};
  });
}

function build(model, options = {}) {
  // `issues` are the report lines; `findings` say the same with the object and the way to fix it.
  const issues = [], findings = [];
  const report = (product, target, reason, action, field = null) => {
    issues.push(target ? `${product} / ${target}: ${reason}.` : `${product}: ${reason}.`);
    findings.push({product, target, reason, action, field});
  };
  const {project} = model;
  const glue = options.glue;
  const data = {
    schema_version: 1,
    creator: {name: 'FURNIX CAD', version: '1.0'},
    project: {
      id: project.id, name: options.name ?? project.name, locale: options.locale ?? 'uk',
      units: 'mm', currency: 'UAH', created_at: project.createdAt ?? null, updated_at: project.updatedAt ?? null,
    },
    materials: [], edges: [],
    products: [], furnitures: [], details: [],
  };
  if (options.department != null && options.department !== '') data.project.department = options.department;
  const materialIndexes = new Map(), edgeIndexes = new Map(), hardwareRows = new Map();
  for (const product of model.products) {
    data.products.push({id: product.id, name: product.name});
    for (const issue of product.issues || []) {
      issues.push(`${product.name}: ${issue}`);
      findings.push({product: product.name, target: '', reason: issue, action: 'Усуньте причину у виробі та перевірте пакет повторно.', field: null});
    }
    for (const part of product.parts) {
      const issue = (message, action = actions.geometry, field = null) => report(product.name, part.name, message, action, field);
      const key = materialKey(part.materialCode, part.thickness);
      const material = mappedIndex(data.materials, materialIndexes, key, () => {
        const catalog = model.materials.find(row => row.code === part.materialCode);
        const mapping = lookup(options.materials, key);
        const field = ['materials', key];
        if (!catalog) issue('матеріалу немає в каталозі FURNIX', 'Додайте матеріал у «Матеріали та розкрій».');
        if (catalog?.thickness != null && catalog.thickness !== 0 && catalog.thickness !== '' && catalog.thickness !== part.thickness) {
          issue('товщина каталогу суперечить деталі', 'Виправте товщину матеріалу в каталозі або деталі.');
        }
        if (!confirmed(mapping)) {
          issue('потрібне підтверджене зіставлення матеріалу з джерелом',
            'У «Зіставленні» вкажіть артикул і джерело матеріалу та позначте підтвердження.', field);
        }
        if (catalog?.grain === 'directional' && !['along', 'across'].includes(mapping?.texture_direction)) {
          issue('потрібен напрям текстури', 'У «Зіставленні» виберіть напрям текстури матеріалу.', field);
        }
        const m = {...catalog, ...mapping};
        const materialThickness = m.thickness == null || m.thickness === 0 || m.thickness === '' ? part.thickness : m.thickness;
        if (String(mapping?.article).trim() === '119026' && (mm(part.thickness) !== 18 || mm(materialThickness) !== 18)) {
          issue('артикул KRONAS 119026 має товщину 18 мм', 'Виберіть артикул для фактичної товщини деталі.', field);
        }
        if (m.double_rounding != null && (m.type !== 'Постформінг' || m.double_rounding !== 1)) {
          issue('2U доступне для матеріалу типу «Постформінг»', 'Виправте тип матеріалу або параметр заокруглення.', field);
        }
        if (populated(m.parts) || m.client_id != null) {
          issue('клієнтський матеріал потребує підтвердження', 'Узгодьте такий матеріал із KRONAS.', field);
        }
        return {
          id: key, article: mapping?.article ?? null, name: m.name ?? part.materialCode, type: m.type ?? null,
          width: mm(m.sheetWidth ?? null), height: mm(m.sheetLength ?? null), thickness: mm(materialThickness),
          texture_direction: m.texture_direction ?? (m.grain === 'none' ? 'none' : null),
          double_rounding: m.double_rounding ?? null, parts: [], client_id: null,
        };
      });
      if (part.edges != null && (!Array.isArray(part.edges) || part.edges.length !== 4 ||
          part.edges.some(value => typeof value !== 'boolean'))) issue('невідомий формат сторін крайки', 'Задайте крайки деталі заново.');
      if (part.edgeBands != null && (!Array.isArray(part.edgeBands) || part.edgeBands.some(Boolean))) {
        issue('геометрія сегментованої крайки потребує підтвердження');
      }
      const detailId = JSON.stringify([product.id, part.id]);
      if (!identifier(part.id)) issue('відсутній ID деталі', 'Створіть деталь заново.');
      const edges = Object.fromEntries(panelSides.map((side, index) => {
        const specified = lookup(part.edgeKeys, side) ?? lookup(lookup(options.partEdges, detailId), side);
        if (specified == null && !part.edges?.[index]) return [side, null];
        const edgeKey = specified ?? 'default';
        const edge = lookup(options.edges, edgeKey);
        if (!confirmed(edge)) {
          issue(`потрібне підтверджене зіставлення крайки ${side} з джерелом`,
            'У «Зіставленні» вкажіть артикул і джерело крайки та позначте підтвердження.', ['edges', edgeKey]);
        }
        const edgeIndex = mappedIndex(data.edges, edgeIndexes, edgeKey, () => ({
          id: edge?.id ?? edgeKey, article: edge?.article ?? null, name: edge?.name ?? '',
          type: edge?.type ?? null, laser: edge?.laser ?? null, width: mm(edge?.width ?? null), thickness: mm(edge?.thickness ?? null),
        }));
        return [side, edgeIndex];
      }));
      if (part.verification && part.verification !== 'VERIFIED') {
        issue('деталь має неперевірені виробничі дані', 'Звірте розміри деталі з технічним джерелом.');
      }
      if (['profile', 'shape', 'contour2d', 'sketch'].some(key => populated(part[key]))) issue('геометрія деталі потребує окремої перевірки');
      if (part.preCutting != null && (typeof part.preCutting !== 'object' ||
          Array.isArray(part.preCutting) || Object.values(part.preCutting).some(value => value != null))) {
        issue('preCutting не входить до контрольного імпорту', 'Передайте потрібне збільшення окремим завданням.');
      }
      for (const field of [...operationKeys.slice(1), ...pendingKeys]) {
        if (populated(part[field])) {
          issue(['slidingSystem', 'sliding_system'].includes(field)
            ? `${field}: імпорт розсувних систем тимчасово недоступний у KRONAS`
            : `${field}: перетворення з FURNIX ще не підтримується`);
        }
      }
      data.details.push({
        id: detailId, productId: product.id, name: part.name, detailName: part.detailName ?? null,
        count: part.count ?? 1, l: mm(part.length), h: mm(part.width), w: mm(part.thickness), material,
        isRotateTexture: part.isRotateTexture ?? false, detailDescription: part.detailDescription ?? '',
        facade: part.facade ?? null, edges,
        holes: frontHoles(part, issue), rects: [], corners: [], bevels: [], contour: [], mills: [], cutouts: [],
      });
    }
  }
  if (data.edges.length && glue) {
    data.glue = {type: glue.type, color: glue.color};
    if (glue.id != null && glue.id !== '') data.glue.id = glue.id;
  }
  for (const item of model.hardware) {
    const mapping = lookup(options.hardware, item.key);
    // The same article on several facades or cabinets is one line of the order.
    const row = identifier(item.key) ? hardwareRows.get(item.key) : undefined;
    if (row) {
      row.count = Number.isFinite(row.count) && Number.isFinite(item.count) ? row.count + item.count : null;
      continue;
    }
    if (!confirmed(mapping)) {
      issues.push(`${item.name}: потрібне підтверджене зіставлення фурнітури з джерелом.`);
      findings.push({product: 'Фурнітура', target: item.name, reason: 'потрібне підтверджене зіставлення фурнітури з джерелом',
        action: 'У «Зіставленні» вкажіть артикул постачальника та джерело й позначте підтвердження.', field: ['hardware', item.key]});
    }
    const added = {
      article: mapping?.article ?? null, name: item.name, measure: mapping?.measure ?? item.measure ?? null,
      count: item.count ?? null, service_type: mapping?.service_type ?? null,
    };
    hardwareRows.set(item.key, added);
    data.furnitures.push(added);
  }
  return {data, issues, findings};
}

export function validateKronasV1(data) {
  const errors = [];
  function require(condition, path) {
    if (!condition) errors.push(`Некоректне значення або посилання: ${path}.`);
  }
  function jsonValue(value, path) {
    if (value === null || ['string', 'boolean'].includes(typeof value) || Number.isFinite(value)) return;
    if (typeof value !== 'object') { require(false, path); return; }
    for (const [key, child] of Object.entries(value)) jsonValue(child, `${path}.${key}`);
  }
  function unique(rows, path) {
    require(rows.every(row => identifier(row.id)) && new Set(rows.map(row => row.id)).size === rows.length, path);
  }
  jsonValue(data, 'JSON');
  require(data?.schema_version === 1, 'schema_version');
  if (data?.creator !== undefined) require(text(data.creator?.name) && text(data.creator?.version), 'creator');
  const project = data?.project;
  require(identifier(project?.id) && text(project.name)
    && (project.locale === undefined || ['uk', 'ru', 'en'].includes(project.locale))
    && (project.units === undefined || project.units === 'mm')
    && (project.currency === undefined || project.currency === 'UAH'), 'project');
  for (const key of ['created_at', 'updated_at']) {
    const value = project?.[key];
    require(value == null || (text(value) && /^\d{4}-\d\d-\d\dT/.test(value) && Number.isFinite(Date.parse(value))), `project.${key}`);
  }
  if (project?.department !== undefined) require(identifier(project.department), 'project.department');
  const groups = ['materials', 'edges', 'products', 'furnitures', 'details'];
  for (const key of groups) require(Array.isArray(data?.[key]) && data[key].every(row => row && typeof row === 'object'), key);
  if (groups.some(key => !Array.isArray(data?.[key]) || data[key].some(row => !row || typeof row !== 'object'))) return errors;
  for (const key of ['materials', 'edges']) unique(data[key].filter(row => row.id !== undefined), `${key}.id`);
  for (const key of ['products', 'details']) unique(data[key], `${key}.id`);
  require(data.products.every(p => text(p.name)), 'products.name');
  require(data.details.length > 0, 'details');
  require(!Object.hasOwn(data, 'sliding_system'), 'sliding_system (відкладено)');
  if (data.glue != null || data.edges.length) {
    const glue = data.glue;
    require(glue && (glue.id == null || identifier(glue.id)) && ['PUR', 'EVA'].includes(glue.type)
      && ['transparent', 'white'].includes(glue.color), 'glue');
  }
  for (const [i, m] of data.materials.entries()) {
    require(identifier(m.article) && text(m.name) && materialTypes.includes(m.type) && directions.includes(m.texture_direction)
      && [m.width, m.height, m.thickness].every(positive), `materials[${i}]`);
    if (String(m.article).trim() === '119026') require(m.thickness === 18, `materials[${i}].thickness (119026: 18 мм)`);
    require(m.double_rounding == null || (m.type === 'Постформінг' && m.double_rounding === 1), `materials[${i}].double_rounding`);
  }
  for (const [i, edge] of data.edges.entries()) {
    require(identifier(edge.article) && text(edge.name) && edgeTypes.includes(edge.type) && typeof edge.laser === 'boolean'
      && positive(edge.width) && positive(edge.thickness), `edges[${i}]`);
  }
  for (const [i, item] of data.furnitures.entries()) {
    require(text(item.article) && text(item.name) && measures.includes(item.measure) && positive(item.count)
      && serviceTypes.includes(item.service_type), `furnitures[${i}]`);
  }
  const productIds = new Set(data.products.map(p => p.id));
  const validIndex = (index, rows) => Number.isInteger(index) && index >= 0 && index < rows.length;
  for (const [i, d] of data.details.entries()) {
    const path = `details[${i}]`;
    require(productIds.has(d.productId) && text(d.name) && [d.l, d.h, d.w].every(positive)
      && Number.isInteger(d.count) && d.count > 0 && (d.isRotateTexture === undefined || typeof d.isRotateTexture === 'boolean')
      && (d.facade == null || typeof d.facade === 'boolean') && (d.detailName == null || typeof d.detailName === 'string')
      && (d.detailDescription === undefined || typeof d.detailDescription === 'string'), path);
    require(validIndex(d.material, data.materials) && data.materials[d.material].thickness === d.w, `${path}.material`);
    for (const side of panelSides) {
      require(d.edges?.[side] === null || validIndex(d.edges?.[side], data.edges), `${path}.edges.${side}`);
      if (d.preCutting !== undefined) require(d.preCutting?.[side] === null, `${path}.preCutting.${side}`);
    }
    require(d.multiplicity == null, `${path}.multiplicity`);
    for (const field of operationKeys.slice(1)) {
      if (field !== 'corners' || d[field] !== undefined) require(Array.isArray(d[field]) && !d[field].length, `${path}.${field}`);
    }
    require(Array.isArray(d.holes), `${path}.holes`);
    for (const [j, hole] of (Array.isArray(d.holes) ? d.holes : []).entries()) {
      const radius = hole?.diam / 2;
      require(hole?.side === 'front' && hole.vector === null && hole.z === null && typeof hole.comment === 'string'
        && [hole.x, hole.y].every(Number.isFinite) && positive(hole.diam) && positive(hole.depth)
        && hole.depth <= d.w && hole.x >= radius && hole.y >= radius
        && hole.x + radius <= d.l && hole.y + radius <= d.h, `${path}.holes[${j}]`);
      require(hole && d.holes.slice(0, j).every(other => !other ||
        Math.hypot(other.x - hole.x, other.y - hole.y) >= (other.diam + hole.diam) / 2), `${path}.holes[${j}].intersection`);
    }
  }
  return errors;
}

export const kronasV1 = Object.freeze({
  supplier: 'kronas', name: 'KRONAS MASTER 3D', version: '1.0',
  capabilities: Object.freeze(['Панельні деталі', 'Крайки по сторонах', 'Фурнітура', 'Лицьові отвори з явними локальними координатами']),
  build, validate: validateKronasV1,
});
export const manufacturingSuppliers = new SupplierRegistry().register(kronasV1);
