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
const eligible = p => [p.width, p.height, p.depth, p.thickness, p.doors].every(Number.isFinite) &&
  matches([p.width, p.height, p.depth, p.thickness, p.doors], [1200, 1600, 600, 18, 2]);

export function hingeFrontGap(parameters) {
  const choice = parameters.constructionOptions?.hinges;
  return choice?.installation?.rule === reference.id && choice.article === reference.hinge &&
    choice.mounting === 'overlay' && eligible(parameters)
    ? reference.frontGap : 2;
}

export function assignReferenceHinges(product, panels) {
  const choice = product.parameters.constructionOptions?.hinges;
  if (choice?.article !== reference.hinge || choice.mounting !== 'overlay' || !eligible(product.parameters)) {
    throw new Error('Для цієї присадки потрібні накладні петлі 71B3550 і шафа 1200 × 1600 × 600 мм із двома фасадами та плитою 18 мм.');
  }
  const previousPairs = Array.isArray(choice.installation?.pairs) ? choice.installation.pairs : [];
  const pairs = ['left', 'right'].map((side, index) => {
    const door = panels.find(part => part.name === `Фасад ${index + 1}`);
    const panel = panels.find(part => part.name === (index === 0 ? 'Боковина левая' : 'Боковина правая'));
    if (!door || !panel) throw new Error('Не знайдена пара фасад–боковина для присадки Blum.');
    const previous = previousPairs.find(pair => pair?.doorId === door.id && pair.sideId === panel.id);
    return { side, doorId: door.id, sideId: panel.id, positions: [...reference.positions],
      ...(previous?.armCover === reference.armCover ? { armCover: reference.armCover } : {}) };
  });
  return {
    ...choice, quantity: pairs.reduce((count, pair) => count + pair.positions.length, 0),
    installation: {
      rule: reference.id, hinge: reference.hinge, plate: reference.plate, plateSpacing: reference.plateSpacing,
      material: 'ЛДСП', frontGap: reference.frontGap, edgeGap: reference.edgeGap, overlay: reference.overlay,
      cupEdgeDistance: reference.cupEdgeDistance, pairs,
    },
  };
}

