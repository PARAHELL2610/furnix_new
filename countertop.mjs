const maxCoordinate = 20000;
const maxVertices = 100;
const minThickness = 1;
const maxThickness = 200;
const tolerance = 1e-7;

const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1];
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const side = (a, b, p) => Math.abs(cross(a, b, p)) <= tolerance ? 0 : Math.sign(cross(a, b, p));
const within = (value, a, b) => value >= Math.min(a, b) && value <= Math.max(a, b);
const onSegment = (p, a, b) => within(p[0], a[0], b[0]) && within(p[1], a[1], b[1]);

function intersects(a, b, c, d) {
  const [ac, ad, ca, cb] = [side(a, b, c), side(a, b, d), side(c, d, a), side(c, d, b)];
  return (ac * ad < 0 && ca * cb < 0) ||
    (ac === 0 && onSegment(c, a, b)) || (ad === 0 && onSegment(d, a, b)) ||
    (ca === 0 && onSegment(a, c, d)) || (cb === 0 && onSegment(b, c, d));
}

export function countertopDimensions(vertices) {
  const xs = vertices.map(([x]) => x);
  const zs = vertices.map(([, z]) => z);
  const origin = vertices[0];
  const signedDoubleArea = vertices.reduce((sum, point, index) =>
    sum + cross(origin, point, vertices[(index + 1) % vertices.length]), 0);
  return {
    width: Math.max(...xs) - Math.min(...xs),
    depth: Math.max(...zs) - Math.min(...zs),
    area: Math.abs(signedDoubleArea) / 2,
  };
}

export function countertopCutoutArea(cutout) {
  if (cutout?.type === 'polygon' && Array.isArray(cutout.vertices) && cutout.vertices.length >= 3) {
    return countertopDimensions(cutout.vertices).area;
  }
  const width = Number(cutout?.width);
  const depth = Number(cutout?.depth);
  return Number.isFinite(width) && Number.isFinite(depth) ? Math.max(0, width * depth) : 0;
}

export function countertopCutoutVertices(cutout) {
  if (cutout.type === 'polygon') return cutout.vertices;
  const { x, z, width, depth } = cutout;
  return [[x,z],[x+width,z],[x+width,z+depth],[x,z+depth]];
}

export function countertopNetArea(vertices, cutouts = []) {
  const gross = countertopDimensions(vertices).area;
  const cut = (Array.isArray(cutouts) ? cutouts : []).reduce((sum, cutout) => sum + countertopCutoutArea(cutout), 0);
  return Math.max(0, gross - cut);
}

export function countertopNetDimensions(vertices, cutouts = []) {
  const outer = countertopDimensions(vertices);
  return {...outer, area: countertopNetArea(vertices, cutouts), grossArea: outer.area,
    cutoutArea: (Array.isArray(cutouts) ? cutouts : []).reduce((sum, cutout) => sum + countertopCutoutArea(cutout), 0)};
}

export function countertopMass(part, material) {
  const net = countertopNetDimensions(part?.vertices || [], part?.cutouts || []);
  const thicknessMm = Number(part?.thickness);
  if (!Number.isFinite(thicknessMm) || thicknessMm <= 0) {
    return {status:'missing', message:'Немає даних для розрахунку маси', netAreaM2:net.area / 1_000_000};
  }
  const table = material?.massPerM2ByThickness;
  const direct = table?.[String(thicknessMm)] ?? table?.[thicknessMm];
  if (Number.isFinite(Number(direct)) && Number(direct) > 0) {
    const massKg = net.area / 1_000_000 * Number(direct);
    return {status:'ok', massKg, netAreaM2:net.area / 1_000_000, thicknessMm,
      unit:'kg', source:material.massPerM2Source || material.source || 'Паспортний вес на м²',
      method:'mass-per-m2', estimateWithoutEdgeProcessing:!part?.edgeAssignments || !Object.keys(part.edgeAssignments).length};
  }
  const density = Number(material?.densityKgM3 ?? material?.density);
  if (Number.isFinite(density) && density > 0) {
    const massKg = net.area / 1_000_000 * (thicknessMm / 1000) * density;
    return {status:'ok', massKg, netAreaM2:net.area / 1_000_000, thicknessMm,
      unit:'kg', densityKgM3:density, source:material?.densitySource || material?.source || 'Щільність матеріалу',
      method:'density-volume', estimateWithoutEdgeProcessing:!part?.edgeAssignments || !Object.keys(part.edgeAssignments).length};
  }
  return {status:'missing', message:'Немає даних для розрахунку маси', netAreaM2:net.area / 1_000_000, thicknessMm};
}

