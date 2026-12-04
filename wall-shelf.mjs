import { drillingOperation, verification } from './hardware-machining.mjs';
import { rectangularPanelFrame, panelPointToModel } from './panel-frame.mjs';

export const wallShelfRules = {
  concealed: {
    article: '1001167', name: 'Hettich Titan 1', source: {
      document: 'Hettich Special-purpose fittings', version: '13926 · 0716', locator: 'с. 22 · Titan 1 з боковим регулюванням',
      url: 'https://web.hettich.com/fileadmin/Media_Center/03_Hinges/01_Catalogues/SpezialBeschlaege_13926_0716_en.pdf#page=22',
    },
    diameter: 12, depth: 115, pocketWidth: 110, pocketHeight: 20, pocketDepth: 12, wallPitch: 54,
    minThickness: 24, maxLength: 1000, maxDepth: 300, loadPerArea: { 200: 160, 250: 100, 300: 50 },
  },
  open: {
    article: '504.564.03', name: 'IKEA SANDSHULT', source: {
      document: 'IKEA SANDSHULT', version: 'AA-2170866-4', locator: 'с. 5–12 · кріплення за фактичним кронштейном',
      url: 'https://www.ikea.com/qa/en/assembly_instructions/sandshult-bracket-white-stained-aspen__AA-2170866-4-100.pdf',
    },
  },
};

const between = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const materials = ['oak', 'white', 'graphite', 'wood', 'mdf', 'ЛДСП', 'МДФ'];
export const wallShelfBases = [
  ['unknown', 'Невідомий'], ['concrete', 'Бетон'], ['brick', 'Цегла'], ['timber', 'Деревина'], ['drywall', 'Гіпсокартон'],
];

export function validWallShelfParameters(p) {
  const setup = p?.constructionOptions?.wallShelf;
  return setup && Object.hasOwn(wallShelfRules, setup.kind) && wallShelfBases.some(([value]) => value === setup.base) &&
    between(p.width, 100, 3000) && between(p.depth, 50, 1200) && between(p.thickness, 5, 120) &&
    p.height === p.thickness && typeof p.color === 'string' && /^[a-z0-9_-]{1,40}$/.test(p.color) &&
    ['left', 'bottom'].every(key => between(setup[key], key === 'bottom' ? 0 : -100000, 100000)) &&
    ['payload', 'density', 'span', 'topFix', 'bottomFix', 'wallUpper', 'wallLower', 'pilotDiameter', 'pilotDepth']
      .every(key => setup[key] == null || between(setup[key], 0, 100000)) &&
    [p.x, p.z].every(Number.isFinite) && !p.shelves && !p.doors && !p.drawers && !p.layout && !p.construction;
}

