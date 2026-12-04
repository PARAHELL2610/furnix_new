export const HARDWARE_TEMPLATE_STORAGE_KEY = 'furnix.hardware-templates.v1';
export const SUPPLIERS_STORAGE_KEY = 'furnix.suppliers.v1';
export const PRICES_STORAGE_KEY = 'furnix.imported-prices.v1';

export function createHardwareTemplate(product, name) {
  if (!product?.parameters?.constructionOptions) throw new Error('Виберіть корпус із налаштуванням фурнітури.');
  const hardware = structuredClone(product.parameters.constructionOptions.hardware || {});
  const hinges = structuredClone(product.parameters.constructionOptions.hinges || null);
  if (!hinges?.article && !Object.keys(hardware).length) {
    throw new Error('Вибране виріб не містить комплекту фурнітури для шаблону.');
  }
  const articles = [...new Set([hinges?.article, hinges?.plate, hinges?.plateArticle,
    hinges?.article === '71B3550' ? '173H7100' : null,
    ...Object.values(hardware).flatMap(item => [item?.article, item?.model])].filter(Boolean))];
  return {
    id: `hardware-template-${Date.now()}`,
    name: String(name || 'Шаблон фурнітури').trim(),
    manufacturer: hinges?.manufacturer || 'Не вказано',
    articles,
    hinges,
    hardware,
  };
}

export function previewHardwareTemplate(template, targetDoor, compatibilityCheck = null) {
  const compatibility = compatibilityCheck?.(template, targetDoor);
  if (compatibility && compatibility !== true) return { compatible: false, reason: String(compatibility) };
  return {
    compatible: true,
    articles: [...(template?.articles || [])],
    changes: [
      `Артикулів у комплекті: ${(template?.articles || []).length}`,
      'Застосування оновить призначення петель, планок і параметри монтажу фасаду.',
    ],
  };
}

export function applyHardwareTemplate(template, targetProduct, targetDoor, compatibilityCheck = null, applyChanges = null) {
  const preview = previewHardwareTemplate(template, targetDoor, compatibilityCheck);
  if (!preview.compatible) throw new Error(preview.reason);
  if (typeof applyChanges === 'function') applyChanges(template, targetDoor);
  return preview;
}

export function parseDelimitedText(text) {
  const raw = String(text || '').replace(/^\ufeff/, '').trim();
  if (!raw) return { headers: [], rows: [] };
  const first = raw.split(/\r?\n/, 1)[0];
  const delimiter = (first.match(/;/g)?.length || 0) > (first.match(/,/g)?.length || 0) ? ';' : ',';
  const lines = raw.split(/\r?\n/).filter(line => line.trim());
  const split = line => {
    const result = []; let value = ''; let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (quoted && line[i + 1] === '"') { value += '"'; i++; } else quoted = !quoted;
      } else if (char === delimiter && !quoted) { result.push(value.trim()); value = ''; }
      else value += char;
    }
    result.push(value.trim());
    return result;
  };
  const headers = split(lines.shift()).map((name, index) => name || `column_${index + 1}`);
  return { headers, rows: lines.map((line, index) => ({ line: index + 2, values: split(line), raw: line })) };
}

export function mapPriceRow(headers, values, mapping) {
  const get = key => {
    const header = mapping[key];
    if (!header) return null;
    const index = headers.indexOf(header);
    return index >= 0 ? values[index]?.trim() || null : null;
  };
  const priceText = get('price');
  const price = priceText === null || priceText === '' ? null : Number(priceText.replace(/\s/g, '').replace(',', '.'));
  return {
    article: get('article'),
    name: get('name'),
    category: get('category'),
    unit: get('unit'),
    price: Number.isFinite(price) ? price : null,
  };
}

