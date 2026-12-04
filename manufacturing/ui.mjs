import {createManufacturingModel, materialKey, runManufacturingExport} from './core.mjs';
import {kronasV1, manufacturingSuppliers} from './kronas-v1.mjs';
import {normalizeCatalog, normalizeCatalogCsv} from './catalog.mjs';

const diagnosticName = 'furnix-kronas-v1-DIAGNOSTIC-NOT-FOR-PRODUCTION.json';

export function createManufacturingPanel(document, getSource, download, parseCsvRows) {
  const root = document.createElement('section');
  root.id = 'manufacturing-panel';
  root.innerHTML = `
    <h3>Виробничі інтеграції</h3>
    <p>KRONAS MASTER 3D · Universal JSON v1.0</p>
    <p id="manufacturing-status" role="status">Not configured</p>
    <details><summary>Постачальники</summary><ul id="manufacturing-capabilities"></ul></details>
    <label>Вироби для експорту<select id="manufacturing-products" multiple size="4"></select></label>
    <p class="note">За замовчуванням вибрано всі вироби. Ctrl + клік змінює вибір кількох виробів.</p>
    <details open>
      <summary>Налаштування та відповідність артикулів</summary>
      <p class="note">Зіставлення матеріалів, крайок і фурнітури діють для поточної сесії. Укажіть артикул, джерело та статус confirmed після перевірки.</p>
      <button type="button" id="manufacturing-template">Додати відсутні позиції у налаштування</button>
      <label>Налаштування KRONAS (JSON)<textarea id="manufacturing-settings" rows="9" spellcheck="false"></textarea></label>
    </details>
    <details>
      <summary>Каталоги та виробничі послуги</summary>
      <label>Імпортувати підготовлений каталог JSON або CSV<input id="manufacturing-catalog-file" type="file" accept=".json,.csv,application/json,text/csv"></label>
      <p id="manufacturing-catalog-status" role="status"></p>
      <p class="note">Імпортовані позиції доступні до кінця сесії. Артикули звіряються вручну. Технологічні правила порізки, крайкування, свердління та фрезерування потребують підтвердження KRONAS.</p>
      <label>Артикул або назва<input id="manufacturing-catalog-search" type="search"></label>
      <ul id="manufacturing-catalog-results"></ul>
    </details>
    <h3>Перевірка проєкту й експорт</h3>
    <div class="btns">
      <button type="button" id="manufacturing-check">Перевірити</button>
      <button type="button" id="manufacturing-preview">Переглянути JSON</button>
      <button type="button" id="manufacturing-download">Скачати діагностичний JSON</button>
      <button type="button" id="manufacturing-trial" disabled>Скачати JSON для контрольного імпорту</button>
    </div>
    <p class="note">Контрольний файл призначений для перевірки імпорту KRONAS. Виробнича сумісність потребує підтвердження.</p>
    <pre id="manufacturing-report" aria-live="polite"></pre>
    <pre id="manufacturing-json" hidden></pre>
    <details><summary>Історія експорту за сесію</summary><ol id="manufacturing-history"></ol></details>
  `;
  const get = id => root.querySelector(`#manufacturing-${id}`);
  const settings = get('settings'), products = get('products'), report = get('report'), preview = get('json');
  const status = get('status');
  let knownIds = new Set();
  let catalog = [];
  function addText(parent, tag, content) {
    const node = document.createElement(tag);
    node.textContent = content;
    parent.append(node);
  }
  for (const capability of kronasV1.capabilities) addText(get('capabilities'), 'li', capability);
  settings.value = JSON.stringify({locale: 'uk', glue: null, materials: {}, edges: {}, partEdges: {}, hardware: {}}, null, 2);

  function showCatalog() {
    const query = get('catalog-search').value.trim().toLowerCase();
    const results = get('catalog-results');
    results.replaceChildren();
    for (const item of catalog.filter(row => `${row.article} ${row.name}`.toLowerCase().includes(query)).slice(0, 20)) {
      addText(results, 'li', `${item.article} · ${item.name} · ${item.price} ${item.currency} / ${item.unit}`);
    }
  }
  get('catalog-search').addEventListener('input', showCatalog);
  get('catalog-file').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const contents = (await file.text()).replace(/^\uFEFF/, '');
      const rows = /\.csv$/i.test(file.name)
        ? normalizeCatalogCsv(parseCsvRows(contents))
        : normalizeCatalog(JSON.parse(contents));
      if (rows.some(row => row.supplier !== 'kronas')) throw new TypeError('Для цієї інтеграції поле supplier має бути kronas.');
      catalog = rows;
      get('catalog-status').textContent = `${catalog.length} позицій · ${file.name}`;
      showCatalog();
    } catch (error) {
      get('catalog-status').textContent = error.message;
    } finally {
      event.target.value = '';
    }
  });

  function refresh() {
    const source = getSource();
    const selected = new Set([...products.selectedOptions].map(node => node.value));
    const wereAllSelected = selected.size === knownIds.size;
    products.replaceChildren();
    for (const product of source.products) {
      const option = document.createElement('option');
      option.value = JSON.stringify(product.id);
      option.textContent = product.name;
      option.selected = selected.has(option.value) || (wereAllSelected && !knownIds.has(option.value));
      products.append(option);
    }
    knownIds = new Set([...products.options].map(node => node.value));
    return source;
  }

  function scopedModel() {
    const source = refresh();
    return createManufacturingModel(source, [...products.selectedOptions].map(node => JSON.parse(node.value)));
  }

  function readSettings() {
    const value = JSON.parse(settings.value);
    if (!value || Array.isArray(value) || typeof value !== 'object') throw new TypeError('Потрібен об’єкт налаштувань.');
    for (const key of ['materials', 'edges', 'partEdges', 'hardware', 'glue']) {
      if (value[key] != null && (Array.isArray(value[key]) || typeof value[key] !== 'object')) {
        throw new TypeError(`Потрібен об’єкт у полі ${key}.`);
      }
    }
    return value;
  }

  function inspect(showPreview = false) {
    preview.hidden = true;
    get('trial').disabled = true;
    try {
      const result = runManufacturingExport(manufacturingSuppliers, 'kronas', '1.0', scopedModel(), readSettings());
      const {data, errors} = result;
      get('trial').disabled = !result.json;
      status.textContent = result.status;
      report.textContent = [
        `Виробів ${data.products.length} · деталей ${data.details.length} · одиниць деталей ${data.details.reduce((n, d) => n + d.count, 0)}`,
        ...errors,
        'Виробничі обмеження та імпорт потребують підтвердження KRONAS.',
      ].join('\n');
      const diagnostic = {
        diagnostic: true, production_ready: false, supplier: 'kronas', errors,
        payload: data,
      };
      if (showPreview) {
        preview.textContent = JSON.stringify(diagnostic, null, 2);
        preview.hidden = false;
      }
      return {diagnostic, json: result.json};
    } catch (error) {
      status.textContent = 'Not configured';
      report.textContent = error.message;
      return null;
    }
  }

  get('template').addEventListener('click', () => {
    try {
      const model = scopedModel(), options = readSettings();
      const draft = {status: 'draft', source: '', article: ''};
      options.materials ??= {};
      options.hardware ??= {};
      options.edges ??= {};
      for (const product of model.products) for (const part of product.parts) {
        const material = model.materials.find(row => row.code === part.materialCode);
        options.materials[materialKey(part.materialCode, part.thickness)] ??= {
          ...draft, name: material?.name ?? part.materialCode, thickness: part.thickness,
          sheetWidth: material?.sheetWidth ?? null, sheetLength: material?.sheetLength ?? null,
          texture_direction: material?.grain === 'none' ? 'none' : null,
        };
        if (part.edges?.some?.(Boolean)) options.edges.default ??= {
          ...draft, name: '', type: '', width: null, thickness: null, laser: false,
        };
      }
      for (const item of model.hardware) options.hardware[item.key] ??= {...draft, name: item.name, measure: item.measure ?? null};
      settings.value = JSON.stringify(options, null, 2);
      inspect();
    } catch (error) {
      report.textContent = error.message;
    }
  });
  function invalidate() {
    status.textContent = 'Development';
    get('trial').disabled = true;
    preview.hidden = true;
    report.textContent = '';
  }
  settings.addEventListener('input', invalidate);
  products.addEventListener('change', invalidate);
  get('check').addEventListener('click', () => inspect());
  get('preview').addEventListener('click', () => inspect(true));
  get('download').addEventListener('click', () => {
    const result = inspect();
    if (!result) return;
    const {diagnostic} = result;
    download(diagnosticName, JSON.stringify(diagnostic, null, 2), 'application/json;charset=utf-8');
    addText(get('history'), 'li', `${new Date().toLocaleString()} · ${diagnostic.payload.project.name} · діагностика`);
  });
  get('trial').addEventListener('click', () => {
    const result = inspect();
    if (!result?.json) return;
    download('furnix-kronas-v1-CONTROL-IMPORT-TEST.json', result.json, 'application/json;charset=utf-8');
    addText(get('history'), 'li', `${new Date().toLocaleString()} · ${result.diagnostic.payload.project.name} · контрольний імпорт`);
  });
  root.refreshManufacturing = refresh;
  return root;
}