export function calculateWallShelf(product, part, center, otherOperations = []) {
  const setup = product.parameters.constructionOptions?.wallShelf;
  if (!setup || !part) return null;
  const rule = wallShelfRules[setup.kind];
  if (!rule) return null;
  const { length, width, thickness } = part;
  const frame = rectangularPanelFrame(part, center);
  const errors = [], wallIssues = [], operations = [], wallMarks = [];
  const concealed = setup.kind === 'concealed';
  const mass = setup.density > 0 ? length * width * thickness * setup.density / 1e9 : null;
  const maxTotal = concealed && length === 1000 && rule.loadPerArea[width]
    ? length * width / 1e6 * rule.loadPerArea[width] : null;
  if (!materials.includes(part.material)) errors.push('Для матеріалу полиці потрібне підтвердження сумісності.');
  if (setup.base === 'unknown') wallIssues.push('Укажіть матеріал і стан стіни.');
  wallIssues.push('Анкери та придатність основи потрібно перевірити для цієї стіни.');
  if (mass === null) wallIssues.push('Укажіть густину матеріалу для розрахунку маси полиці.');
  if (!Number.isFinite(setup.payload)) wallIssues.push('Укажіть корисне навантаження.');
  if (maxTotal === null) wallIssues.push('Для цієї схеми немає підтвердженої межі повного навантаження.');
  else if (mass !== null && Number.isFinite(setup.payload) && mass + setup.payload > maxTotal) {
    wallIssues.push(`Маса полиці та вантажу перевищує ${maxTotal} кг для цієї схеми.`);
  }
  let holders;
  if (concealed) {
    holders = [length / 4, length * 3 / 4];
    if (thickness < rule.minThickness) errors.push('Для Titan 1 потрібна товщина полиці щонайменше 24 мм.');
    if (width <= rule.depth || width > rule.maxDepth) errors.push('Глибина полиці має бути більшою за отвір 115 мм і не перевищувати 300 мм.');
    if (length > rule.maxLength || holders[1] - holders[0] <= rule.pocketWidth) {
      errors.push('Довжина полиці або відстань між опорами поза межами схеми Titan 1.');
    }
  } else {
    const span = setup.span ?? (length === 600 ? 500 : null);
    holders = between(span, 30, length - 30) ? [(length - span) / 2, (length + span) / 2] : [];
    if (length >= 1000 && holders.length) holders.splice(1, 0, length / 2);
    if (!holders.length) errors.push('Укажіть відстань між крайніми кронштейнами. Для полиці 600 мм схема задає 500 мм.');
    if (length === 600 && span !== 500) errors.push('Для полиці 600 мм схема IKEA задає відстань 500 мм.');
    if (![200, 300].includes(width)) errors.push('SANDSHULT передбачає полицю глибиною 200 або 300 мм.');
    if (![setup.topFix, setup.bottomFix].every(value => between(value, 1, width - 1)) ||
        !between(setup.pilotDiameter, 0.1, 10) || !between(setup.pilotDepth, 0.1, thickness - 1)) {
      errors.push('Укажіть два відступи від задньої крайки за фактичним кронштейном, діаметр і глибину під обрані шурупи.');
    } else {
      const r = setup.pilotDiameter / 2;
      if (![setup.topFix, setup.bottomFix].every(value => between(value, r, width - r)) ||
          Math.abs(setup.topFix - setup.bottomFix) < setup.pilotDiameter) {
        errors.push('Отвори під шурупи перетинаються або виходять за край полиці.');
      }
    }
    if (!between(setup.wallUpper, 1, 220) || !between(setup.wallLower, 1, 220) || setup.wallUpper >= setup.wallLower) {
      wallIssues.push('Зніміть з кронштейна відступи верхньої й нижньої точок кріплення.');
    }
  }

  const make = (instance, feature, position, direction, side, face, diameter, depth, extra = {}) => drillingOperation({
    productId: product.id, partId: part.id, instance, frame, feature,
    point: panelPointToModel(frame, position), direction, side, face, diameter, depth,
    x: position[0], y: concealed ? thickness / 2 : width - position[1],
    anchor: concealed ? 'від лівого краю та низу задньої крайки' : 'від лівого краю та задньої крайки',
    article: rule.article, wallShelf: true, source: rule.source, status: verification.VALIDATED, ...extra,
  });
  for (const [index, u] of holders.entries()) {
    const instance = `${part.id}:support:${index + 1}`;
    if (concealed && u >= rule.pocketWidth / 2 && length - u >= rule.pocketWidth / 2) {
      for (const dx of [-rule.wallPitch / 2, rule.wallPitch / 2]) {
        wallMarks.push({ holder: index + 1, x: setup.left + u + dx, y: setup.bottom + thickness / 2 });
      }
      if (!errors.length) operations.push(
        make(instance, 'bore', [u, width, 0], [0, 0, 1], 'v-max', 'Задня крайка', rule.diameter, rule.depth,
          { kind: 'Поздовжнє глухе свердління' }),
        { ...make(instance, 'recess', [u, width, 0], [0, 0, 1], 'v-max', 'Задня крайка', null, rule.pocketDepth,
          { kind: 'Вибірка під пластину', length: rule.pocketWidth, height: rule.pocketHeight, radius: 10 }), type: 'routing' },
      );
    } else if (!concealed) {
      if (between(setup.wallUpper, 1, 220) && between(setup.wallLower, 1, 220) && setup.wallUpper < setup.wallLower) {
        for (const drop of [setup.wallUpper, setup.wallLower]) wallMarks.push({ holder: index + 1, x: setup.left + u, y: setup.bottom - drop });
      }
      if (!errors.length) for (const [i, offset] of [setup.topFix, setup.bottomFix].entries()) {
        operations.push(make(instance, `pilot:${i}`, [u, width - offset, -thickness / 2], [0, 1, 0], 'n-min',
          'Нижня пласть', setup.pilotDiameter, setup.pilotDepth, { kind: 'Напрямний отвір під шуруп' }));
      }
    }
  }
  if (operations.length && otherOperations.some(op => op.partId === part.id)) {
    errors.push('На полиці є інша обробка. Потрібна перевірка на перетин із цим комплектом.');
    for (const op of operations) op.status = verification.CONFLICT;
  }
  return { setup, rule, mass, maxTotal, holders, wallMarks, errors, wallIssues, operations };
}
