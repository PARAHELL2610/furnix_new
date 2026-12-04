import { drillingOperation, hasDrillingApproval, verification } from './hardware-machining.mjs';
import { rectangularPanelFrame, modelPointToPanel } from './panel-frame.mjs';
import { partLabel } from './part-labels.mjs';

export const shelfSupport = Object.freeze({
  article: '282.24.710', supplierArticle: '63435', manufacturer: 'Häfele',
  diameter: 5, pinLength: 8, seatAboveAxis: 1, seatReach: 14, maxLoad: 50, quantity: 4,
  source: {
    document: 'Häfele Ixconnect SH-W-5065', version: '2026-12-02', locator: '282.24.710 · dimd-00649144',
    url: 'https://www.haefele.at/de/produkt/bodentraeger-haefele-ixconnect-sh-w-5065-zum-einstecken-in-bohrloch-5-mm-zinkdruckguss/P-00861940/',
    drawing: 'https://www.haefele.at/prod-live/static/WFS/Haefele-HAU-Site/-/Haefele/de_AT/pim/images/default/dimd-00649144.jpg',
  },
});

const epsilon = 1e-6;
const close = (a, b) => Math.abs(a - b) <= epsilon;
const substrate = part => ['ЛДСП', 'wood', 'МДФ', 'mdf'].includes(part.material);
const within = (value, min, max) => value >= min - epsilon && value <= max + epsilon;
const sameEntry = (a, b) => a.partId === b.partId && a.side === b.side &&
  a.local?.length === 3 && a.axis?.length === 3 &&
  a.local.every((value, i) => close(value, b.local[i])) && a.axis.every((value, i) => close(value, b.axis[i]));

// Parallel face bores use cylindrical overlap. Edge bores use a conservative bounding check.
export function drillingVolumesIntersect(a, b) {
  if (a.partId !== b.partId || ![b.local, b.axis].every(v => v?.length === 3 && v.every(Number.isFinite)) ||
      !(b.diameter > 0 && b.depth > 0)) return false;
  const radius = (a.diameter + b.diameter) / 2;
  const interval = (op, i) => {
    const start = op.local[i], end = start + op.axis[i] * op.depth;
    const pad = op.diameter / 2 * Math.sqrt(Math.max(0, 1 - op.axis[i] ** 2));
    return [Math.min(start, end) - pad, Math.max(start, end) + pad];
  };
  const overlap = i => {
    const [amin, amax] = interval(a, i), [bmin, bmax] = interval(b, i);
    return Math.min(amax, bmax) - Math.max(amin, bmin) >= -epsilon;
  };
  if (close(Math.abs(b.axis[2]), 1)) {
    return overlap(2) && Math.hypot(a.local[0] - b.local[0], a.local[1] - b.local[1]) < radius - epsilon;
  }
  return [0, 1, 2].every(overlap);
}