// Elevation is the last accepted level; a failed constraint never moves the slab.
export function countertopPlacement(part, cabinets) {
  const elevation = part?.elevation ?? 0;
  if (part?.installation?.mode !== 'supports') return { elevation, warning: '' };
  const available = new Map(cabinets.map(cabinet => [cabinet.id, cabinet]));
  const supports = part.installation.supports;
  const missing = supports.filter(ref => !available.has(ref.productId));
  if (missing.length) {
    return { elevation, warning: `Опори відсутні: ${missing.map(ref => ref.name).join(', ')}.` };
  }
  const levels = supports.map(ref => available.get(ref.productId));
  const unavailable = levels.filter(cabinet => !Number.isFinite(cabinet.top) || cabinet.top < 0 || cabinet.top > maxCoordinate);
  if (unavailable.length) {
    return { elevation, warning: `Немає допустимої верхньої площини: ${unavailable.map(cabinet => cabinet.name).join(', ')}.` };
  }
  const top = levels[0]?.top;
  if (levels.some(cabinet => Math.abs(cabinet.top - top) > tolerance)) {
    const format = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 3 });
    const heights = levels.map(cabinet => `${cabinet.name} — ${format.format(cabinet.top)} мм`);
    return { elevation, warning: `Опори на різних рівнях: ${heights.join(', ')}.` };
  }
  return { elevation: top ?? elevation, warning: '' };
}

export function countertopError(part) {
  const { vertices, thickness, elevation, installation, cutouts } = part ?? {};
  if (!Array.isArray(vertices) || vertices.length < 3 || vertices.length > maxVertices) {
    return `Замкнений контур має містити від 3 до ${maxVertices} вершин.`;
  }
  if (!vertices.every(point => Array.isArray(point) && point.length === 2 &&
      point.every(value => Number.isFinite(value) && Math.abs(value) <= maxCoordinate))) {
    return `Координати X і Z мають бути в межах ±${maxCoordinate} мм.`;
  }
  if (!Number.isFinite(thickness) || thickness < minThickness || thickness > maxThickness) {
    return `Товщина має бути від ${minThickness} до ${maxThickness} мм.`;
  }
  if (!Number.isFinite(elevation) || elevation < 0 || elevation > maxCoordinate) {
    return `Висота нижньої площини має бути від 0 до ${maxCoordinate} мм.`;
  }
  if (installation !== undefined && installation?.mode !== 'manual') {
    const supports = installation?.supports;
    if (installation?.mode !== 'supports' || !Array.isArray(supports) || !supports.length ||
        !supports.every(ref => ref && (ref.productId === null || typeof ref.productId === 'string' && ref.productId) &&
          typeof ref.name === 'string' && ref.name.trim() && ref.name.length <= 80)) {
      return 'Виберіть хоча б одну шафу як опору.';
    }
    const ids = supports.map(ref => ref.productId).filter(Boolean);
    if (new Set(ids).size !== ids.length) return 'Кожну шафу можна вибрати як опору один раз.';
  }
  const { length } = vertices;
  for (let i = 0; i < length; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % length];
    if (samePoint(a, b)) return `Ребро ${i + 1} має нульову довжину.`;
  }
  // Test crossings before area so a bow-tie with cancelling signed areas is reported as a crossing.
  for (let i = 0; i < length; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % length];
    for (let j = i + 2; j < length; j++) {
      if (i === 0 && j === length - 1) continue;
      if (intersects(a, b, vertices[j], vertices[(j + 1) % length])) {
        return `Ребра ${i + 1} і ${j + 1} перетинаються або торкаються.`;
      }
    }
  }
  if (countertopDimensions(vertices).area <= tolerance) return "Площа контуру має бути більшою за нуль.";
  for (let i = 0; i < length; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % length];
    const c = vertices[(i + 2) % length];
    if (side(a, b, c) === 0 && (onSegment(c, a, b) || onSegment(a, b, c))) {
      return `Сусідні ребра біля вершини ${(i + 1) % length + 1} накладаються.`;
    }
  }
  const edges = part.edgeAssignments;
  if (edges !== undefined && (!edges || typeof edges !== 'object' || Array.isArray(edges) ||
      Object.entries(edges).some(([edge, profile]) => !/^(?:edge-[1-9]\d*|0|[1-9]\d*)$/.test(edge) ||
        typeof profile !== 'string' || !/^[a-z0-9-]+$/.test(profile)))) {
    return 'Некоректні призначення обробки торців.';
  }
  return countertopCutoutError(vertices, cutouts);
}