export function calculateHingeInstallation(product, panels, getCenter) {
  const choice = product.parameters?.constructionOptions?.hinges;
  const assignment = choice?.installation;
  const blocked = reason => ({ reason, operations: [], instances: [], components: [] });
  if (!assignment) return blocked('Петлі не призначені на пари фасад–боковина.');
  const p = product.parameters;
  const cupEdgeDistance = assignment.cupEdgeDistance ?? reference.cupEdgeDistance;
  if (!eligible(p) || assignment.rule !== reference.id || choice.mounting !== 'overlay' ||
      choice.article !== reference.hinge || assignment.hinge !== reference.hinge || assignment.plate !== reference.plate ||
      assignment.material !== 'ЛДСП' || choice.quantity !== 2 * reference.positions.length ||
      !Array.isArray(assignment.pairs) || assignment.pairs.length !== 2 ||
      !assignment.pairs.every((pair, index) => pair?.side === ['left', 'right'][index]) ||
      !matches([assignment.plateSpacing, assignment.frontGap, assignment.edgeGap, assignment.overlay, cupEdgeDistance],
        [reference.plateSpacing, reference.frontGap, reference.edgeGap, reference.overlay, reference.cupEdgeDistance])) {
    return blocked('Призначення або розміри шафи виходять за область еталона Blum.');
  }
  const instances = [], operations = [];
  for (const pair of assignment.pairs) {
    if (!Array.isArray(pair.positions) ||
        !matches(pair.positions, reference.positions)) return blocked('Позиції петель виходять за область еталона Blum.');
    const door = panels.find(panel => panel.id === pair.doorId);
    const side = panels.find(panel => panel.id === pair.sideId);
    const right = pair.side === 'right';
    const sign = right ? 1 : -1;
    if (door?.orientation !== 'front' || side?.orientation !== 'vertical' ||
        ![assignment.material, 'wood'].includes(door.material) || side.material !== assignment.material ||
        !matches([door.length, door.width, door.thickness], [1594, 595.5, 18]) ||
        !matches([side.length, side.width, side.thickness], [1600, 600, 18])) {
      return blocked('Пара фасад–боковина відсутня або її розміри чи матеріал відрізняються від еталона.');
    }
    const doorCenter = getCenter(door), sideCenter = getCenter(side);
    // The exported side is 597 mm deep. FURNIX extends its rear edge by 3 mm;
    // the front plane and the interior surface used by the mounting pattern coincide.
    const doorEdge = doorCenter[0] + sign * door.width / 2;
    const sideInner = sideCenter[0] - sign * side.thickness / 2;
    const bottomOffset = doorCenter[1] - door.length / 2 - (sideCenter[1] - side.length / 2);
    if (!matches([sideCenter[0], sideCenter[1], sideCenter[2], bottomOffset,
      doorCenter[2] - door.thickness / 2 - (sideCenter[2] + side.width / 2),
      sign * (doorEdge - sideInner)], [sign * 591, 800, 0, assignment.edgeGap, assignment.frontGap, assignment.overlay])) {
      return blocked('Розташування панелей, накладання або зазор відрізняються від еталона Blum.');
    }
    const doorFrame = rectangularPanelFrame(door, doorCenter);
    const sideFrame = rectangularPanelFrame(side, sideCenter);
    const doorPoint = (x, y) => panelPointToModel(doorFrame, [y, right ? x : door.width - x, -door.thickness / 2]);
    const sidePoint = (x, y) => panelPointToModel(sideFrame, [y, side.width - x, -sign * side.thickness / 2]);
    const cupX = cupEdgeDistance + reference.cupDiameter / 2;
    for (const height of pair.positions) {
      const plateY = height + bottomOffset;
      const id = `${door.id}:hinge:${height}`;
      const cup = doorPoint(cupX, height), plate = sidePoint(platePilot.frontOffset, plateY);
      instances.push({ id, doorId: door.id, sideId: side.id, hingeSide: pair.side, cup, plate });
      const add = (partId, anchor, point, x, y, diameter, depth, kind, feature) => {
        const isDoor = partId === door.id;
        const direction = isDoor ? [0, 0, 1] : [sign, 0, 0];
        operations.push(drillingOperation({
          productId:product.id, partId, instance:id, feature, face:'внутрішня',
          side:isDoor || right ? 'n-min' : 'n-max',
          frame:isDoor ? doorFrame : sideFrame, anchor, point:point(x, y), direction, x, y, diameter, depth, kind,
          rule:reference.id, article:isDoor ? assignment.hinge : assignment.plate,
          source:isDoor ? {...bxf,locator:feature === 'cup' ? 'ID00006' : 'ID00008 через ID00005'} : platePilot.source,
          status:verification.VALIDATED,
        }));
      };
      const doorAnchor = `від ${right ? 'правої' : 'лівої'} петлевої крайки / знизу`;
      const sideAnchor = 'від передньої крайки / знизу';
      add(door.id, doorAnchor, doorPoint, cupX, height, reference.cupDiameter, 13, 'чашка', 'cup');
      for (const direction of [-1, 1]) {
        add(door.id, doorAnchor, doorPoint, cupX + 9.5, height + direction * 22.5, 2.5, 3, 'кріплення чашки', `cup-pilot:${direction}`);
        add(side.id, sideAnchor, sidePoint, platePilot.frontOffset, plateY + direction * platePilot.pitch / 2,
          platePilot.diameter, platePilot.depth, 'кріплення планки', `plate-pilot:${direction}`);
      }
    }
  }
  const components = assignment.pairs.flatMap(pair => {
    const articles = [assignment.hinge, assignment.plate];
    if (pair.armCover === reference.armCover) articles.push(reference.armCover);
    return articles.map(article => ({
      id: `${product.id}:${pair.doorId}:${article}`, article, manufacturer: 'Blum', hand: 'none', unit: 'pcs',
      quantity: pair.positions.length, doorId: pair.doorId, sideId: pair.sideId, side: pair.side,
    }));
  });
  return { instances, operations, components };
}

export function withHingeArmCover(hinges, side, enabled) {
  return { ...hinges, installation: { ...hinges.installation, pairs: hinges.installation.pairs.map(pair =>
    pair.side === side ? { ...pair, armCover: enabled ? reference.armCover : undefined } : pair,
  ) } };
}