export function calculateShelfInstallation(product, parts, getCenter, existing = []) {
  const configuration = product.parameters.constructionOptions?.shelfSupports || {};
  const entries = [], operations = [], reused = [];
  const article = shelfSupport.article;
  for (const shelf of parts.filter(part => Object.hasOwn(configuration, part.id))) {
    const settings = configuration[shelf.id] || {};
    const entry = { shelf, settings, operations: [], reasons: [], supports: [], article: null };
    entries.push(entry);
    if (settings.kind === 'fixed') {
      if (!product.connections?.some(joint => [joint.partA, joint.partB].includes(shelf.id))) {
        entry.reasons.push('Додайте з’єднання для нерухомої полиці у властивостях виробу.');
      }
      continue;
    }
    if (!substrate(shelf) || shelf.orientation !== 'horizontal' || !(shelf.thickness > 0)) {
      entry.reasons.push('Для цього матеріалу або типу полиці сумісність не підтверджено.');
      continue;
    }
    const center = getCenter(shelf);
    const y = center[1] - shelf.thickness / 2 - shelfSupport.seatAboveAxis;
    const radius = shelfSupport.diameter / 2;
    for (const sign of [-1, 1]) {
      const edge = center[0] + sign * shelf.length / 2;
      const candidates = parts.filter(panel => panel.orientation === 'vertical').map(panel => {
        const mid = getCenter(panel);
        const face = mid[0] - sign * panel.thickness / 2;
        return { panel, mid, face, sign, gap: (face - edge) * sign };
      }).filter(({ panel, mid, gap }) => within(gap, 0, shelfSupport.seatReach - epsilon) &&
        within(y, mid[1] - panel.length / 2 + radius, mid[1] + panel.length / 2 - radius) &&
        Math.min(mid[2] + panel.width / 2, center[2] + shelf.width / 2) >
          Math.max(mid[2] - panel.width / 2, center[2] - shelf.width / 2));
      if (candidates.length !== 1) {
        entry.reasons.push(`Не визначено однозначну ${sign < 0 ? 'ліву' : 'праву'} опорну панель.`);
        continue;
      }
      const support = candidates[0];
      entry.supports.push(support);
      if (!substrate(support.panel) || support.panel.thickness <= shelfSupport.pinLength) {
        entry.reasons.push(`${partLabel(support.panel.name)}: матеріал або товщина опори не підходять для глухого отвору під штифт 8 мм.`);
      }
    }
    if (entry.reasons.length) continue;
    const { front, rear, depth, load } = settings;
    if (Number.isFinite(load) && (load <= 0 || load > shelfSupport.maxLoad)) {
      entry.reasons.push('Навантаження має бути більше 0 і не перевищувати 50 кг разом із полицею.');
      continue;
    }
    entry.article = article;
    if (!Number.isFinite(load)) entry.reasons.push('Укажіть повне рівномірно розподілене навантаження разом із полицею, кг.');
    if (![front, rear].every(Number.isFinite)) entry.reasons.push('Укажіть передній і задній відступи від крайок полиці.');
    else if (front < radius || rear < radius || shelf.width - front - rear < shelfSupport.diameter) {
      entry.reasons.push('Відступи не залишають місця для двох окремих отворів у межах глибини полиці.');
    }
    if (!Number.isFinite(depth) || depth < shelfSupport.pinLength) entry.reasons.push('Укажіть технологічну глибину свердління, щонайменше 8 мм.');
    if (entry.reasons.length) continue;

    const planned = [];
    for (const { panel, mid, face, sign } of entry.supports) {
      const frame = rectangularPanelFrame(panel, mid);
      for (const [position, z] of [['front', center[2] + shelf.width / 2 - front], ['rear', center[2] - shelf.width / 2 + rear]]) {
        const point = [face, y, z];
        const [, v] = modelPointToPanel(frame, point);
        if (!within(v, radius, frame.width - radius) || depth >= frame.thickness - epsilon) {
          entry.reasons.push(`${partLabel(panel.name)}: отвір виходить за край деталі або проходить плиту наскрізь.`);
          continue;
        }
        planned.push(drillingOperation({
          productId: product.id, partId: panel.id, instance: shelf.id, feature: `${sign}:${position}`,
          shelfIds: [shelf.id], partName: panel.name, article, frame, point, direction: [sign, 0, 0],
          side: sign < 0 ? 'n-max' : 'n-min',
          face: sign < 0 ? 'права пласть (до секції)' : 'ліва пласть (до секції)',
          x: frame.width - v, y: y - mid[1] + frame.length / 2,
          anchor: 'від передньої та нижньої крайок опори',
          diameter: shelfSupport.diameter, depth, kind: 'Полицетримач', source: shelfSupport.source,
          projectParameters: { front, rear, depth, load },
          status: verification.VALIDATED,
        }));
      }
    }
    if (entry.reasons.length) continue;
    for (const op of planned) {
      const exact = candidate => sameEntry(candidate, op) && close(candidate.depth, op.depth) && close(candidate.diameter, op.diameter);
      const shared = operations.find(exact) || reused.find(exact);
      const prior = existing.find(candidate => candidate.type === 'drilling' && exact(candidate) && hasDrillingApproval(candidate));
      if (shared) {
        shared.shelfIds.push(shelf.id);
        entry.operations.push(shared);
      } else if (prior && !existing.some(other => other !== prior && drillingVolumesIntersect(op, other))) {
        const use = { ...op, id: prior.id, reused: true };
        reused.push(use);
        entry.operations.push(use);
      } else {
        operations.push(op);
        entry.operations.push(op);
      }
    }
  }
  const markConflict = op => {
    op.status = verification.CONFLICT;
    op.reason = `${partLabel(op.partName)}: перетин або несумісний дубль з іншим отвором.`;
  };
  operations.forEach((op, index) => {
    if (existing.some(other => drillingVolumesIntersect(op, other))) markConflict(op);
    for (const other of operations.slice(index + 1)) {
      if (!drillingVolumesIntersect(op, other)) continue;
      markConflict(op);
      markConflict(other);
    }
  });
  for (const entry of entries) {
    const reasons = entry.operations.map(op => op.reason).filter(Boolean);
    entry.reasons.push(...new Set(reasons));
  }
  const usable = entries.filter(entry => entry.article && !entry.reasons.length);
  const quantity = new Set(usable.flatMap(entry => entry.operations.map(op => op.id))).size;
  const components = quantity ? [{
    id: `${product.id}:shelf-support:${article}`, article, manufacturer: shelfSupport.manufacturer, hand: 'none', unit: 'pcs', quantity,
    name: `Полицетримач ${shelfSupport.manufacturer} ${article}`,
  }] : [];
  return { entries, operations, reused, components };
}
