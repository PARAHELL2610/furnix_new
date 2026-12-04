import {mountDrawerCalculator} from './drawer-calculator-ui.js';
import {calculateMerivoboxPilot, MERIVOBOX_PILOT} from './merivobox-pilot.mjs';

export function mountDrawerSystems(host) {
  host.innerHTML = `
    <div class="lift-card">
      <label>Система ящика<select id="drawer-system">
        <option value="clip">GIFF PRIME Clip 3D</option>
        <option value="merivobox">BLUM MERIVOBOX N · пилот</option>
      </select></label>
    </div>
    <div id="drawer-clip"></div>
    <section class="lift-card" id="drawer-merivobox" hidden>
      <h1>BLUM MERIVOBOX N</h1>
      <p>BLUMOTION, 40 кг, наружный фасад с наложением ${MERIVOBOX_PILOT.overlayMm} мм по каждой стороне, направляющие ${MERIVOBOX_PILOT.nominalLengthMm} мм, задняя стенка из плиты 16 мм.</p>
      <div class="lift-grid">
        <label>Внутренняя ширина проёма, мм<input name="widthMm" type="number" step="any" value="564"></label>
        <label>Внутренняя глубина проёма, мм<input name="depthMm" type="number" step="any" value="500"></label>
        <label>Внутренняя высота проёма, мм<input name="openingHeightMm" type="number" step="any" value="166"></label>
      </div>
      <div class="lift-result" role="status" id="merivobox-result"></div>
      <p>Предварительный расчёт по ${MERIVOBOX_PILOT.sourceVersion}, ${MERIVOBOX_PILOT.applicationId}. Для комплектации, присадки и производственного экспорта нужна сверка с контрольной выгрузкой ProDS.</p>
    </section>`;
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
        `${fields[key]} проёма: допустимый диапазон ${min}–${max} мм.`).join(' ');
      return;
    }
    results.innerHTML = `<p>Номинал направляющих — ${result.nominalLengthMm} мм.</p>
      <div class="lift-table-wrap"><table><thead><tr><th>Деталь</th><th>Ширина, мм</th><th>Глубина / высота, мм</th><th>Толщина, мм</th></tr></thead>
      <tbody>${result.parts.map(part => `<tr><td>${part.name}</td><td>${part.widthMm}</td><td>${part.secondDimensionMm}</td><td>${part.thicknessMm}</td></tr>`).join('')}</tbody></table></div>`;
  }
  system.addEventListener('change', () => {
    clip.hidden = system.value !== 'clip';
    pilot.hidden = system.value !== 'merivobox';
    if (!pilot.hidden) renderPilot();
  });
  pilot.addEventListener('input', renderPilot);
}
