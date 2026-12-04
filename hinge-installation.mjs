import { rectangularPanelFrame, panelPointToModel } from './panel-frame.mjs';
import { close } from './geometry-precision.mjs';
import { drillingOperation, verification } from './hardware-machining.mjs';

// Novyj-korpus.bxf2 (2.3), ID00104/105/107/112; PDF pp. 3–4, 7, 10, 12.
const reference = {
  id: 'Blum BXF 2.3 · Novyj-korpus · 2026-12-04',
  hinge: '71B3550', plate: '173H7100', plateSpacing: 0, cupDiameter: 35,
  armCover: '70.1503.BP',
  positions: [80, 797, 1514], frontGap: 1.5, overlay: 15, edgeGap: 3, cupEdgeDistance: 4,
};
const bxf = {document:'Novyj-korpus.bxf2',version:'BXF 2.3',
  sha256:'ccebd89fe3caef6f78de26670b4df9b33b02dd2ef754464e99f07973dac3f7ee'};
const platePilot = {
  diameter: 2.5, depth: 3, frontOffset: 37, pitch: 32,
  source: {
    document:'Підтвердження Blum Україна', version:'2026-12-04',
    locator:'Кріплення планок на саморізах, Ø2,5 × 3 мм',
  },
  corroboration:{...bxf, locator:'ID00008 через ID00014 / ID00019'},
  discrepancy: {
    document:'Novyj-korpus.pdf', locator:'стор. 7 і 10, артикул на стор. 3',
    depth:11.5, reason:'Причина розбіжності з BXF2 відкрита.',
  },
};

export const blumReferenceCatalog = {
  format:'furnix.hardware-catalog', version:1,
  items:[
    { manufacturer:'Blum',article:reference.hinge,category:'hinge',status:verification.VALIDATED,
      source:{...bxf,locator:'ID08884623 / ID00005'}, geometry:{openingDegrees:110,cupDiameter:reference.cupDiameter},
      compatible:[reference.plate,reference.armCover], installation:{mounting:'overlay',material:'ЛДСП',thicknessMm:18},
      rules:[reference.id] },
    { manufacturer:'Blum',article:reference.plate,category:'mounting-plate',status:verification.VALIDATED,
      source:platePilot.source, geometry:{spacingMm:reference.plateSpacing, pilot:platePilot},
      compatible:[reference.hinge],
      installation:{material:'ЛДСП',thicknessMm:18, fixing:'screw-on', screwDiametersMm:[3.5, 4], screwLengthMm:null},
      rules:[reference.id] },
    { manufacturer:'Blum',article:reference.armCover,category:'accessory',status:verification.DOCUMENTED,
      source:{...bxf,locator:'ID03445333'},compatible:[reference.hinge] },
  ],
};
const matches = (actual, expected) => actual.length === expected.length &&
  actual.every((value, i) => close(value, expected[i], 0.000001));
const round = value => Math.round(value * 1000) / 1000;
const mm = value => String(round(value)).replace('.', ',');

// Limits of this preview. The overlay of a straight hinge on a 0 mm plate is TB + 11 mm.
export const hingeLimits = Object.freeze({
  cupDepth: 13, doorThickness: [16, 26], cupEdgeDistance: [3, 7], overlayMinusTb: 11,
  referenceThickness: 18, minSpacing: 48, defaultCount: 3, endOffset: 80,
});
export const hingeReference = Object.freeze({
  id: reference.id, hinge: reference.hinge, plate: reference.plate, armCover: reference.armCover,
  cupEdgeDistance: reference.cupEdgeDistance, cupDiameter: reference.cupDiameter, frontGap: reference.frontGap,
});
const sidePanelNames = { left: 'Боковина левая', right: 'Боковина правая' };

export const isDoorPanel = part => part?.orientation === 'front' && /^Фасад \d+$/.test(part.name);

export function defaultHingePositions(doorLength, count = hingeLimits.defaultCount) {
  const { endOffset } = hingeLimits;
  if (count === 1) return [endOffset];
  return Array.from({ length: count }, (_, i) =>
    Math.round((endOffset + i * (doorLength - 2 * endOffset) / (count - 1)) * 10) / 10);
}

export function hingeFrontGap(parameters) {
  const choice = parameters.constructionOptions?.hinges;
  return choice?.installation?.rule === reference.id && choice.article === reference.hinge &&
    choice.mounting === 'overlay' ? reference.frontGap : 2;
}

