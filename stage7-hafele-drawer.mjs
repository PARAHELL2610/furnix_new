import {calculateDrawer} from './drawer-calculator.js';
import {calculateHafele} from './hafele-free-space.js';

export const STAGE7_DRAWER_SERIES = Object.freeze({
  id: 'giff-prime-clip-3d',
  name: 'GIFF PRIME Clip 3D',
  source: 'Excel P3:W39; prices/kronas/04.json',
  status: 'selection-and-dimensions-confirmed',
});

export function evaluateStage7Drawer({mode='external', widthMm, depthMm, heightMm, thicknessMm, facadeThicknessMm} = {}) {
  const result = calculateDrawer({mode, widthMm, depthMm, heightMm, thicknessMm, facadeThicknessMm});
  if (result.status === 'calculated') {
    return {
      ...result,
      status: 'matched',
      series: STAGE7_DRAWER_SERIES,
      articles: result.slides.map(slide => ({
        article: slide.article,
        name: slide.catalogMatch?.name || 'GIFF PRIME Clip 3D',
        quantity: 1,
        unit: 'компл.',
        source: slide.catalogMatch?.file || STAGE7_DRAWER_SERIES.source,
      })),
      drillingStatus: 'not-available',
      drillingNote: 'Точне креслення присадки GIFF PRIME у проєкті не завантажене; отвори не створюються.',
    };
  }
  return {
    ...result,
    status: result.status === 'invalid' ? 'invalid' : 'no-match',
    series: STAGE7_DRAWER_SERIES,
    articles: [],
    drillingStatus: 'not-available',
  };
}

export function createStage7DrawerSelection(product, result) {
  if (!product?.id || result.status !== 'matched') throw new Error('Шухляда не пройшла підбір. Попереднє призначення залишено.');
  return {
    id: `drawer-selection-${Date.now()}`,
    productId: product.id,
    series: STAGE7_DRAWER_SERIES.id,
    seriesName: STAGE7_DRAWER_SERIES.name,
    articles: structuredClone(result.articles),
    parts: structuredClone(result.parts),
    nominalLengthMm: result.lengthMm,
    source: STAGE7_DRAWER_SERIES.source,
    drillingStatus: 'not-available',
  };
}

export const STAGE7_LIFT = Object.freeze({
  series: '1.11',
  model: 'D',
  article: '372.27.502',
  sourceFile: 'free-space-instruction 25.pdf',
  sourcePage: 2,
});

export function evaluateStage7Lift({cabinetHeightMm, cabinetWidthMm, innerDepthMm, selectionMassKg, facadeThicknessMm, topThicknessMm} = {}) {
  const result = calculateHafele({
    series: '1.11',
    cabinetHeightMm,
    cabinetWidthMm,
    innerDepthMm,
    selectionMassKg,
    color: 'lightGrey',
  });
  if (result.status !== 'matched') return {...result, stage7: STAGE7_LIFT};
  const model = result.candidates.find(candidate => candidate.model === 'D');
  if (!model) return {
    ...result,
    status: 'no-match',
    errorCode: 'model-d-not-in-range',
    errorText: 'Для цих параметрів модель D Häfele Free Space 1.11 не входить у таблицю.',
  };
  const table = {16:117,18:110,19:107,22:96,24:90,26:83,28:76};
  const dimension = Number(topThicknessMm) === 16 && Object.hasOwn(table, String(facadeThicknessMm))
    ? table[String(facadeThicknessMm)]
    : null;
  return {
    ...result,
    status: 'matched',
    stage7: STAGE7_LIFT,
    selected: {
      model: 'D',
      article: STAGE7_LIFT.article,
      quantity: 1,
      unit: 'позиція',
      sourceFile: STAGE7_LIFT.sourceFile,
      sourcePage: STAGE7_LIFT.sourcePage,
      xMm: dimension,
    },
    drillingStatus: 'not-available',
    drillingNote: 'Монтажні отвори корпусу не створюються: у проєкті немає повного креслення Häfele Free Space 1.11 D.',
  };
}
