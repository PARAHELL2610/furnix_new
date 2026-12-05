import { countertopDimensions, countertopError, countertopPlacement, parseCountertopVertices } from './countertop.mjs';

export function mountCountertopPanel(document, { get, getCabinets, save, showView }) {
  const panel = document.createElement('section');
  panel.id = 'countertop-panel';
  panel.innerHTML = `
    <h3>Контур стільниці</h3>
    <p class="note">Клацніть на плані або введіть вершини по черзі. Один рядок — координати X і Z через пробіл, у міліметрах.</p>
    <svg viewBox="-200 -200 3400 2600" role="img" aria-label="План контуру стільниці"
      style="display:block;width:100%;min-height:180px;background:#101b2a;border:1px solid #53697c;cursor:crosshair">
      <defs><pattern id="countertop-grid" width="100" height="100" patternUnits="userSpaceOnUse">
        <path d="M 100 0 H 0 V 100" fill="none" stroke="#30455b" vector-effect="non-scaling-stroke"/>
      </pattern></defs>
      <rect x="-20000" y="-20000" width="40000" height="40000" fill="url(#countertop-grid)"/>
      <path d="M -20000 0 H 20000 M 0 -20000 V 20000" stroke="#7595ae" vector-effect="non-scaling-stroke"/>
      <polygon data-saved fill="#3ba5a4" fill-opacity="0.35" stroke="#84ded4" stroke-width="2" vector-effect="non-scaling-stroke"/>
      <polyline data-draft fill="none" stroke="#ffd28b" stroke-width="2" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>
      <circle data-start r="25" fill="#ffd28b" visibility="hidden"/>
    </svg>
    <p class="note">X — праворуч, Z — униз. Крок сітки 100 мм.</p>
    <label>Вершини X Z, мм<textarea id="countertop-vertices" rows="6" spellcheck="false"></textarea></label>
    <label class="countertop-close"><input id="countertop-closed" type="checkbox"> Замкнути контур</label>
    <label>Товщина, мм<input id="countertop-thickness" type="number" step="any" value="38"></label>
    <label>Режим встановлення
      <select id="countertop-mode">
        <option value="manual">Ручна висота</option>
        <option value="supports">Опора на шафи</option>
      </select>
    </label>
    <label id="countertop-manual">Висота нижньої площини, мм<input id="countertop-elevation" type="number" step="any" value="0"></label>
    <fieldset id="countertop-supports" hidden><legend>Шафи-опори</legend><div data-cabinets></div></fieldset>
    <p data-measurements></p>
    <p data-position></p>
    <p data-support-status role="status" aria-live="polite"></p>
    <p data-message role="status" aria-live="polite"></p>
    <div class="btns">
      <button type="button" class="primary" data-save>Застосувати контур</button>
      <button type="button" data-view="top">Вигляд зверху</button>
      <button type="button" data-view="3d">Показати в 3D</button>
    </div>
    <p class="note">Стільниця зберігається у файлі проєкту. Виробничі файли містять лише підтримувані деталі.</p>
  `;
  const svg = panel.querySelector('svg');
  const saved = svg.querySelector('[data-saved]');
  const draft = svg.querySelector('[data-draft]');
  const start = svg.querySelector('[data-start]');
  const verticesInput = panel.querySelector('textarea');
  const closed = panel.querySelector('#countertop-closed');
  const thickness = panel.querySelector('#countertop-thickness');
  const elevation = panel.querySelector('#countertop-elevation');
  const mode = panel.querySelector('#countertop-mode');
  const manual = panel.querySelector('#countertop-manual');
  const supports = panel.querySelector('#countertop-supports');
  const cabinetList = panel.querySelector('[data-cabinets]');
  const position = panel.querySelector('[data-position]');
  const supportStatus = panel.querySelector('[data-support-status]');
  const message = panel.querySelector('[data-message]');
  const measurements = panel.querySelector('[data-measurements]');
  const format = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 3 });
  let current;
  let cabinetSignature;

  function updateMode() {
    manual.hidden = mode.value === 'supports';
    supports.hidden = !manual.hidden;
  }

  function checkedSupports() {
    return [...cabinetList.querySelectorAll('input:checked')].map(input => input.value);
  }

  function renderCabinets(cabinets, checked) {
    const rows = cabinets.map(cabinet => {
      const label = document.createElement('label');
      label.className = 'countertop-close';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.value = cabinet.id;
      box.checked = checked.includes(cabinet.id);
      label.append(box, cabinet.name);
      return label;
    });
    if (!rows.length) rows.push(document.createTextNode('У проєкті немає шаф для вибору.'));
    cabinetList.replaceChildren(...rows);
  }

  function drawPlan() {
    let vertices = [];
    try { vertices = parseCountertopVertices(verticesInput.value); } catch { /* Shown on apply. */ }
    const accepted = get()?.vertices ?? [];
    saved.setAttribute('points', accepted.map(point => point.join(',')).join(' '));
    const showDraft = !closed.checked || JSON.stringify(vertices) !== JSON.stringify(accepted);
    const path = closed.checked && vertices.length ? [...vertices, vertices[0]] : vertices;
    draft.setAttribute('points', showDraft ? path.map(point => point.join(',')).join(' ') : '');
    start.setAttribute('visibility', showDraft && vertices.length ? 'visible' : 'hidden');
    if (vertices.length) {
      start.setAttribute('cx', vertices[0][0]);
      start.setAttribute('cy', vertices[0][1]);
    }
    const shown = [...vertices.slice(0, 100), ...accepted]
      .filter(point => point.every(value => Number.isFinite(value) && Math.abs(value) <= 20000));
    const left = Math.min(0, ...shown.map(point => point[0])) - 200;
    const top = Math.min(0, ...shown.map(point => point[1])) - 200;
    const right = Math.max(3000, ...shown.map(point => point[0])) + 200;
    const bottom = Math.max(2200, ...shown.map(point => point[1])) + 200;
    svg.setAttribute('viewBox', `${left} ${top} ${right - left} ${bottom - top}`);
  }

  function refresh(force = false) {
    const part = get();
    const linked = part?.installation?.mode === 'supports';
    const serialized = JSON.stringify(linked ? { ...part, elevation: null } : part ?? null);
    const shouldReset = force || serialized !== current;
    const cabinets = getCabinets();
    const signature = JSON.stringify(cabinets.map(({id, name}) => [id, name]));
    if (shouldReset || signature !== cabinetSignature) {
      const checked = shouldReset ? (part?.installation?.supports ?? []).map(ref => ref.productId) : checkedSupports();
      renderCabinets(cabinets, checked);
      cabinetSignature = signature;
    }
    if (shouldReset) {
      current = serialized;
      verticesInput.value = part?.vertices.map(point => point.join(' ')).join('\n') ?? '';
      closed.checked = Boolean(part);
      thickness.value = part?.thickness ?? 38;
      elevation.value = part?.elevation ?? 0;
      mode.value = linked ? 'supports' : 'manual';
      updateMode();
      message.textContent = '';
      drawPlan();
    }
    if (part) {
      const { width, depth } = countertopDimensions(part.vertices);
      measurements.textContent = `Застосовані габарити: ${format.format(width)} × ${format.format(depth)} × ${format.format(part.thickness)} мм.`;
    } else {
      measurements.textContent = '';
    }
    position.textContent = part
      ? `Нижня площина: ${format.format(part.elevation)} мм. Верхня площина: ${format.format(part.elevation + part.thickness)} мм.`
      : '';
    const warning = countertopPlacement(part, cabinets).warning;
    const status = warning ? `${warning} Збережено попередню висоту.` : linked ? 'Верхні площини опор збігаються.' : '';
    if (supportStatus.textContent !== status) supportStatus.textContent = status;
    supportStatus.className = warning ? 'error' : 'note';
  }

  svg.addEventListener('click', event => {
    try {
      const vertices = parseCountertopVertices(verticesInput.value);
      const matrix = svg.getScreenCTM();
      if (!matrix) return;
      const point = svg.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      const world = point.matrixTransform(matrix.inverse());
      const first = vertices[0];
      if (vertices.length >= 3 && Math.hypot(world.x - first[0], world.y - first[1]) <= 35) {
        closed.checked = true;
      } else {
        vertices.push([Math.round(world.x), Math.round(world.y)]);
        verticesInput.value = vertices.map(vertex => vertex.join(' ')).join('\n');
        closed.checked = false;
      }
      message.textContent = '';
      drawPlan();
    } catch (error) {
      message.textContent = error.message;
      message.className = 'error';
    }
  });
  verticesInput.addEventListener('input', drawPlan);
  closed.addEventListener('change', drawPlan);
  mode.addEventListener('change', () => {
    if (mode.value === 'manual' && get()?.installation?.mode === 'supports') elevation.value = get().elevation;
    updateMode();
  });
  panel.querySelector('[data-save]').addEventListener('click', () => {
    try {
      if (!closed.checked) throw new Error('Замкніть контур перед застосуванням.');
      const checked = checkedSupports();
      const part = {
        vertices: parseCountertopVertices(verticesInput.value),
        thickness: thickness.valueAsNumber,
        elevation: mode.value === 'supports' ? get()?.elevation ?? 0 : elevation.valueAsNumber,
        installation: mode.value === 'supports'
          ? {
            mode: 'supports',
            supports: getCabinets().filter(cabinet => checked.includes(cabinet.id))
              .map(cabinet => ({ productId: cabinet.id, name: cabinet.name })),
          }
          : { mode: 'manual' },
      };
      const error = countertopError(part);
      if (error) throw new Error(error);
      save(part);
      refresh();
      message.className = 'note';
      message.textContent = 'Контур стільниці застосовано.';
    } catch (error) {
      message.className = 'error';
      message.textContent = error.message;
    }
    message.scrollIntoView({ block: 'nearest' });
  });
  for (const button of panel.querySelectorAll('[data-view]')) {
    button.addEventListener('click', () => showView(button.dataset.view));
  }
  return { panel, refresh };
}