// How far the door covers the cabinet side on the given hinge side, taken from the model.
function measurePair(door, side, hingeSide, getCenter) {
  const sign = hingeSide === 'right' ? 1 : -1;
  const doorCenter = getCenter(door), sideCenter = getCenter(side);
  const overlay = round(sign * (doorCenter[0] + sign * door.width / 2 - (sideCenter[0] - sign * side.thickness / 2)));
  return {
    sign, doorCenter, sideCenter, overlay,
    frontGap: round(doorCenter[2] - door.thickness / 2 - (sideCenter[2] + side.width / 2)),
    bottomOffset: round(doorCenter[1] - door.length / 2 - (sideCenter[1] - side.length / 2)),
  };
}

export function facadeOverlays(door, panels, getCenter) {
  return Object.fromEntries(['left', 'right'].map(hingeSide => {
    const side = panels.find(part => part.name === sidePanelNames[hingeSide]);
    return [hingeSide, side ? measurePair(door, side, hingeSide, getCenter).overlay : null];
  }));
}

const overlayRange = () => hingeLimits.cupEdgeDistance.map(value => value + hingeLimits.overlayMinusTb);
const overlayFits = overlay => overlay !== null && overlay >= overlayRange()[0] && overlay <= overlayRange()[1];

export function suggestedHingeSide(door, panels, getCenter) {
  const overlays = facadeOverlays(door, panels, getCenter);
  return ['left', 'right'].find(side => overlayFits(overlays[side])) ?? 'left';
}

// Why this facade cannot take the hinge at all, or null.
function pairReason(door, side, hingeSide, positions, getCenter) {
  if (!isDoorPanel(door)) return 'Призначений фасад відсутній у моделі.';
  if (door.thickness <= hingeLimits.cupDepth) {
    return `Товщина фасаду ${mm(door.thickness)} мм не більша за глибину чашки ${hingeLimits.cupDepth} мм: глухий отвір Ø35 неможливий.`;
  }
  const [thin, thick] = hingeLimits.doorThickness;
  if (door.thickness < thin || door.thickness > thick) {
    return `Товщина фасаду ${mm(door.thickness)} мм поза межами ${thin}–${thick} мм, для яких працює розрахунок.`;
  }
  if (!['ЛДСП', 'wood'].includes(door.material)) return `Непідтримуваний матеріал фасаду «${door.material}»: потрібна ЛДСП або дерево.`;
  if (side?.orientation !== 'vertical') return 'На вибраній стороні немає боковини для відповідної планки.';
  if (side.material !== 'ЛДСП') return `Непідтримуваний матеріал боковини «${side.material}»: потрібна ЛДСП.`;
  const { overlay, frontGap } = measurePair(door, side, hingeSide, getCenter);
  if (!overlayFits(overlay)) {
    const [from, to] = overlayRange();
    return `Розташування панелей не відповідає накладній петлі: накладання на ${hingeSide === 'right' ? 'праву' : 'ліву'} боковину ${mm(overlay)} мм, а з планкою 0 мм можливе ${from}–${to} мм. Перевірте сторону відкривання.`;
  }
  if (!close(frontGap, reference.frontGap, 0.000001)) {
    return `Зазор між фасадом і передньою площиною боковини ${mm(frontGap)} мм, а правило задане для ${mm(reference.frontGap)} мм. Скиньте ручну правку положення фасаду або боковини.`;
  }
  const sorted = [...positions].sort((a, b) => a - b);
  const overlap = sorted.findIndex((value, i) => i > 0 && value - sorted[i - 1] < hingeLimits.minSpacing);
  if (overlap > 0) return `Петлі на висотах ${mm(sorted[overlap - 1])} і ${mm(sorted[overlap])} мм перекриваються: між центрами потрібно не менше ${hingeLimits.minSpacing} мм.`;
  return null;
}

const validPositions = positions => Array.isArray(positions) && positions.length >= 1 && positions.length <= 10 &&
  positions.every(Number.isFinite);

