import {identifier, text} from './core.mjs';

export const catalogKinds = Object.freeze(['material', 'edge', 'hardware', 'cutting', 'edging', 'drilling', 'milling', 'service']);

export function normalizeCatalogCsv(rows) {
  const [header, ...entries] = rows;
  const columns = ['supplier', 'version', 'source', 'currency', 'updatedAt', 'kind', 'article', 'name', 'price', 'unit'];
  const keys = header?.map(cell => cell.trim());
  if (!keys || new Set(keys).size !== keys.length || columns.some(key => !keys.includes(key))) {
    throw new TypeError('CSV має містити колонки: ' + columns.join(', '));
  }
  const groups = new Map();
  for (const cells of entries.filter(row => row.some(cell => cell.trim()))) {
    if (cells.length !== keys.length) throw new TypeError('Кількість значень CSV суперечить заголовку.');
    const row = Object.fromEntries(keys.map((key, index) => [key, cells[index].trim()]));
    const {supplier, version, source, currency, updatedAt, kind, article, name, price, unit} = row;
    const key = JSON.stringify([supplier, version, source, currency, updatedAt, kind]);
    if (!groups.has(key)) groups.set(key, {supplier, version, source, currency, updatedAt, kind, items: []});
    groups.get(key).items.push({article, name, price: price === '' ? null : Number(price.replace(',', '.')), unit});
  }
  if (!groups.size) throw new TypeError('CSV не містить позицій.');
  return [...groups.values()].flatMap(normalizeCatalog);
}

export function normalizeCatalog({supplier, version, source, currency, updatedAt, kind, items}) {
  if (![supplier, version, source, currency, updatedAt].every(text) || !Number.isFinite(Date.parse(updatedAt))
      || !catalogKinds.includes(kind) || !Array.isArray(items)) throw new TypeError('Некоректні реквізити каталогу.');
  return items.map((item, index) => {
    if (!identifier(item?.article) || !text(item.name) || !text(item.unit)
        || !Number.isFinite(item.price) || item.price < 0) throw new TypeError(`Некоректна позиція каталогу ${index + 1}.`);
    return {
      supplier, version, source, currency, updatedAt, kind, article: String(item.article),
      name: item.name, price: item.price, unit: item.unit, furnixId: null, status: 'unmapped',
    };
  });
}
