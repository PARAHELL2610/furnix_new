import {normalizeCatalog, normalizeCatalogCsv} from './catalog.mjs';
import {findProfile, packageComposition, packageRequirements, preparePackage, versionOf} from './package.mjs';
import {manufacturingProfiles} from './profiles.mjs';

const choose = [['', 'Оберіть']];
const options = values => [...choose, ...values.map(value => [value, value])];
const mm = value => String(Math.round(value * 1000) / 1000).replace('.', ',');

export function createManufacturingPanel(document, getSource, download, parseCsvRows) {
  const root = document.createElement('section');
  root.id = 'manufacturing-panel';
  root.innerHTML = `
    <h3>Виробничий пакет</h3>
    <h4>1. Вироби для експорту</h4>
    <div id="manufacturing-products"></div>
    <h4>2. Постачальник і формат</h4>
    <label>Постачальник<select id="manufacturing-profile"></select></label>
    <label>Склад пакета<select id="manufacturing-package"></select></label>
    <div id="manufacturing-profile-info"></div>
    <h4>Постачальники й порівняння</h4>
    <details>
      <summary>Додати постачальника або налаштувати профіль</summary>
      <label>ID постачальника<input id="manufacturing-supplier-id" type="text" maxlength="80"></label>
      <label>Назва постачальника<input id="manufacturing-supplier-name" type="text" maxlength="120"></label>
      <label>Програми (через кому)<input id="manufacturing-supplier-programs" type="text"></label>
      <label>Формати прийомки (через кому)<input id="manufacturing-supplier-formats" type="text"></label>
      <label>Підтримувані операції (через кому)<input id="manufacturing-supplier-operations" type="text" placeholder="розкрій, крайка, свердління"></label>
      <label>Сопоставлення JSON<textarea id="manufacturing-supplier-mappings" rows="5">{}</textarea></label>
      <button type="button" id="manufacturing-supplier-save">Зберегти постачальника</button>
      <p id="manufacturing-supplier-status" class="note" role="status"></p>
    </details>
    <div id="manufacturing-comparison-profiles"></div>
    <button type="button" id="manufacturing-compare">Порівняти постачальників</button>
    <details id="manufacturing-mapping-block">
      <summary id="manufacturing-mapping-summary">Зіставлення матеріалів, крайки та фурнітури</summary>
      <p class="note">Артикул береться з каталогу постачальника. Позиція вважається зіставленою, коли вказано артикул, джерело й позначено підтвердження. Зіставлення діють до перезавантаження сторінки.</p>
      <div id="manufacturing-mapping"></div>
      <details>
        <summary>Додатково: зіставлення у JSON</summary>
        <textarea id="manufacturing-settings" rows="8" spellcheck="false" aria-label="Зіставлення у форматі JSON"></textarea>
        <button type="button" id="manufacturing-apply-settings">Застосувати JSON</button>
        <p id="manufacturing-settings-status" role="status"></p>
      </details>
    </details>
    <details>
      <summary>Каталоги та виробничі послуги</summary>
      <label>Імпортувати підготовлений каталог JSON або CSV<input id="manufacturing-catalog-file" type="file" accept=".json,.csv,application/json,text/csv"></label>
      <p id="manufacturing-catalog-status" role="status"></p>
      <p class="note">Імпортовані позиції доступні до кінця сесії. Артикули звіряються вручну.</p>
      <label>Артикул або назва<input id="manufacturing-catalog-search" type="search"></label>
      <ul id="manufacturing-catalog-results"></ul>
    </details>
    <h4>3. Перевірка</h4>
    <div id="manufacturing-package-summary" class="note" aria-live="polite"></div>
    <button type="button" id="manufacturing-check">Перевірити пакет</button>
    <button type="button" id="manufacturing-recheck" hidden>Перевірити повторно</button>
    <p id="manufacturing-status" role="status">Пакет ще не перевірявся.</p>
    <div id="manufacturing-findings" aria-live="polite"></div>
    <h4>4. Попередній перегляд</h4>
    <div id="manufacturing-preview"></div>
    <h4>5. Завантаження</h4>
    <div class="btns">
      <button type="button" id="manufacturing-download" disabled>Завантажити пакет</button>
      <span id="manufacturing-download-reason">Спочатку перевірте пакет.</span>
    </div>
    <fieldset>
      <legend>Діагностика</legend>
      <p class="note">Діагностичні файли призначені для звірки. Не передавайте їх у виробництво чи ЧПК.</p>
      <button type="button" id="manufacturing-diagnostic">Діагностика: JSON пакета</button>
      <button type="button" id="manufacturing-diagnostic-csv">Діагностика: CSV свердління (увесь проєкт)</button>
    </fieldset>
    <details><summary>Історія експорту за сесію</summary><ol id="manufacturing-history"></ol></details>
  `;
  const get = id => root.querySelector(`#manufacturing-${id}`);
  function element(tag, parent, content, className) {
    const node = document.createElement(tag);
    if (content !== undefined) node.textContent = content;
    if (className) node.className = className;
    parent.append(node);
    return node;
  }
  function choiceList(select, values, current) {
    select.replaceChildren();
    for (const [value, label] of values) element('option', select, label).value = value;
    select.value = current;
  }

  const excluded = new Set();
  let settings = {locale: 'uk', glue: {}, materials: {}, edges: {}, partEdges: {}, hardware: {}};
  let profileId = manufacturingProfiles[0].id;
  let packageId = manufacturingProfiles[0].packages[0].id;
  // The last check: what it was made from and what it found. Anything else makes it outdated.
  let checked = null;
  let mappingShape = null;
  const mappingFields = new Map();
  let catalog = [];

  choiceList(get('profile'), manufacturingProfiles.map(profile => [profile.id, `${profile.supplier} · ${profile.program}`]), profileId);

  const selectedIds = source => source.products.filter(product => !excluded.has(product.id)).map(product => product.id);
  function inputs(source) {
    return {
      'дані проєкту': versionOf(source),
      'вибір виробів': versionOf(selectedIds(source)),
      'профіль або склад пакета': versionOf([profileId, packageId]),
      'зіставлення': versionOf(settings),
    };
  }
  const changedSince = source => Object.entries(inputs(source))
    .filter(([name, version]) => checked.inputs[name] !== version).map(([name]) => name);

  function showProducts(source) {
    const list = get('products');
    list.replaceChildren();
    const composition = packageComposition(source, source.products.map(product => product.id));
    for (const product of composition) {
      const label = element('label', list, undefined, 'manufacturing-product');
      const box = element('input', label);
      box.type = 'checkbox';
      box.checked = !excluded.has(product.id);
      box.value = String(product.id);
      box.addEventListener('change', () => {
        if (box.checked) excluded.delete(product.id); else excluded.add(product.id);
        refresh();
      });
      element('span', label, product.name);
      element('small', label, !excluded.has(product.id)
        ? `Увійде: деталей ${product.details} (одиниць ${product.units}); фурнітура: ${product.hardware.map(item => `${item.name} × ${item.count}`).join(', ') || 'немає'}; операцій свердління у проєкті ${product.drilling}; інших операцій ${product.other}.`
        : 'Не входить у пакет.');
    }
    if (!composition.length) element('p', list, 'У проєкті немає виробів.');
  }

  function showProfile() {
    const profile = findProfile(profileId);
    get('profile').value = profile.id;
    choiceList(get('package'), profile.packages.map(item => [item.id, item.label]), packageId);
    const info = get('profile-info');
    info.replaceChildren();
    element('p', info, `Програма-отримувач: ${profile.program}. Формат: ${profile.format}, версія ${profile.version}.`);
    element('p', info, `Статус профілю: ${profile.status}`, 'manufacturing-profile-status');
    element('p', info, `Склад: ${profile.packages.find(item => item.id === packageId)?.composition}`);
    const supports = element('ul', info);
    for (const [name, value] of profile.supports) element('li', supports, `${name} — ${value}`);
    const missing = element('details', info);
    element('summary', missing, 'Чого бракує для виробничого експорту');
    const rows = element('ul', missing);
    for (const text of [...profile.missing, ...profile.drillingMissing]) element('li', rows, text);
    element('p', info, `Джерело вимог: ${profile.source}`, 'note');
  }

  function showMapping(source) {
    const requirements = packageRequirements(source, selectedIds(source));
    const shape = versionOf(requirements);
    if (shape === mappingShape) return;
    mappingShape = shape;
    mappingFields.clear();
    const host = get('mapping');
    host.replaceChildren();
    function group(field, title) {
      const box = element('fieldset', host);
      element('legend', box, title);
      mappingFields.set(JSON.stringify(field), box);
      return box;
    }
    function input(box, [section, key], prop, label, {choices, number = false, initial = ''} = {}) {
      const wrapper = element('label', box, label);
      const control = element(choices ? 'select' : 'input', wrapper);
      control.name = JSON.stringify([section, key, prop]);
      const target = () => section === 'glue' ? (settings.glue ??= {}) : ((settings[section] ??= {})[key] ??= {});
      const stored = section === 'glue' ? settings.glue?.[prop] : settings[section]?.[key]?.[prop];
      const value = stored === undefined || stored === null ? initial : String(stored);
      if (choices) choiceList(control, choices, value);
      else {
        control.type = number ? 'number' : 'text';
        if (number) control.step = 'any';
        control.value = value;
      }
      control.addEventListener(choices ? 'change' : 'input', () => {
        const raw = control.value;
        if (raw === '') delete target()[prop];
        else target()[prop] = number ? Number(raw) : prop === 'laser' ? raw === 'true' : raw;
        edited();
      });
    }
    function confirmation(box, [section, key]) {
      const wrapper = element('label', box, undefined, 'manufacturing-confirm');
      const control = element('input', wrapper);
      control.type = 'checkbox';
      control.name = JSON.stringify([section, key, 'status']);
      control.checked = settings[section]?.[key]?.status === 'confirmed';
      element('span', wrapper, 'Підтверджено за джерелом');
      control.addEventListener('change', () => {
        ((settings[section] ??= {})[key] ??= {}).status = control.checked ? 'confirmed' : 'draft';
        edited();
      });
    }
    const supplierFields = (box, field) => {
      input(box, field, 'article', 'Артикул постачальника');
      input(box, field, 'source', 'Джерело (каталог, лист, замовлення)');
    };
    for (const material of requirements.materials) {
      const field = ['materials', material.key];
      const box = group(field, `Матеріал: ${material.name} · ${mm(material.thickness)} мм`);
      supplierFields(box, field);
      input(box, field, 'type', 'Тип', {choices: options(['ЛДСП', 'МДФ', 'Скло', 'Дзеркало', 'Постформінг', 'default'])});
      input(box, field, 'double_rounding', 'Постформінг: заокруглення', {
        choices: [['', '1U або не застосовується'], ['1', '2U · двостороннє']], number: true,
      });
      input(box, field, 'sheetWidth', 'Ширина листа, мм', {number: true, initial: material.sheetWidth ?? ''});
      input(box, field, 'sheetLength', 'Довжина листа, мм', {number: true, initial: material.sheetLength ?? ''});
      if (material.grain !== 'none') input(box, field, 'texture_direction', 'Текстура відносно довжини деталі', {choices: options(['along', 'across'])});
      confirmation(box, field);
    }
    if (requirements.edged) {
      const field = ['edges', 'default'];
      const box = group(field, 'Крайка');
      supplierFields(box, field);
      input(box, field, 'name', 'Назва крайки');
      input(box, field, 'type', 'Тип', {choices: options(['default', 'ABS', 'PVC', 'aluminum', 'laser'])});
      input(box, field, 'laser', 'Лазерна', {choices: [...choose, ['false', 'Ні'], ['true', 'Так']]});
      input(box, field, 'width', 'Ширина крайки, мм', {number: true});
      input(box, field, 'thickness', 'Товщина крайки, мм', {number: true, initial: requirements.edgeThickness ?? ''});
      confirmation(box, field);
      // A value shown by default is part of the mapping, not only of the form.
      if (requirements.edgeThickness) ((settings.edges ??= {}).default ??= {}).thickness ??= requirements.edgeThickness;
      const glue = group(['glue', ''], 'Клей');
      input(glue, ['glue', ''], 'type', 'Тип клею', {choices: options(['PUR', 'EVA'])});
      input(glue, ['glue', ''], 'color', 'Колір клею', {choices: [...choose, ['transparent', 'прозорий'], ['white', 'білий']]});
    }
    for (const item of requirements.hardware) {
      const field = ['hardware', item.key];
      const box = group(field, `Фурнітура: ${item.name} · ${item.count}`);
      supplierFields(box, field);
      input(box, field, 'measure', 'Одиниця', {choices: options(['pcs', 'set', 'pr', 'rm', 'шт']), initial: item.measure ?? ''});
      confirmation(box, field);
    }
    get('settings').value = JSON.stringify(settings, null, 2);
  }

  function outdated(changes) {
    get('status').textContent = `Перевірка застаріла: змінено ${changes.join(', ')}. Натисніть «Перевірити пакет».`;
    get('findings').replaceChildren();
    get('preview').replaceChildren();
    get('download').disabled = true;
    get('download-reason').textContent = 'Перевірка та попередній перегляд застаріли — перевірте пакет повторно.';
    get('recheck').hidden = false;
    get('package-summary').textContent =
      `Застаріла перевірка. Зміни: ${changes.join(', ')}. Завантаження доступне лише після повторної перевірки актуального проєкту.`;
  }

  function refresh() {
    try {
      const source = getSource();
      showProducts(source);
      showMapping(source);
      if (checked) {
        const changes = changedSince(source);
        // Returning to the checked inputs makes that check current again.
        if (changes.length) outdated(changes);
        else showResult(checked.result);
      }
      return source;
    } catch (error) {
      checked = null;
      get('status').textContent = `Не вдалося прочитати проєкт: ${error.message}`;
      get('download').disabled = true;
      return null;
    }
  }

  function edited() {
    get('settings').value = JSON.stringify(settings, null, 2);
    if (checked) {
      const source = getSource();
      const changes = changedSince(source);
      if (changes.length) outdated(changes);
      else showResult(checked.result);
    }
  }

  function showFindings(result) {
    const host = get('findings');
    host.replaceChildren();
    for (const [level, title] of [['error', 'Помилки'], ['warning', 'Попередження']]) {
      const rows = result.findings.filter(item => item.level === level);
      if (!rows.length) continue;
      element('h5', host, `${title}: ${rows.length}`);
      const list = element('ul', host, undefined, `manufacturing-${level}`);
      for (const item of rows) {
        const entry = element('li', list);
        element('strong', entry, `${item.product}${item.target ? ` · ${item.target}` : ''}`);
        element('div', entry, `Причина: ${item.reason}.`);
        element('div', entry, `Дія: ${item.action}`);
        const box = item.field && mappingFields.get(JSON.stringify(item.field));
        if (!box) continue;
        const jump = element('button', entry, 'Перейти до поля');
        jump.type = 'button';
        jump.addEventListener('click', () => {
          get('mapping-block').open = true;
          box.scrollIntoView?.({block: 'nearest'});
          box.querySelector?.('input, select')?.focus();
        });
      }
    }
  }

  function table(parent, head, rows) {
    const node = element('table', parent);
    const header = element('tr', node);
    for (const text of head) element('th', header, text);
    for (const row of rows) {
      const line = element('tr', node);
      for (const text of row) element('td', line, String(text));
    }
  }

  function showPreview(result) {
    const host = get('preview');
    host.replaceChildren();
    const {counts} = result;
    element('p', host, `Версія даних проєкту: ${result.version}. ${result.profile.program}, ${result.packageType.label.toLowerCase()}.`);
    element('h5', host, 'Майбутні файли');
    if (!result.files.length) element('p', host, 'Файли пакета не формуються, доки є помилки. Нижче показано, що містили б перевірені дані.');
    for (const file of result.files) {
      const block = element('details', host);
      element('summary', block, `${file.name} — ${file.description}`);
      element('pre', block, file.content.replace(/^﻿/, ''));
    }
    element('h5', host, result.ready ? 'Увійде в пакет' : 'Склад вибраних даних');
    element('p', host, `Виробів ${counts.products}; деталей ${counts.details} (одиниць ${counts.units}); матеріалів ${counts.materials}; крайкованих сторін ${counts.edgedSides}.`);
    element('p', host, `Позицій фурнітури: ${counts.hardware.length}.`);
    if (counts.hardware.length) {
      table(host, ['Фурнітура', 'Кількість', 'Одиниця', 'Артикул постачальника'],
        counts.hardware.map(item => [item.name, item.count, item.measure ?? '—', item.mappedArticle ?? 'не зіставлено']));
    }
    element('p', host, `Операцій свердління в пакеті: ${counts.drillingIncluded}. Розраховано в проєкті: ${result.operations.length}` +
      `${counts.drillingByKind.length ? ` (${counts.drillingByKind.map(([kind, count]) => `${kind}: ${count}`).join('; ')})` : ''}.`);
    const block = element('details', host);
    block.open = result.notTransferred.length > 0;
    element('summary', block, `Операції, які пакет не передає: ${result.notTransferred.length}`);
    // The panel is narrow: operations are listed under the reason they share, not in a wide table.
    for (const [reason, rows] of Object.entries(Object.groupBy(result.notTransferred, row => row.reason))) {
      element('p', block, `Чому не передається: ${reason}. Операцій: ${rows.length}.`);
      const list = element('ul', block, undefined, 'manufacturing-not-transferred');
      for (const row of rows) {
        const place = Number.isFinite(row.x) ? ` · X ${mm(row.x)}; Y ${mm(row.y)}` : '';
        const size = Number.isFinite(row.diameter) ? ` · Ø${mm(row.diameter)} × ${mm(row.depth)} мм` : '';
        element('li', list, `${row.product} · ${row.part} · ${row.operation}${place}${size} · статус ${row.status}` +
          `${row.note && row.note !== reason ? ` · ${row.note}` : ''}`);
      }
    }
  }

  function showResult(result) {
    const errors = result.findings.filter(item => item.level === 'error').length;
    const source = getSource();
    const selectedNames = source.products
      .filter(product => !excluded.has(product.id))
      .map(product => product.name);
    get('recheck').hidden = true;
    get('package-summary').textContent =
      `Вироби: ${selectedNames.join(', ') || 'не вибрано'}. Постачальник: ${result.profile.supplier}. ` +
      `Програма: ${result.profile.program}. Формат: ${result.profile.format} ${result.profile.version}. ` +
      `Результат перевірки: ${result.ready ? 'локальну перевірку пройдено' : `заблоковано помилками (${errors})`}. ` +
      `Версія даних: ${result.version}.`;
    get('status').textContent = result.ready
      ? `Локальну перевірку пройдено: можна завантажити пакет для контрольного імпорту. Виробничий експорт не підтверджений. Версія даних ${result.version}.`
      : `Пакет не пройшов перевірку: помилок ${errors}. Версія даних ${result.version}.`;
    showFindings(result);
    showPreview(result);
    get('download').disabled = !result.ready;
    get('download-reason').textContent = result.ready
      ? `Файлів: ${result.files.length}. Це пакет для контрольного імпорту, а не підтверджений виробничий експорт.`
      : `Експорт недоступний. ${result.blockedReason}`;
  }

  function check() {
    try {
      const source = getSource();
      showProducts(source);
      showMapping(source);
      const result = preparePackage({source, productIds: selectedIds(source), profileId, packageId, settings});
      checked = {inputs: inputs(source), result};
      showResult(result);
      return result;
    } catch (error) {
      checked = null;
      get('status').textContent = `Перевірку не виконано: ${error.message}`;
      get('findings').replaceChildren();
      get('preview').replaceChildren();
      get('download').disabled = true;
      get('download-reason').textContent = 'Експорт недоступний: перевірку не виконано.';
      return null;
    }
  }

  const remember = (result, kind) => element('li', get('history'),
    `${new Date().toLocaleString()} · ${kind} · ${result.profile.supplier} · версія ${result.version}`);

  get('check').addEventListener('click', check);
  get('recheck').addEventListener('click', check);
  get('profile').addEventListener('change', () => {
    profileId = get('profile').value;
    packageId = findProfile(profileId).packages[0].id;
    showProfile();
    edited();
  });
  get('package').addEventListener('change', () => {
    packageId = get('package').value;
    showProfile();
    edited();
  });
  get('download').addEventListener('click', () => {
    if (!checked?.result.ready) return;
    // The project may have changed without a redraw: only the checked version leaves the editor.
    const source = getSource();
    const changes = changedSince(source);
    if (changes.length) { outdated(changes); return; }
    for (const file of checked.result.files) download(file.name, file.content, file.type);
    remember(checked.result, 'пакет для контрольного імпорту');
  });
  get('diagnostic').addEventListener('click', () => {
    const result = check();
    if (!result) return;
    download(result.diagnostic.name, result.diagnostic.content, 'application/json;charset=utf-8');
    remember(result, 'діагностика');
  });
  get('diagnostic-csv').addEventListener('click', () => document.getElementById('drill-operations-csv')?.click());
  get('apply-settings').addEventListener('click', () => {
    try {
      const value = JSON.parse(get('settings').value);
      const object = item => item && typeof item === 'object' && !Array.isArray(item);
      if (!object(value) || ['materials', 'edges', 'partEdges', 'hardware', 'glue'].some(key => value[key] != null && !object(value[key]))) {
        throw new TypeError('Потрібен об’єкт із полями materials, edges, hardware, glue.');
      }
      settings = value;
      mappingShape = null;
      get('settings-status').textContent = 'Зіставлення застосовано.';
      refresh();
    } catch (error) {
      get('settings-status').textContent = `JSON не застосовано: ${error.message}`;
    }
  });

  function showCatalog() {
    const query = get('catalog-search').value.trim().toLowerCase();
    const results = get('catalog-results');
    results.replaceChildren();
    for (const item of catalog.filter(row => `${row.article} ${row.name}`.toLowerCase().includes(query)).slice(0, 20)) {
      element('li', results, `${item.article} · ${item.name} · ${item.price} ${item.currency} / ${item.unit}`);
    }
  }
  get('catalog-search').addEventListener('input', showCatalog);
  get('catalog-file').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const contents = (await file.text()).replace(/^﻿/, '');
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

  get('supplier-save').addEventListener('click', () => {
    try {
      const list = value => get(`supplier-${value}`).value.split(',').map(item => item.trim()).filter(Boolean);
      let mappings = {};
      try { mappings = JSON.parse(get('supplier-mappings').value); } catch (error) {
        throw new Error(`JSON зіставлень має бути коректним: ${error.message}`);
      }
      const supplier = {
        id: get('supplier-id').value.trim(),
        name: get('supplier-name').value.trim(),
        programs: list('programs'),
        formats: list('formats'),
        supportedOperations: list('operations'),
        mappings,
        status: 'needs-confirmation',
      };
      if (!supplier.id || !supplier.name || !supplier.supportedOperations.length) {
        throw new Error('Укажіть ID, назву та хоча б одну підтримувану операцію.');
      }
      const key = 'furnix.suppliers.v1';
      const saved = typeof localStorage === 'undefined' ? [] : JSON.parse(localStorage.getItem(key) || '[]');
      const next = [...saved.filter(item => item.id !== supplier.id), supplier];
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, JSON.stringify(next));
      get('supplier-status').textContent = `Постачальника «${supplier.name}» збережено локально. Профіль потребує підтверджених вимог до файлів.`;
      refreshSuppliers();
    } catch (error) {
      get('supplier-status').textContent = `Не збережено: ${error.message}`;
    }
  });

  function refreshSuppliers() {
    const host = get('comparison-profiles');
    host.replaceChildren();
    const key = 'furnix.suppliers.v1';
    const suppliers = typeof localStorage === 'undefined' ? [] : JSON.parse(localStorage.getItem(key) || '[]');
    for (const profile of manufacturingProfiles) {
      const ready = profile.adapter && profile.status.includes('частково') && false;
      const row = document.createElement('label');
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.value = profile.id;
      row.textContent = ` ${profile.supplier} · ${ready ? 'готовий' : 'не готовий до виробництва'}`;
      row.append(check);
      host.append(row);
    }
    for (const supplier of suppliers) {
      const row = document.createElement('label');
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.value = supplier.id;
      row.textContent = ` ${supplier.name} · Профіль потребує перевірки вимог до файлів`;
      row.append(check);
      host.append(row);
    }
  }

  get('compare').addEventListener('click', () => {
    const source = getSource();
    const host = get('comparison-profiles');
    const selected = [...host.querySelectorAll('input:checked')];
    if (!selected.length) {
      host.insertAdjacentHTML('beforeend', '<p class="manufacturing-error">Оберіть хоча б один профіль постачальника.</p>');
      return;
    }
    host.querySelectorAll('.manufacturing-profile-result').forEach(node => node.remove());
    for (const input of selected) {
      const profile = manufacturingProfiles.find(item => item.id === input.value);
      const result = document.createElement('p');
      result.className = 'manufacturing-profile-result';
      if (profile?.adapter) {
        result.innerHTML = `<strong>${profile.supplier}</strong>: доступний контрольний пакет, але виробничий експорт не підтверджено. Причина: немає підтвердження KRONAS та перевіреного імпорту.`;
      } else {
        result.innerHTML = `<strong>${profile?.supplier || input.value}</strong>: файл недоступний. Причина: профіль не налаштований або не має перевіреної специфікації формату.`;
      }
      host.append(result);
    }
  });

  refreshSuppliers();
  showProfile();
  root.refreshManufacturing = refresh;
  // Called after every redraw of the model; a hidden tab is refreshed when it is opened.
  root.refreshIfShown = () => { if (!root.closest?.('[hidden]')) refresh(); };
  return root;
}
