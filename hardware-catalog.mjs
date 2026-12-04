export const hardwareKinds = {
  hinges: ['Петли', 'Петли мебельные и комплектующие', /^(петл[ияи]|intermat|minimat)(\s|$)/iu],
  lifts: ['Подъёмники', 'Подъемные механизмы', /^(подъ[её]мник[аи]?|барный)(\s|$)/iu],
  fasteners: ['Крепёж', 'Крепежная фурнитура'],
  shelfSupports: ['Крепления для полок', 'Крепления для полок'],
  runners: ['Механизмы выдвижения', 'Механизмы выдвижения'],
  drawerSystems: ['Системы выдвижных ящиков', 'Системы выдвижных ящиков'],
  pocketSystems: ['Скрывающиеся фасады', null],
};

export const hardwareCatalogSources = {
  KRONAS: {label: 'Price KRONAS'},
  BLUM: {label: 'Price BLUM', path: 'tech-data/blum-selector.json', note: 'Технический каталог ProDS 3.6.5. Цены не указаны.'},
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