export function calculateHingeInstallation(product, panels, getCenter) {
  const choice = product.parameters?.constructionOptions?.hinges;
  const assignment = choice?.installation;
  const blocked = reason => ({ reason, status: 'blocked', operations: [], rejected: [], instances: [], components: [], pairs: [] });
  if (!assignment) return blocked('Петлі не призначені на пари фасад–боковина.');
  const cupEdgeDistance = assignment.cupEdgeDistance ?? reference.cupEdgeDistance;
  const list = Array.isArray(assignment.pairs) ? assignment.pairs : [];
  const [minTb, maxTb] = hingeLimits.cupEdgeDistance;
  if (assignment.rule !== reference.id || choice.mounting !== 'overlay' || choice.article !== reference.hinge ||
      assignment.hinge !== reference.hinge || assignment.plate !== reference.plate || assignment.material !== 'ЛДСП' ||
      !matches([assignment.plateSpacing, assignment.frontGap], [reference.plateSpacing, reference.frontGap]) ||
      !list.length || !list.every(pair => ['left', 'right'].includes(pair?.side) && validPositions(pair.positions)) ||
      new Set(list.map(pair => pair.doorId)).size !== list.length) {
    return blocked('Призначення петель не відповідає правилу еталона Blum.');
  }
  if (choice.quantity !== list.reduce((count, pair) => count + pair.positions.length, 0)) {
    return blocked('Кількість петель у каталожному виборі не збігається з призначенням на фасади.');
  }
  if (!Number.isFinite(cupEdgeDistance) || cupEdgeDistance < minTb || cupEdgeDistance > maxTb) {
    return blocked(`Відступ чашки TB має бути від ${minTb} до ${maxTb} мм.`);
  }
  const instances = [], operations = [], rejected = [], pairs = [], components = [];
  for (const pair of list) {
    const door = panels.find(panel => panel.id === pair.doorId);
    const side = panels.find(panel => panel.id === pair.sideId);
    const right = pair.side === 'right';
    const report = { side: pair.side, doorId: pair.doorId, sideId: pair.sideId, positions: [...pair.positions],
      reason: pairReason(door, side, pair.side, pair.positions, getCenter), missing: [], warnings: [], rejected: [],
      operationCount: 0, model: null };
    pairs.push(report);
    if (door && side) {
      const articles = [assignment.hinge, assignment.plate];
      if (pair.armCover === reference.armCover) articles.push(reference.armCover);
      components.push(...articles.map(article => ({
        id: `${product.id}:${pair.doorId}:${article}`, article, manufacturer: 'Blum', hand: 'none', unit: 'pcs',
        quantity: pair.positions.length, doorId: pair.doorId, sideId: pair.sideId, side: pair.side,
      })));
    }
    if (report.reason) {
      report.status = 'blocked';
      continue;
    }
    const { sign, doorCenter, sideCenter, overlay, frontGap, bottomOffset } = measurePair(door, side, pair.side, getCenter);
    report.model = { overlay, frontGap, bottomOffset, doorThickness: door.thickness, sideThickness: side.thickness,
      doorLength: door.length, doorWidth: door.width, sideLength: side.length, sideWidth: side.width };
    const thickness = hingeLimits.referenceThickness;
    const cupPilots = close(door.thickness, thickness, 0.000001);
    const platePilots = close(side.thickness, thickness, 0.000001);
    if (!cupPilots) report.missing.push(`Отвори кріплення чашки (по 2 на петлю): схема BXF2 звірена лише для фасаду ${thickness} мм.`);
    if (!platePilots) report.missing.push(`Отвори під планку ${assignment.plate} (по 2 на петлю): глибина ${platePilot.depth} мм підтверджена лише для боковини ЛДСП ${thickness} мм.`);
    const expectedOverlay = cupEdgeDistance + hingeLimits.overlayMinusTb;
    const overlayAgrees = close(overlay, expectedOverlay, 0.000001);
    if (!overlayAgrees) report.warnings.push(`За TB ${mm(cupEdgeDistance)} мм накладання має бути ${mm(expectedOverlay)} мм, а в моделі ${mm(overlay)} мм.`);
    const doorFrame = rectangularPanelFrame(door, doorCenter);
    const sideFrame = rectangularPanelFrame(side, sideCenter);
    const doorPoint = (x, y) => panelPointToModel(doorFrame, [y, right ? x : door.width - x, -door.thickness / 2]);
    const sidePoint = (x, y) => panelPointToModel(sideFrame, [y, side.width - x, -sign * side.thickness / 2]);
    const cupX = cupEdgeDistance + reference.cupDiameter / 2;
    for (const height of pair.positions) {
      const plateY = height + bottomOffset;
      const id = `${door.id}:hinge:${height}`;
      const add = (panel, anchor, point, x, y, diameter, depth, kind, feature) => {
        const isDoor = panel === door;
        const direction = isDoor ? [0, 0, 1] : [sign, 0, 0];
        const operation = drillingOperation({
          productId:product.id, partId:panel.id, instance:id, feature, face:'внутрішня',
          side:isDoor || right ? 'n-min' : 'n-max',
          frame:isDoor ? doorFrame : sideFrame, anchor, point:point(x, y), direction, x, y, diameter, depth, kind,
          rule:reference.id, article:isDoor ? assignment.hinge : assignment.plate,
          source:isDoor ? {...bxf,locator:feature === 'cup' ? 'ID00006' : 'ID00008 через ID00005'} : platePilot.source,
          status:isDoor && !overlayAgrees ? verification.UNVERIFIED : verification.VALIDATED,
          ...(isDoor ? {} : { discrepancy: platePilot.discrepancy }),
        });
        const radius = diameter / 2;
        const inside = x - radius >= 0 && x + radius <= panel.width && y - radius >= 0 && y + radius <= panel.length;
        if (inside && depth < panel.thickness) {
          operations.push(operation);
          report.operationCount++;
          return true;
        }
        const entry = { ...operation, status:verification.UNVERIFIED, reason: inside
          ? `Глибина ${mm(depth)} мм не менша за товщину деталі ${mm(panel.thickness)} мм.`
          : `Отвір Ø${mm(diameter)} з центром X ${mm(x)}, Y ${mm(y)} мм виходить за межі деталі ${mm(panel.width)} × ${mm(panel.length)} мм.` };
        rejected.push(entry);
        report.rejected.push(entry);
        return false;
      };
      const doorAnchor = `від ${right ? 'правої' : 'лівої'} петлевої крайки / знизу`;
      const sideAnchor = 'від передньої крайки / знизу';
      const cupFits = add(door, doorAnchor, doorPoint, cupX, height, reference.cupDiameter, hingeLimits.cupDepth, 'чашка', 'cup');
      if (cupFits) instances.push({ id, doorId: door.id, sideId: side.id, hingeSide: pair.side,
        cup: doorPoint(cupX, height), plate: sidePoint(platePilot.frontOffset, plateY) });
      for (const direction of [-1, 1]) {
        if (cupPilots) add(door, doorAnchor, doorPoint, cupX + 9.5, height + direction * 22.5, 2.5, 3, 'кріплення чашки', `cup-pilot:${direction}`);
        if (platePilots) add(side, sideAnchor, sidePoint, platePilot.frontOffset, plateY + direction * platePilot.pitch / 2,
          platePilot.diameter, platePilot.depth, 'кріплення планки', `plate-pilot:${direction}`);
      }
    }
    report.status = report.missing.length || report.rejected.length ? 'incomplete' : report.warnings.length ? 'check' : 'complete';
  }
  const statuses = pairs.map(pair => pair.status);
  const status = statuses.every(value => value === 'blocked') ? 'blocked'
    : statuses.some(value => value === 'blocked' || value === 'incomplete') ? 'incomplete'
      : statuses.includes('check') ? 'check' : 'complete';
  const reason = status === 'blocked' ? [...new Set(pairs.map(pair => pair.reason))].join(' ') : undefined;
  return { reason, status, instances, operations, rejected, components, pairs };
}