export function parseCountertopVertices(text) {
  return text.trim().split(/\r?\n/).filter(line => line.trim()).map((line, index) => {
    const coordinates = line.trim().split(/\s+/);
    if (coordinates.length !== 2 || !coordinates.every(value => /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(value))) {
      throw new Error(`Рядок ${index + 1}: введіть X і Z через пробіл.`);
    }
    return coordinates.map(value => Number(value.replace(",", ".")));
  });
}

export function pointInPolygon(point, polygon) {
  if (!Array.isArray(polygon) || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0], zi = polygon[i][1];
    const xj = polygon[j][0], zj = polygon[j][1];
    const intersect = ((zi > point[1]) !== (zj > point[1])) &&
      (point[0] < (xj - xi) * (point[1] - zi) / ((zj - zi) || tolerance) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

export function countertopCutoutError(vertices, cutouts) {
  if (cutouts === undefined) return '';
  if (!Array.isArray(cutouts) || cutouts.length > maxVertices) return 'Некоректний список вирізів.';
  const boundariesMeet = (a, b) => a.some((point, index) => b.some((other, next) =>
    intersects(point, a[(index + 1) % a.length], other, b[(next + 1) % b.length])));
  const ids = new Set();
  const holes = [];
  for (let i = 0; i < cutouts.length; i++) {
    const cutout = cutouts[i];
    if (!cutout || typeof cutout.id !== 'string' || !cutout.id) return `Виріз ${i + 1}: не задано стабільний ID.`;
    if (ids.has(cutout.id)) return `Виріз ${i + 1}: ID повторюється.`;
    ids.add(cutout.id);
    if (cutout.type === 'rectangle') {
      const { width, depth, x, z } = cutout;
      if (![width, depth, x, z].every(Number.isFinite) || width <= tolerance || depth <= tolerance) {
        return `Виріз ${i + 1}: задайте ширину, глибину та положення додатними числами.`;
      }
    } else if (cutout.type !== 'polygon') {
      return `Виріз ${i + 1}: невідомий тип вирізу.`;
    }
    const hole = countertopCutoutVertices(cutout);
    const error = countertopError({vertices:hole, thickness:1, elevation:0});
    if (error) return `Виріз ${i + 1}: ${error}`;
    if (hole.some(point => !pointInPolygon(point, vertices)) || boundariesMeet(hole, vertices)) {
      return `Виріз ${i + 1} має бути повністю всередині контуру, без дотику до ребер.`;
    }
    const collision = holes.findIndex(other => boundariesMeet(hole, other) ||
      pointInPolygon(hole[0], other) || pointInPolygon(other[0], hole));
    if (collision !== -1) return `Вирізи ${collision + 1} і ${i + 1} перетинаються або торкаються.`;
    holes.push(hole);
  }
  return '';
}

export function countertopEdgeSegments(vertices) {
  if (!Array.isArray(vertices) || vertices.length < 2) return [];
  return vertices.map((point, index) => {
    const next = vertices[(index + 1) % vertices.length];
    const length = Math.hypot(next[0] - point[0], next[1] - point[1]);
    return {id:`edge-${index+1}`, index, from:index, to:(index+1)%vertices.length,
      fromPoint:point, toPoint:next, lengthMm:length};
  });
}

export function countertopEdgeLengths(vertices, edgeAssignments = {}) {
  const segments = countertopEdgeSegments(vertices);
  const total = {};
  for (const segment of segments) {
    const profileId = edgeAssignments[String(segment.index)] ?? edgeAssignments[segment.id] ?? null;
    const key = profileId || 'none';
    total[key] = (total[key] || 0) + segment.lengthMm;
  }
  const perimeter = segments.reduce((sum, segment) => sum + segment.lengthMm, 0);
  return {perimeterMm:perimeter, processedMm:perimeter-(total.none||0),
    byProfile:Object.fromEntries(Object.entries(total).filter(([key])=>key!=='none').map(([key,value])=>[key,value]))};
}
