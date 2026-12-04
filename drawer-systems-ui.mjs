import {mountDrawerCalculator} from './drawer-calculator-ui.js';
import {calculateMerivoboxPilot, MERIVOBOX_PILOT} from './merivobox-pilot.mjs';
import {evaluateStage7Drawer} from './stage7-hafele-drawer.mjs';

export function mountDrawerSystems(host, api = {}) {
  host.innerHTML = `
    <div class="lift-card" id="drawer-project-context">
      <h2>Підбір для вибраного корпусу</h2>
      <p id="drawer-section-dimensions" class="lift-unverified" role="status"></p>
    </div>
    <div class="lift-card">
      <label>Система шухляди<select id="drawer-system">
        <option value="clip">GIFF PRIME Clip 3D</option>
        <option value="merivobox">BLUM MERIVOBOX N · пілот</option>
      </select></label>
    </div>
    <div id="drawer-clip"></div>
    <section class="lift-card" id="drawer-merivobox" hidden>
      <h1>BLUM MERIVOBOX N</h1>
      <p>BLUMOTION, 40 кг, зовнішній фасад із накладанням ${MERIVOBOX_PILOT.overlayMm} мм з кожного боку, напрямні ${MERIVOBOX_PILOT.nominalLengthMm} мм, задня стінка з плити 16 мм.</p>
      <div class="lift-grid">
        <label>Внутрішня ширина прорізу, мм<input name="widthMm" type="number" step="any" value="564"></label>
        <label>Внутрішня глибина прорізу, мм<input name="depthMm" type="number" step="any" value="500"></label>
        <label>Внутрішня висота прорізу, мм<input name="openingHeightMm" type="number" step="any" value="166"></label>
      </div>
      <div class="lift-result" role="status" id="merivobox-result"></div>
      <p>Попередній розрахунок за ${MERIVOBOX_PILOT.sourceVersion}, ${MERIVOBOX_PILOT.applicationId}. Для комплектації, присадки та виробничого експорту потрібна звірка з контрольним вивантаженням ProDS.</p>
    </section>
    <div class="lift-card">
      <div id="drawer-selection-preview" class="lift-result" role="status"></div>
      <button type="button" id="drawer-selection-apply">Застосувати комплект до корпусу</button>
      <button type="button" id="drawer-selection-remove">Видалити комплект шухляди</button>
    </div>`;
  const clip = host.querySelector('#drawer-clip');
  const pilot = host.querySelector('#drawer-merivobox');
  const results = pilot.querySelector('#merivobox-result');
  const system = host.querySelector('#drawer-system');
  const fields = {
    widthMm: 'Ширина', depthMm: 'Глибина', openingHeightMm: 'Висота',
  };
  mountDrawerCalculator(clip);
  function renderPilot() {
    const measurements = Object.fromEntries(Object.keys(fields).map(key =>
      [key, pilot.querySelector(`[name="${key}"]`).valueAsNumber]));
    const result = calculateMerivoboxPilot(measurements);
    if (result.status === 'invalid') {
      results.textContent = result.issues.map(([key, [min, max]]) =>
        `${fields[key]} прорізу: допустимий діапазон ${min}–${max} мм.`).join(' ');
      return;
    }
    results.innerHTML = `<p>Номінал напрямних — ${result.nominalLengthMm} мм.</p>
      <div class="lift-table-wrap"><table><thead><tr><th>Деталь</th><th>Ширина, мм</th><th>Глибина / висота, мм</th><th>Товщина, мм</th></tr></thead>
      <tbody>${result.parts.map(part => `<tr><td>${part.name}</td><td>${part.widthMm}</td><td>${part.secondDimensionMm}</td><td>${part.thicknessMm}</td></tr>`).join('')}</tbody></table></div>`;
  }
  const context = host.querySelector('#drawer-section-dimensions');
  const preview = host.querySelector('#drawer-selection-preview');
  const apply = host.querySelector('#drawer-selection-apply');
  const remove = host.querySelector('#drawer-selection-remove');
  let latest = null;

  function selectedProduct() {
    return api.getSelectedProduct?.() || null;
  }
  function renderContext() {
    const product = selectedProduct();
    if (!product) {
      context.textContent = 'Виберіть корпус у дереві проєкту.';
      return;
    }
    const parameters = product.parameters || {};
    context.textContent =
      `Корпус: ${product.name}. Внутрішня ширина модуля: ${parameters.width} мм; глибина боковини: ${parameters.depth} мм; висота: ${parameters.height} мм; товщина плити: ${parameters.thickness} мм.`;
  }
  function renderPreview() {
    renderContext();
    if (system.value === 'merivobox') {
      latest = null;
      preview.textContent = 'BLUM MERIVOBOX N · пілот без підтверджених комплектних артикулів і карти присадки. Застосування в цьому сценарії не доступне.';
      apply.disabled = true;
      return;
    }
    const value = id => {
      const node = clip.querySelector(`#${id}`);
      if (!node) return NaN;
      return node.valueAsNumber || Number(String(node.value).replace(',', '.'));
    };
    const mode = clip.querySelector('#drawer-mode')?.value || 'external';
    const values = {
      mode,
      widthMm: value('drawer-widthMm'),
      depthMm: value('drawer-depthMm'),
      heightMm: value('drawer-heightMm'),
      thicknessMm: Number(clip.querySelector('#drawer-thicknessMm')?.value),
      facadeThicknessMm: Number(clip.querySelector('#drawer-facadeThicknessMm')?.value),
    };
    latest = evaluateStage7Drawer({
      mode: values.mode,
      widthMm: values.widthMm,
      depthMm: values.depthMm,
      heightMm: values.heightMm,
      thicknessMm: values.thicknessMm,
      facadeThicknessMm: values.facadeThicknessMm,
    });
    if (latest.status === 'matched') {
      preview.innerHTML =
        `<p><strong>${latest.series.name}</strong> · номінал напрямних ${latest.lengthMm} мм</p>` +
        `<p>Артикули: ${latest.articles.map(item => `${item.article} — ${item.name}`).join('; ')}</p>` +
        `<p class="lift-unverified">${latest.drillingNote}</p>`;
      apply.disabled = false;
    } else {
      const reason = latest.errors
        ? Object.entries(latest.errors).map(([key, text]) => `${key}: ${text}`).join('; ')
        : latest.status === 'no-length'
          ? `Для глибини ${latest.availableDepthMm ?? '—'} мм у таблиці немає придатного номіналу напрямних.`
          : 'Шухляда не відповідає межам вибраної системи.';
      preview.textContent = `Комплект не сумісний. ${reason}`;
      apply.disabled = true;
      const product = selectedProduct();
      if (product) api.invalidateDrawerSelection?.(product);
    }
  }
  apply.addEventListener('click', () => {
    const product = selectedProduct();
    if (!product || latest?.status !== 'matched') {
      preview.textContent = 'Виберіть корпус і сумісну конфігурацію шухляди.';
      return;
    }
    api.applyDrawerSelection?.(product, latest);
    preview.innerHTML += '<p>Комплект застосовано до вибраного корпусу. Специфікацію оновлено.</p>';
  });
  remove.addEventListener('click', () => {
    const product = selectedProduct();
    if (product) api.removeDrawerSelection?.(product);
    preview.textContent = 'Комплект шухляди видалено разом із пов’язаними позиціями.';
  });
  system.addEventListener('change', () => {
    clip.hidden = system.value !== 'clip';
    pilot.hidden = system.value !== 'merivobox';
    if (!pilot.hidden) renderPilot();
    renderPreview();
  });
  pilot.addEventListener('input', renderPilot);
  clip.addEventListener('input', renderPreview);
  document.addEventListener('selectionchange', renderContext);
  renderContext();
  renderPreview();
}