// Everything about the assignment that the drilling list must say besides the valid holes.
export function hingeProblems(installation, partName) {
  return installation.pairs.flatMap(pair => {
    const label = partName(pair.doorId);
    return [
      ...(pair.reason ? [`${label}: ${pair.reason}`] : []),
      ...pair.missing.map(text => `${label}: неповна присадка. ${text}`),
      ...pair.rejected.map(op => `${partName(op.partId)}: ${op.kind} не включено. ${op.reason}`),
      ...pair.warnings.map(text => `${label}: ${text}`),
    ];
  });
}

const assignmentWith = (choice, pairs, cupEdgeDistance) => ({
  ...choice, manufacturer: 'Blum', article: reference.hinge, mounting: 'overlay',
  quantity: pairs.reduce((count, pair) => count + pair.positions.length, 0),
  installation: {
    rule: reference.id, hinge: reference.hinge, plate: reference.plate, plateSpacing: reference.plateSpacing,
    material: 'ЛДСП', frontGap: reference.frontGap, edgeGap: reference.edgeGap, overlay: reference.overlay,
    cupEdgeDistance, pairs,
  },
});

// Assigns or replaces the hinges of one facade. `partsFor` builds the panels for changed parameters,
// because the assignment itself sets the gap between the facade and the carcass.
export function assignFacadeHinges(product, partsFor, getCenter, doorId, { side, positions, cupEdgeDistance } = {}) {
  const current = product.parameters.constructionOptions?.hinges || {};
  const previous = current.installation?.rule === reference.id ? current.installation : null;
  const setback = cupEdgeDistance ?? previous?.cupEdgeDistance ?? reference.cupEdgeDistance;
  const [minTb, maxTb] = hingeLimits.cupEdgeDistance;
  if (!Number.isFinite(setback) || setback < minTb || setback > maxTb) throw new Error(`Відступ чашки TB має бути від ${minTb} до ${maxTb} мм.`);
  const foreign = ['article', 'configurationId', 'model', 'variant', 'supplier'];
  const choice = current.article === reference.hinge ? current
    : Object.fromEntries(Object.entries(current).filter(([key]) => !foreign.includes(key)));
  const probe = { ...choice, article: reference.hinge, mounting: 'overlay', installation: { rule: reference.id } };
  const panels = partsFor({ ...product.parameters,
    constructionOptions: { ...product.parameters.constructionOptions, hinges: probe } });
  const door = panels.find(part => part.id === doorId);
  if (!isDoorPanel(door)) throw new Error('Виберіть фасад-двері.');
  const hingeSide = side ?? suggestedHingeSide(door, panels, getCenter);
  const sidePanel = panels.find(part => part.name === sidePanelNames[hingeSide]);
  const old = previous?.pairs.find(pair => pair.doorId === doorId);
  const heights = positions ?? old?.positions ?? defaultHingePositions(door.length);
  if (!validPositions(heights)) throw new Error('Задайте від 1 до 10 висот петель числами.');
  const sorted = [...heights].sort((a, b) => a - b);
  const reason = pairReason(door, sidePanel, hingeSide, sorted, getCenter);
  if (reason) throw new Error(reason);
  const pair = { side: hingeSide, doorId, sideId: sidePanel.id, positions: sorted,
    ...(old?.armCover ? { armCover: old.armCover } : {}) };
  const order = new Map(panels.map((part, index) => [part.id, index]));
  const pairs = [...(previous?.pairs || []).filter(item => item.doorId !== doorId), pair]
    .sort((a, b) => (order.get(a.doorId) ?? 0) - (order.get(b.doorId) ?? 0));
  const clash = pairs.find(item => item.doorId !== doorId && item.sideId === pair.sideId &&
    item.positions.some(height => sorted.some(own => Math.abs(own - height) < hingeLimits.minSpacing)));
  if (clash) throw new Error('На цій боковині вже стоять планки іншого фасаду на тих самих висотах.');
  return assignmentWith(choice, pairs, setback);
}