export function previewPriceCsv(text, mapping = {}) {
  const parsed = parseDelimitedText(text);
  const inferred = Object.fromEntries(Object.entries({
    article: ['артикул', 'article', 'код'],
    name: ['назва', 'название', 'name'],
    category: ['категорія', 'категория', 'category', 'група'],
    unit: ['одиниця', 'одиница', 'unit'],
    price: ['ціна', 'цена', 'price'],
  }).map(([key, names]) => [key, parsed.headers.find(header =>
    names.includes(header.toLocaleLowerCase().trim())) || mapping[key] || null]));
  const effective = { ...inferred, ...mapping };
  const preview = parsed.rows.map(row => {
    const item = mapPriceRow(parsed.headers, row.values, effective);
    const errors = [];
    if (!item.article) errors.push('Рядок без артикула');
    if (!item.name) errors.push('Рядок без назви');
    if (item.price === null) errors.push('Ціна відсутня або має невірний формат');
    if (!item.unit) errors.push('Одиниця виміру не вказана');
    return { line: row.line, item, errors };
  });
  return { headers: parsed.headers, mapping: effective, preview, accepted: preview.length > 0 && preview.every(row => row.errors.length === 0),
    errors: preview.flatMap(row => row.errors.length ? [{ line: row.line, errors: row.errors }] : []) };
}

export function importPriceCsv(text, mapping, supplier, currency = 'UAH', fileDate = new Date().toISOString().slice(0, 10)) {
  const result = previewPriceCsv(text, mapping);
  if (!result.accepted) throw new Error(`Імпорт відхилено. Помилки: рядки ${result.errors.map(item => item.line).join(', ')}.`);
  return {
    supplier: String(supplier || 'Не вказано'),
    currency,
    fileDate,
    importedAt: new Date().toISOString(),
    items: result.preview.map(row => row.item),
  };
}

export function defaultSupplierProfile(overrides = {}) {
  return {
    id: 'new-supplier',
    name: 'Новий постачальник',
    programs: [],
    formats: [],
    supportedOperations: [],
    mappings: {},
    status: 'needs-confirmation',
    ...overrides,
  };
}

export function validStage4Supplier(supplier) {
  return supplier && typeof supplier.id === 'string' && supplier.id &&
    typeof supplier.name === 'string' && supplier.name &&
    Array.isArray(supplier.programs) && Array.isArray(supplier.formats) &&
    Array.isArray(supplier.supportedOperations) && supplier.supportedOperations.length;
}

// A line without an article is looked up by its full name. A partial or ambiguous name finds
// nothing, so the comparison reports a gap instead of taking another position's price.
export function findPrice(prices, article, category) {
  const wanted = String(article || '').trim().toLocaleLowerCase();
  if (!wanted) return null;
  const items = (prices?.items || []).filter(item => !category || !item.category || item.category === category);
  const same = value => String(value || '').trim().toLocaleLowerCase() === wanted;
  const exact = items.find(item => same(item.article));
  if (exact) return exact;
  const named = items.filter(item => same(item.name));
  return named.length === 1 ? named[0] : null;
}

export function compareSupplierCosts({ specification = [], suppliers = [], prices = {}, exchange = {} }) {
  const returnCurrency = 'UAH';
  const rate = (currency) => Number(exchange[currency] || (currency === returnCurrency ? 1 : 0));
  return suppliers.map(supplier => {
    const priceList = prices[supplier.id];
    const categories = {};
    const missing = [];
    let known = 0;
    for (const line of specification) {
      const item = findPrice(priceList, line.article, line.category);
      const category = line.category || 'Інше';
      categories[category] ??= { amount: 0, priced: 0, missing: 0 };
      if (!item?.price || !item?.unit) {
        missing.push({ article: line.article, name: line.name, category, reason: 'Відсутня ціна або одиниця виміру.' });
        categories[category].missing++;
        continue;
      }
      const currency = priceList?.currency || 'UAH';
      const convertedRate = rate(currency);
      if (!convertedRate) {
        missing.push({ article: line.article, name: line.name, category, reason: `Немає курсу для ${currency}.` });
        categories[category].missing++;
        continue;
      }
      const amount = Number(line.quantity) * Number(item.price) * convertedRate;
      categories[category].amount += amount;
      categories[category].priced++;
      known += amount;
    }
    const total = missing.length ? null : Math.round(known * 100) / 100;
    return {
      supplierId: supplier.id,
      supplierName: supplier.name,
      currency: returnCurrency,
      status: missing.length ? 'partial' : 'complete',
      knownAmount: Math.round(known * 100) / 100,
      total,
      categories,
      missing,
    };
  });
}
