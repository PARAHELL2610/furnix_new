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
  const { vertices, thickness, elevation, installation } = part ?? {};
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
  return "";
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
