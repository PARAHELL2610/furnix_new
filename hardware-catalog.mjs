export const hardwareKinds = {
  hinges: ['Петлі', 'Петли мебельные и комплектующие', /^(петл[ияи]|intermat|minimat)(\s|$)/iu],
  lifts: ['Підйомники', 'Подъемные механизмы', /^(подъ[её]мник[аи]?|барный)(\s|$)/iu],
  fasteners: ['Кріплення', 'Крепежная фурнитура'],
  shelfSupports: ['Кріплення для полиць', 'Крепления для полок'],
  runners: ['Механізми висування', 'Механизмы выдвижения'],
  drawerSystems: ['Системи висувних шухляд', 'Системы выдвижных ящиков'],
  pocketSystems: ['Фасади, що ховаються', null],
};

export const hardwareCatalogSources = {
  KRONAS: {label: 'Price KRONAS'},
  BLUM: {label: 'Price BLUM', path: 'tech-data/blum-selector.json', note: 'Технічний каталог ProDS 3.6.5. Ціни не вказані.'},
};

export const hardwareItemKey = item => item.article || item.configurationId || '';

const makers = {
  Blum: /\bblum\b/i, Hettich: /\bhettich\b/i, 'Häfele': /\bh[aä]fele\b/i,
  GIFF: /\bgiff\b/i, GTV: /\bgtv\b/i,
};

export function hardwareCatalogItems(items, kind, maker) {
  if (!Object.hasOwn(hardwareKinds, kind)) return [];
  const [, group, match] = hardwareKinds[kind];
  const byArticle = new Map();
  for (const item of items) {
    const key = hardwareItemKey(item);
    if (!key || !item.name || (item.kind ? item.kind !== kind : item.group !== group)) continue;
    if (!item.kind && match && !match.test(item.name)) continue;
    const brand = item.manufacturer || item.name;
    if (Object.hasOwn(makers, maker) && !makers[maker].test(brand)) continue;
    if (maker === 'Другой' && Object.values(makers).some(pattern => pattern.test(brand))) continue;
    if (!byArticle.has(key)) byArticle.set(key, item);
  }
  return [...byArticle.values()].sort((a, b) => a.name.localeCompare(b.name, 'ru') || hardwareItemKey(a).localeCompare(hardwareItemKey(b)));
}
