import { countertopDimensions, countertopError, countertopPlacement, parseCountertopVertices,
  countertopNetDimensions, countertopMass, countertopEdgeSegments, countertopEdgeLengths,
  countertopCutoutVertices, countertopAutoFit, countertopCutoutValidation,
  countertopMaterialFit } from './countertop.mjs';
import { readCountertopProfiles, countertopProfileCompatibility,
  countertopProfileSvg } from './countertop-profiles.mjs';

export function mountCountertopPanel(document, { get, getCabinets, getMaterials = () => [], save, showView, leave, previewChanged }) {
  const panel = document.createElement('section');
  panel.id = 'countertop-panel';
  const plan = document.createElement('section');
  plan.id = 'countertop-plan';
  plan.hidden = true;
  plan.innerHTML = `
    <svg viewBox="-200 -200 3400 2600" role="group" aria-label="План контуру стільниці">
      <defs><pattern id="countertop-grid" width="100" height="100" patternUnits="userSpaceOnUse">
        <path d="M 100 0 H 0 V 100" fill="none" stroke="#30455b" vector-effect="non-scaling-stroke"/>
      </pattern></defs>
      <rect x="-20000" y="-20000" width="40000" height="40000" fill="url(#countertop-grid)"/>
      <path d="M -20000 0 H 20000 M 0 -20000 V 20000" stroke="#7595ae" vector-effect="non-scaling-stroke"/>
      <path data-saved fill="#3ba5a4" fill-rule="evenodd" fill-opacity="0.35" stroke="#84ded4" stroke-width="2" vector-effect="non-scaling-stroke"/>
      <polyline data-draft fill="none" stroke="#ffd28b" stroke-width="2" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>
      <path data-draft-holes fill="none" stroke="#ffd28b" stroke-width="2" vector-effect="non-scaling-stroke"/>
      <g data-vertices></g>
    </svg>
    <p class="note">X — праворуч, Z — униз. Сітка 100 мм. Клацніть, щоб додати вершину, або перетягніть наявну.</p>
  `;
  const orbitSurface = document.createElement('div');
  orbitSurface.id = 'countertop-orbit-surface';
  orbitSurface.hidden = true;
  orbitSurface.setAttribute('role', 'region');
  orbitSurface.setAttribute('aria-label', '3D-модель стільниці');
  panel.innerHTML = `
    <div class="countertop-heading">
      <button type="button" class="icon" data-leave aria-label="Закрити контур стільниці" title="Закрити контур стільниці">×</button>
      <h3>Контур стільниці</h3>
    </div>
    <div class="btns" id="countertop-views" role="group" aria-label="Вигляд стільниці">
      <button type="button" data-view="top" aria-pressed="true">Вигляд зверху</button>
      <button type="button" data-view="3d" aria-pressed="false" aria-describedby="countertop-3d-status" disabled>Показати в 3D</button>
    </div>
    <p id="countertop-3d-status" class="note" role="status"></p>
    <button type="button" data-leave>До проєкту</button>
    <details class="countertop-node" open><summary>Стільниця</summary>
    <details class="countertop-node" open><summary>Контур і вершини</summary>
    <div data-vertex-buttons role="group" aria-label="Вершини контуру"></div>
    <p class="note">Один рядок — координати X і Z через пробіл.</p>
    <label>Вершини X Z, мм<textarea id="countertop-vertices" rows="6" spellcheck="false"></textarea></label>
    <label class="countertop-close"><input id="countertop-closed" type="checkbox"> Замкнути контур</label>
    <label>Внутрішні вирізи<textarea id="countertop-cutouts" rows="4" spellcheck="false" placeholder="rectangle,100,100,500,400"></textarea></label>
    <p class="note">Один виріз у рядку: rectangle,X,Z,ширина,глибина або polygon;X Z;X Z;X Z.</p>
    <p data-cutout-status role="status" aria-live="polite"></p>
    </details>
    <details class="countertop-node" open><summary>Товщина</summary>
    <label>Товщина, мм<input id="countertop-thickness" type="number" step="any" value="38"></label>
    </details>
    <details class="countertop-node" open><summary>Матеріал</summary>
    <label>Матеріал<select id="countertop-material"><option value="">Матеріал не вибрано</option></select></label>
    <p data-material-info></p>
    <label>Виступ стільниці, мм<input id="countertop-overhang" type="number" min="0" step="any" value="0"></label>
    <label>Режим підгонки<select id="countertop-fit-mode"><option value="cabinets">Підігнати під комплект тумб</option><option value="material">Підігнати під матеріал</option></select></label>
    <div class="btns"><button type="button" class="primary" data-auto-fit>Підігнати автоматично</button><button type="button" data-check-material>Перевірити матеріал</button></div>
    <div data-countertop-summary class="note" aria-live="polite"></div>
    <label>Густина за паспортом, кг/м³ <input id="countertop-density" type="number" min="0" step="any"></label>
    <p data-mass-info></p>
    </details>
    <details class="countertop-node" open><summary>Обробка торців</summary>
    <label>Профіль для сегмента або всього периметра<select id="countertop-profile"></select></label>
    <div data-profile-preview></div>
    <div data-profile-status role="status" aria-live="polite"></div>
    <div data-edge-segments></div>
    <div class="btns">
      <button type="button" data-profile-all>Застосувати до всього периметра</button>
      <button type="button" data-profile-clear aria-describedby="countertop-clear-profile-status">Зняти обробку з усіх торців</button>
    </div>
    <p id="countertop-clear-profile-status" class="note"></p>
    </details>
    <details class="countertop-node" open><summary>Висота та опори</summary>
    <label>Режим встановлення
      <select id="countertop-mode">
        <option value="manual">Ручна висота</option>
        <option value="supports">Опора на шафи</option>
      </select>
    </label>
    <label id="countertop-manual">Висота нижньої площини, мм<input id="countertop-elevation" type="number" step="any" value="0"></label>
    <fieldset id="countertop-supports" hidden><legend>Шафи-опори</legend><div data-cabinets></div></fieldset>
    </details>
    </details>
    <p data-measurements></p>
    <p data-position></p>
    <p data-support-status role="status" aria-live="polite"></p>
    <p data-message role="status" aria-live="polite"></p>
    <div class="btns">
      <button type="button" class="primary" data-save>Застосувати контур</button>
      <button type="button" class="danger" data-remove aria-describedby="countertop-remove-status">Видалити контур</button>
    </div>
    <p id="countertop-remove-status" class="note"></p>
    <p class="note">Стільниця зберігається у файлі проєкту. Виробничі файли містять лише підтримувані деталі.</p>
  `;
  const svg = plan.querySelector('svg');
  const saved = svg.querySelector('[data-saved]');
  const draft = svg.querySelector('[data-draft]');
  const draftHoles = svg.querySelector('[data-draft-holes]');
  const markers = svg.querySelector('[data-vertices]');
  const vertexButtons = panel.querySelector('[data-vertex-buttons]');
  const verticesInput = panel.querySelector('textarea');
  const cutoutsInput = panel.querySelector('#countertop-cutouts');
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
  const cutoutStatus = panel.querySelector('[data-cutout-status]');
  const materialSelect = panel.querySelector('#countertop-material');
  const materialInfo = panel.querySelector('[data-material-info]');
  const overhang = panel.querySelector('#countertop-overhang');
  const fitMode = panel.querySelector('#countertop-fit-mode');
  const autoFitButton = panel.querySelector('[data-auto-fit]');
  const checkMaterialButton = panel.querySelector('[data-check-material]');
  const summary = panel.querySelector('[data-countertop-summary]');
  const massInfo = panel.querySelector('[data-mass-info]');
  const densityInput = panel.querySelector('#countertop-density');
  const profileSelect = panel.querySelector('#countertop-profile');
  const profilePreview = panel.querySelector('[data-profile-preview]');
  const profileStatus = panel.querySelector('[data-profile-status]');
  const edgeSegments = panel.querySelector('[data-edge-segments]');
  const saveButton = panel.querySelector('[data-save]');
  const removeButton = panel.querySelector('[data-remove]');
  const view3dButton = panel.querySelector('[data-view="3d"]');
  const view3dStatus = panel.querySelector('#countertop-3d-status');
  const format = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 3 });
  let current;
  let cabinetSignature;
  let selectedVertex = null;
  let vertexSignature;
  let drag = null;
  let skipPlanClick = false;
  let edgeAssignments = {};
  let segmentCount;
  let materialSignature;

  function updateMode() {
    manual.hidden = mode.value === 'supports';
    supports.hidden = !manual.hidden;
  }

  function checkedSupports() {
    return [...cabinetList.querySelectorAll('input:checked')].map(input => input.value);
  }

  function parseCutouts() {
    const lines = cutoutsInput.value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    return lines.map((line, index) => {
      const id = `cutout-${index + 1}`;
      if (/^polygon;/i.test(line)) {
        return {id, type:'polygon', vertices:parseCountertopVertices(line.split(';').slice(1).join('\n'))};
      }
      const parts = line.split(line.includes(';') ? ';' : ',').map(value => value.trim());
      if (parts[0]?.toLowerCase() !== 'rectangle' || parts.length !== 5) {
        throw new Error(`Виріз ${index + 1}: очікується rectangle,X,Z,ширина,глибина.`);
      }
      const [, x, z, width, depth] = parts;
      const values = [x, z, width, depth].map(value => Number(value.replace(',', '.')));
      if ([x,z,width,depth].some(value => !value) || !values.every(Number.isFinite) || values[2] <= 0 || values[3] <= 0) {
        throw new Error(`Виріз ${index + 1}: задайте коректні розміри.`);
      }
      return {id, type:'rectangle', x:values[0], z:values[1], width:values[2], depth:values[3]};
    });
  }

  function getMaterialOptions() {
    const materials = getMaterials();
    const result = [];
    for (const material of materials || []) {
      const id = material.id || material.code || material.article;
      if (!id) continue;
      if (!result.some(item => item.id === id)) result.push({
        id, article: material.article || material.sku || '',
        name:material.name || material.title || id,
        materialType:material.materialType,
        sheetWidthMm:material.sheetWidthMm ?? material.formatWidthMm,
        sheetHeightMm:material.sheetHeightMm ?? material.formatLengthMm,
        slabMaxLengthMm:material.slabMaxLengthMm,
        slabMaxWidthMm:material.slabMaxWidthMm,
        canRotate:material.canRotate ?? material.rotationAllowed,
        jointAllowed:material.jointAllowed ?? material.allowJoint,
        minCutoutEdgeMm:material.minCutoutEdgeMm ?? material.minimumCutoutEdgeMm,
        grainDirection:material.grainDirection ?? material.grain,
        color: material.color,
        factoryBlankArticle: material.factoryBlankArticle,
        allowedProfileIds: material.allowedProfileIds,
        densityKgM3:material.densityKgM3 ?? material.density,
        densitySource:material.densitySource || material.source,
        thicknesses:material.thicknesses || (Number.isFinite(material.thickness) ? [material.thickness] : []),
        massPerM2ByThickness:material.massPerM2ByThickness || material.massPerM2ByThicknessKg,
        massPerM2Source:material.massPerM2Source,
        source:material.source,
      });
    }
    const stored = get()?.material;
    if (stored && !result.some(item => item.id === (stored.id || stored.article))) {
      result.push({...stored, id:stored.id || stored.article});
    }
    return result;
  }

  function selectedMaterial() {
    return getMaterialOptions().find(material => material.id === materialSelect.value) || null;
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
    const acceptedPart = get();
    const accepted = acceptedPart?.vertices ?? [];
    const pathFor = points => points.length ? `M ${points.map(point => point.join(',')).join(' L ')} Z` : '';
    const holePaths = holes => (holes || []).map(hole => pathFor(countertopCutoutVertices(hole))).join(' ');
    saved.setAttribute('d', [pathFor(accepted), holePaths(acceptedPart?.cutouts)].join(' '));
    try { draftHoles.setAttribute('d', holePaths(parseCutouts())); }
    catch { draftHoles.setAttribute('d', ''); }
    const showDraft = !closed.checked || JSON.stringify(vertices) !== JSON.stringify(accepted);
    const path = closed.checked && vertices.length ? [...vertices, vertices[0]] : vertices;
    draft.setAttribute('points', showDraft ? path.map(point => point.join(',')).join(' ') : '');
    if (selectedVertex !== null && selectedVertex >= vertices.length) selectedVertex = null;
    const vertexList = vertices.slice(0, 100);
    const signature = JSON.stringify(vertexList);
    if (signature !== vertexSignature) {
      vertexSignature = signature;
      vertexButtons.replaceChildren(...vertexList.map(([x, z], index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = String(index + 1);
        button.title = `Вершина ${index + 1}: ${x}, ${z} мм`;
        button.addEventListener('click', () => selectVertex(index));
        return button;
      }));
    }
    [...vertexButtons.children].forEach((button, index) => button.setAttribute('aria-pressed', String(index === selectedVertex)));
    markers.replaceChildren(...vertexList.filter(point => point.every(Number.isFinite)).map(([x, z], index) => {
      const circle = document.createElementNS(svg.namespaceURI, 'circle');
      circle.setAttribute('cx', x);
      circle.setAttribute('cy', z);
      circle.setAttribute('r', 25);
      circle.setAttribute('data-vertex', index);
      circle.classList.toggle('selected', index === selectedVertex);
      return circle;
    }));
    const shown = [...vertices.slice(0, 100), ...accepted]
      .filter(point => point.every(value => Number.isFinite(value) && Math.abs(value) <= 20000));
    const left = Math.min(0, ...shown.map(point => point[0])) - 200;
    const top = Math.min(0, ...shown.map(point => point[1])) - 200;
    const right = Math.max(3000, ...shown.map(point => point[0])) + 200;
    const bottom = Math.max(2200, ...shown.map(point => point[1])) + 200;
    if (!drag) svg.setAttribute('viewBox', `${left} ${top} ${right - left} ${bottom - top}`);
  }

  function selectVertex(index) {
    selectedVertex = index;
    const rows = [...verticesInput.value.matchAll(/[^\r\n]+/g)].filter(row => row[0].trim());
    const row = rows[index];
    if (row) {
      verticesInput.closest('details').open = true;
      verticesInput.setSelectionRange(row.index, row.index + row[0].length);
    }
    drawPlan();
  }

  function draftPart() {
    if (!closed.checked) throw new Error('Замкніть контур перед застосуванням.');
    const checked = checkedSupports();
    const cutouts = parseCutouts();
    const material = materialForDraft();
    const part = {
      vertices: parseCountertopVertices(verticesInput.value),
      cutouts,
      material: material ? {...material} : null,
      edgeAssignments: {...edgeAssignments},
      overhang: overhang.valueAsNumber || 0,
      fitMode: fitMode.value,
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
    for (const id of new Set(Object.values(part.edgeAssignments))) {
      const profile = readCountertopProfiles().find(item => item.id === id);
      const check = countertopProfileCompatibility(profile, material, part.thickness);
      if (!check.compatible) throw new Error(check.reason);
    }
    return part;
  }

  function preview() {
    try {
      const part = draftPart();
      const { elevation: height, warning } = countertopPlacement(part, getCabinets());
      return { part: { ...part, elevation: height }, warning };
    } catch (error) {
      return { part: get(), warning: error.message };
    }
  }

  function updateViewAvailability() {
    const { part, warning } = preview();
    view3dButton.disabled = !part;
    const status = part ? '' : `3D недоступне. ${warning}`;
    if (view3dStatus.textContent !== status) view3dStatus.textContent = status;
  }

  function changed() {
    try {
      const count = parseCountertopVertices(verticesInput.value).length;
      if (segmentCount !== undefined && count !== segmentCount && Object.keys(edgeAssignments).length) {
        edgeAssignments = {};
        message.textContent = 'Кількість вершин змінилася. Виберіть обробку торців заново.';
      }
      segmentCount = count;
    } catch { /* Keep assignments while a coordinate is being edited. */ }
    drawPlan();
    renderOptions();
    updateViewAvailability();
    previewChanged();
  }

  function materialForDraft() {
    const material = selectedMaterial();
    const density = densityInput.valueAsNumber;
    if (!densityInput.value && !densityInput.validity.badInput) return material;
    if (!material) throw new Error('Виберіть матеріал для розрахунку за густиною.');
    if (!Number.isFinite(density) || density <= 0) throw new Error('Введіть додатну густину матеріалу.');
    return {...material, densityKgM3:density, densitySource:'Густина, введена у проєкті'};
  }

  function renderCountertopSummary(vertices, cutouts, material) {
    if (!vertices.length) { summary.textContent = ''; return; }
    const dimensions = countertopDimensions(vertices);
    const fit = material ? countertopMaterialFit(dimensions.width, dimensions.depth, material) : {status:'Недостаточно данных каталога'};
    const clearance = Number(material?.minCutoutEdgeMm ?? material?.minimumCutoutEdgeMm ?? 0);
    const cutoutCheck = countertopCutoutValidation(vertices, cutouts, { edgeClearance: clearance });
    const storedFormat = Number.isFinite(material?.sheetWidthMm) && Number.isFinite(material?.sheetHeightMm)
      ? `${material.sheetWidthMm} × ${material.sheetHeightMm} мм` : 'не указан в каталоге';
    summary.textContent = `Расчётная ширина: ${format.format(dimensions.width)} мм · Расчётная глубина: ${format.format(dimensions.depth)} мм · Толщина: ${format.format(thickness.valueAsNumber)} мм · Материал: ${material?.name || 'не выбран'} · Формат материала: ${storedFormat} · Статус: ${fit.status} · Стыковка: ${fit.needsJoint ? 'требуется' : 'не требуется'} · Вырезы: ${cutoutCheck.valid ? 'проверены' : 'есть ошибка'}`;
  }

  function applyAutomaticFit() {
    try {
      const selected = getCabinets().filter(cabinet => checkedSupports().includes(cabinet.id));
      const result = countertopAutoFit(selected.length ? selected : getCabinets(), {
        overhang: overhang.valueAsNumber, cutouts: parseCutouts(), material: selectedMaterial(), allowJoint: fitMode.value === 'material',
      });
      if (result.error) throw new Error(result.error);
      verticesInput.value = result.vertices.map(point => point.join(' ')).join('\n');
      cutoutsInput.value = result.cutouts.map(hole => hole.type === 'polygon'
        ? ['polygon', ...hole.vertices.map(point => point.join(' '))].join(';')
        : ['rectangle',hole.x,hole.z,hole.width,hole.depth].join(',')).join('\n');
      closed.checked = true;
      mode.value = 'supports';
      updateMode();
      const supportIds = new Set((selected.length ? selected : getCabinets()).map(cabinet => cabinet.id));
      cabinetList.querySelectorAll('input').forEach(input => { input.checked = supportIds.has(input.value); });
      message.className = result.status.includes('невозможно') ? 'error' : 'note';
      message.textContent = `${result.status}. Размеры тумб не изменялись.`;
      changed();
    } catch (error) { message.className = 'error'; message.textContent = error.message; }
  }

  function renderOptions() {
    const profiles = readCountertopProfiles();
    const profile = profiles.find(item => item.id === profileSelect.value);
    const material = selectedMaterial();
    const compatibility = countertopProfileCompatibility(profile, material, thickness.valueAsNumber);
    let vertices = [], cutouts = [];
    try { vertices = parseCountertopVertices(verticesInput.value); cutouts = parseCutouts(); }
    catch (error) { cutoutStatus.textContent = error.message; }
    const shapeError = countertopError({vertices, cutouts, thickness:thickness.valueAsNumber, elevation:0});
    renderCountertopSummary(vertices, cutouts, material);
    const segments = countertopEdgeSegments(vertices);
    const edgeButtonTitle = shapeError || compatibility.reason || '';
    profilePreview.innerHTML = countertopProfileSvg(profile);
    profileStatus.textContent = edgeButtonTitle;
    materialInfo.textContent = material?.article ? `Артикул: ${material.article}` : material ? 'Артикул матеріалу не вказано.' : '';
    const setEdges = (ids, profileId) => {
      for (const id of ids) {
        if (profileId === 'none') delete edgeAssignments[id];
        else edgeAssignments[id] = profileId;
      }
      changed();
    };
    const disabled = !closed.checked || Boolean(shapeError) || !compatibility.compatible;
    if (!closed.checked) profileStatus.textContent = 'Замкніть контур для обробки торців.';
    edgeSegments.replaceChildren(...segments.map(segment => {
      const button = document.createElement('button');
      button.type = 'button';
      button.disabled = disabled;
      const assigned = profiles.find(item => item.id === edgeAssignments[segment.id]);
      button.textContent = `Торець ${segment.index + 1} · ${format.format(segment.lengthMm)} мм · ${assigned?.name || 'Без обробки'}`;
      button.addEventListener('click', () => setEdges([segment.id], profile.id));
      return button;
    }));
    panel.querySelector('[data-profile-all]').disabled = disabled;
    const clear = panel.querySelector('[data-profile-clear]');
    clear.disabled = !Object.keys(edgeAssignments).length;
    panel.querySelector('#countertop-clear-profile-status').textContent =
      clear.disabled ? 'Обробку торців ще не призначено.' : '';
    if (!shapeError && closed.checked) {
      const net = countertopNetDimensions(vertices, cutouts);
      let mass;
      try { mass = countertopMass({vertices,cutouts,thickness:thickness.valueAsNumber}, materialForDraft()); }
      catch (error) { mass = {message:error.message}; }
      cutoutStatus.textContent = `Вирізів: ${cutouts.length} · чиста площа: ${format.format(net.area / 1e6)} м².`;
      massInfo.textContent = mass.status === 'ok'
        ? `Орієнтовна маса: ${format.format(mass.massKg)} кг · ${mass.source}. Без поправки на обробку торців.`
        : mass.message;
      if (!disabled) profileStatus.textContent = [compatibility.reason,
        `Оброблено: ${format.format(countertopEdgeLengths(vertices, edgeAssignments).processedMm)} мм.`].filter(Boolean).join(' ');
    } else {
      cutoutStatus.textContent = closed.checked ? shapeError : '';
      massInfo.textContent = '';
    }
    let reason = '';
    try {
      const part = draftPart();
      reason = countertopPlacement(part, getCabinets()).warning;
    } catch (error) { reason = error.message; }
    saveButton.disabled = Boolean(reason);
    if (reason) {
      message.textContent = reason;
      message.className = 'error';
    } else if (message.className === 'error') {
      message.textContent = '';
      message.className = 'note';
    }
    removeButton.disabled = !get();
    panel.querySelector('#countertop-remove-status').textContent = removeButton.disabled ? 'У проєкті ще немає стільниці.' : '';
  }

  function refresh(force = false) {
    const part = get();
    const linked = part?.installation?.mode === 'supports';
    const serialized = JSON.stringify(linked ? { ...part, elevation: null } : part ?? null);
    const shouldReset = force || serialized !== current;
    const materialId = shouldReset ? part?.material?.id || part?.material?.article || '' : materialSelect.value;
    const materialOptions = getMaterialOptions();
    const nextMaterialSignature = JSON.stringify(materialOptions);
    if (nextMaterialSignature !== materialSignature) {
      materialSignature = nextMaterialSignature;
      materialSelect.replaceChildren(new document.defaultView.Option('Матеріал не вибрано', ''),
        ...materialOptions.map(item => new document.defaultView.Option(
          [item.article,item.name].filter(Boolean).join(' · '), item.id)));
    }
    materialSelect.value = materialId;
    const cabinets = getCabinets();
    const signature = JSON.stringify(cabinets.map(({id, name}) => [id, name]));
    if (shouldReset || signature !== cabinetSignature) {
      const checked = shouldReset ? (part?.installation?.supports ?? []).map(ref => ref.productId) : checkedSupports();
      renderCabinets(cabinets, checked);
      cabinetSignature = signature;
    }
    if (shouldReset) {
      if (force) selectedVertex = null;
      current = serialized;
      verticesInput.value = part?.vertices.map(point => point.join(' ')).join('\n') ?? '';
      cutoutsInput.value = (part?.cutouts || []).map(hole => hole.type === 'polygon'
        ? ['polygon', ...hole.vertices.map(point => point.join(' '))].join(';')
        : ['rectangle',hole.x,hole.z,hole.width,hole.depth].join(',')).join('\n');
      segmentCount = part?.vertices.length ?? 0;
      edgeAssignments = Object.fromEntries(countertopEdgeSegments(part?.vertices).flatMap(({id,index}) => {
        const profile = part.edgeAssignments?.[id] ?? part.edgeAssignments?.[index];
        return profile && profile !== 'none' ? [[id,profile]] : [];
      }));
      closed.checked = Boolean(part);
      thickness.value = part?.thickness ?? 38;
      overhang.value = part?.overhang ?? 0;
      fitMode.value = part?.fitMode ?? 'cabinets';
      densityInput.value = part?.material?.densitySource === 'Густина, введена у проєкті' ? part.material.densityKgM3 : '';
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
    renderOptions();
    updateViewAvailability();
  }

  function planPoint(event) {
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const world = point.matrixTransform(matrix.inverse());
    return [Math.round(world.x), Math.round(world.y)];
  }

  svg.addEventListener('pointerdown', event => {
    skipPlanClick = false;
    if (event.button !== 0 || drag || !event.target.matches('[data-vertex]')) return;
    const index = Number(event.target.getAttribute('data-vertex'));
    drag = { id: event.pointerId, index, original: verticesInput.value };
    selectVertex(index);
    svg.setPointerCapture(event.pointerId);
  });
  svg.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const point = planPoint(event);
    if (!point) return;
    const vertices = parseCountertopVertices(drag.original);
    vertices[drag.index] = point;
    verticesInput.value = vertices.map(vertex => vertex.join(' ')).join('\n');
    changed();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    svg.addEventListener(type, event => {
      if (!drag || drag.id !== event.pointerId) return;
      if (type !== 'pointerup') verticesInput.value = drag.original;
      drag = null;
      skipPlanClick = true;
      changed();
    });
  }
  svg.addEventListener('click', event => {
    if (skipPlanClick) return;
    try {
      const vertices = parseCountertopVertices(verticesInput.value);
      const point = planPoint(event);
      if (!point) return;
      vertices.push(point);
      verticesInput.value = vertices.map(vertex => vertex.join(' ')).join('\n');
      selectedVertex = vertices.length - 1;
      closed.checked = false;
      message.textContent = '';
      changed();
    } catch (error) {
      message.textContent = error.message;
      message.className = 'error';
    }
  });
  verticesInput.addEventListener('input', changed);
  thickness.addEventListener('input', changed);
  overhang.addEventListener('input', changed);
  elevation.addEventListener('input', changed);
  cabinetList.addEventListener('change', changed);
  closed.addEventListener('change', changed);
  mode.addEventListener('change', () => {
    if (mode.value === 'manual' && get()?.installation?.mode === 'supports') elevation.value = get().elevation;
    updateMode();
    changed();
  });
  for (const profile of readCountertopProfiles()) {
    profileSelect.add(new document.defaultView.Option(profile.name, profile.id));
  }
  materialSelect.addEventListener('change', () => {
    densityInput.value = '';
    changed();
  });
  profileSelect.addEventListener('change', changed);
  densityInput.addEventListener('input', changed);
  fitMode.addEventListener('change', changed);
  autoFitButton.addEventListener('click', applyAutomaticFit);
  checkMaterialButton.addEventListener('click', () => {
    try {
      const vertices = parseCountertopVertices(verticesInput.value);
      const dimensions = countertopDimensions(vertices);
      const fit = countertopMaterialFit(dimensions.width, dimensions.depth, selectedMaterial());
      message.className = fit.status.includes('невозможно') || fit.status.includes('Недостаточно') ? 'error' : 'note';
      message.textContent = fit.status;
      renderCountertopSummary(vertices, parseCutouts(), selectedMaterial());
    } catch (error) { message.className = 'error'; message.textContent = error.message; }
  });
  cutoutsInput.addEventListener('input', changed);
  panel.querySelector('[data-profile-all]').addEventListener('click', () => {
    edgeAssignments = profileSelect.value === 'none' ? {} : Object.fromEntries(
      countertopEdgeSegments(parseCountertopVertices(verticesInput.value)).map(({id}) => [id,profileSelect.value]));
    changed();
  });
  panel.querySelector('[data-profile-clear]').addEventListener('click', () => {
    edgeAssignments = {};
    changed();
  });
  removeButton.addEventListener('click', () => {
    try {
      save(null);
      refresh(true);
      message.textContent = 'Контур стільниці видалено.';
    } catch (error) { message.textContent = error.message; }
  });
  saveButton.addEventListener('click', () => {
    try {
      save(draftPart());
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
  for (const button of panel.querySelectorAll('[data-leave]')) button.addEventListener('click', leave);
  return {
    panel, plan, orbitSurface, refresh, preview,
    get is3d() { return !orbitSurface.hidden; },
    setView(view) {
      plan.hidden = view !== 'top';
      orbitSurface.hidden = view !== '3d';
      for (const button of panel.querySelectorAll('[data-view]')) {
        button.setAttribute('aria-pressed', String(button.dataset.view === view));
      }
    },
  };
}