// Without a position the whole facade loses its hinges. Returns undefined when nothing stays assigned.
export function removeFacadeHinges(choice, doorId, position) {
  const installation = choice?.installation;
  if (!installation) return choice;
  const pairs = installation.pairs.flatMap(pair => {
    if (pair.doorId !== doorId) return [pair];
    const positions = position === undefined ? [] : pair.positions.filter(value => value !== position);
    return positions.length ? [{ ...pair, positions }] : [];
  });
  return pairs.length ? assignmentWith(choice, pairs, installation.cupEdgeDistance ?? reference.cupEdgeDistance) : undefined;
}

// The two outer facades of a two-door cabinet at once, three hinges each.
export function assignReferenceHinges(product, partsFor, getCenter) {
  const choice = product.parameters.constructionOptions?.hinges;
  if (choice?.article !== reference.hinge || choice.mounting !== 'overlay' || product.parameters.doors !== 2) {
    throw new Error('Для цієї дії потрібні накладні петлі 71B3550 і корпус із двома фасадами.');
  }
  let current = product;
  for (const [name, side] of [['Фасад 1', 'left'], ['Фасад 2', 'right']]) {
    const door = partsFor(current.parameters).find(part => part.name === name);
    if (!door) throw new Error('Не знайдена пара фасад–боковина для присадки Blum.');
    const hinges = assignFacadeHinges(current, partsFor, getCenter, door.id,
      { side, positions: defaultHingePositions(door.length) });
    current = { ...current, parameters: { ...current.parameters,
      constructionOptions: { ...current.parameters.constructionOptions, hinges } } };
  }
  return current.parameters.constructionOptions.hinges;
}

export function withHingeArmCover(hinges, side, enabled) {
  return { ...hinges, installation: { ...hinges.installation, pairs: hinges.installation.pairs.map(pair =>
    pair.side === side ? { ...pair, armCover: enabled ? reference.armCover : undefined } : pair,
  ) } };
}
