// «Фурнітура → Петлі»: the quick selection for one facade, its drilling parameters and the drilling list.
import {
  assignFacadeHinges, defaultHingePositions, facadeOverlays, hingeLimits, hingeProblems, hingeReference,
  isDoorPanel, removeFacadeHinges, suggestedHingeSide,
} from './hinge-installation.mjs';

const mm = value => String(Math.round(value * 1000) / 1000).replace('.', ',');
const calculationText = {
  complete: 'повний', check: 'розрахований із зауваженнями', incomplete: 'неповний', blocked: 'неможливий',
};
const productionText = 'Готовність до виробництва: не підтверджена. Довжина саморіза планки не підтверджена, '
  + 'глибина 3 мм під планку розходиться з PDF (11,5 мм), пробна присадка на матеріалі не виконана.';

export function createHingePanel(document, api) {
  const make = (tag, text, parent, attributes = {}) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    parent?.append(node);
    return node;
  };
  const button = (text, parent, id) => make('button', text, parent, { type: 'button', ...(id ? { id } : {}) });
  const field = (parent, text, tag, attributes) => {
    const label = make('label', text, parent);
    return make(tag, '', label, attributes);
  };

  const section = make('section', '', null, { id: 'hinge-section' });
  make('h3', 'Петлі', section);
  const facade = field(section, 'Фасад', 'select', { id: 'hinge-facade' });
  const info = make('p', '', section, { id: 'hinge-facade-info', class: 'note' });
  const body = make('div', '', section);

  const quick = make('fieldset', '', body);
  make('legend', 'Швидкий підбір', quick);
  make('p', `Blum ${hingeReference.hinge} (накладна, 110°) + планка ${hingeReference.plate} (0 мм). Чашка й планка кріпляться на саморізи.`, quick, { class: 'note' });
  const count = field(quick, 'Кількість петель', 'input', { id: 'hinge-count', type: 'number', min: '1', max: '10', step: '1' });
  const apply = button('Застосувати до фасаду', quick, 'hinge-apply');
  const compatibility = make('p', '', quick, { id: 'hinge-compatibility', role: 'status' });

  const parameters = make('fieldset', '', body);
  make('legend', 'Параметри присадки', parameters);
  const side = field(parameters, 'Сторона відкривання', 'select', { id: 'hinge-side' });
  for (const [value, text] of [['left', 'Петлі зліва'], ['right', 'Петлі справа']]) make('option', text, side, { value });
  const positions = make('div', '', parameters, { id: 'hinge-positions' });
  const add = button('Додати петлю', parameters, 'hinge-add');
  const setback = field(parameters, 'Відступ чашки від крайки (TB), мм — параметр проєкту', 'input',
    { id: 'hinge-tb', type: 'number', min: String(hingeLimits.cupEdgeDistance[0]), max: String(hingeLimits.cupEdgeDistance[1]), step: '0.5' });
  const values = make('p', '', parameters, { id: 'hinge-model-values', class: 'note' });
  const remove = button('Зняти петлі з фасаду', parameters, 'hinge-remove');

  const statuses = make('ul', '', body, { id: 'hinge-status' });
  const messages = make('ul', '', body, { id: 'hinge-messages' });
  const show = button('Показати присадку', body, 'hinge-show');
  const result = make('p', '', section, { id: 'hinge-result', role: 'alert' });

  const drilling = make('aside', '', null, { id: 'hinge-drilling-panel', 'aria-label': 'Присадка петель' });
  drilling.hidden = true;

  let chosenDoor = null;
  let lastSelectedPart = null;
  let lastProduct = null;

  function context() {
    const product = api.getSelected();
    if (!product || product.type !== 'cabinet') return null;
    const parts = api.getParts(product);
    const doors = parts.filter(isDoorPanel);
    // A facade picked in the tree or in 3D becomes the facade of this section.
    const picked = api.getSelectedPartId();
    if (product.id !== lastProduct || picked !== lastSelectedPart) {
      if (doors.some(door => door.id === picked)) chosenDoor = picked;
      lastProduct = product.id;
      lastSelectedPart = picked;
    }
    const door = doors.find(item => item.id === chosenDoor) ?? doors[0] ?? null;
    const choice = product.parameters.constructionOptions?.hinges;
    const pair = choice?.installation?.pairs?.find(item => item.doorId === door?.id) ?? null;
    return { product, parts, doors, door, choice, pair, installation: api.getInstallation(product) };
  }

  const options = (state, changes) => assignFacadeHinges(state.product, api.partsFor(state.product),
    api.getCenter(state.product), state.door.id, changes);

  // Runs one change of the project; a refusal keeps the project and states the reason.
  function change(work) {
    const state = context();
    if (!state?.door) return;
    try {
      const hinges = work(state);
      result.textContent = '';
      api.apply(state.product, hinges);
    } catch (error) {
      refresh();
      result.textContent = error.message;
    }
  }

  const requestedCount = () => Number(count.value);
  apply.addEventListener('click', () => change(state => {
    const amount = requestedCount();
    if (!Number.isInteger(amount) || amount < 1 || amount > 10) throw new Error('Кількість петель: ціле число від 1 до 10.');
    const keep = state.pair?.positions.length === amount ? state.pair.positions : defaultHingePositions(state.door.length, amount);
    return options(state, { side: side.value, positions: keep, cupEdgeDistance: Number(setback.value) });
  }));
  side.addEventListener('change', () => {
    if (context()?.pair) change(state => options(state, { side: side.value }));
    else refreshCompatibility(context());
  });
  setback.addEventListener('change', () => {
    if (context()?.choice?.installation) change(state => {
      const value = setback.value === '' ? NaN : Number(setback.value);
      const [min, max] = hingeLimits.cupEdgeDistance;
      if (!(value >= min && value <= max)) throw new Error(`Відступ чашки TB має бути від ${min} до ${max} мм.`);
      return { ...state.choice, installation: { ...state.choice.installation, cupEdgeDistance: value } };
    });
  });
  add.addEventListener('click', () => change(state => {
    const taken = [0, ...state.pair.positions, state.door.length].sort((a, b) => a - b);
    let at = 0;
    for (let i = 1; i < taken.length - 1; i++) if (taken[i + 1] - taken[i] > taken[at + 1] - taken[at]) at = i;
    return options(state, { positions: [...state.pair.positions, Math.round((taken[at] + taken[at + 1]) / 2)] });
  }));
  remove.addEventListener('click', () => change(state => removeFacadeHinges(state.choice, state.door.id)));
  facade.addEventListener('change', () => {
    chosenDoor = facade.value;
    result.textContent = '';
    api.selectDoor(api.getSelected().id, facade.value);
  });
  show.addEventListener('click', () => {
    drilling.hidden = false;
    api.showDrilling();
    refresh();
  });

  function refreshCompatibility(state) {
    if (!state?.door) return;
    try {
      options(state, { side: side.value, positions: state.pair?.positions ?? defaultHingePositions(state.door.length, requestedCount() || hingeLimits.defaultCount) });
      const overlay = facadeOverlays(state.door, state.parts, api.getCenter(state.product))[side.value];
      compatibility.textContent = `Сумісно: фасад ${mm(state.door.thickness)} мм, накладання на боковину ${mm(overlay)} мм.`;
      apply.disabled = false;
    } catch (error) {
      compatibility.textContent = `Несумісно. ${error.message}`;
      apply.disabled = true;
    }
  }

  function refreshSection(state) {
    const doors = state?.doors ?? [];
    facade.replaceChildren();
    for (const door of doors) make('option', api.partName(state.product, door.id), facade, { value: door.id });
    facade.disabled = !doors.length;
    body.hidden = !doors.length;
    if (!doors.length) {
      info.textContent = 'У вибраному корпусі немає фасадів-дверей. Виберіть корпус із дверима.';
      return;
    }
    const { product, door, choice, pair, installation } = state;
    facade.value = door.id;
    info.textContent = `${api.partName(product, door.id)}: ${mm(door.length)} × ${mm(door.width)} × ${mm(door.thickness)} мм`;
    count.value = String(pair?.positions.length ?? hingeLimits.defaultCount);
    side.value = pair?.side ?? suggestedHingeSide(door, state.parts, api.getCenter(product));
    setback.value = String(choice?.installation?.cupEdgeDistance ?? hingeReference.cupEdgeDistance);
    positions.replaceChildren();
    for (const [index, height] of (pair?.positions ?? []).entries()) {
      const row = make('div', '', positions, { class: 'hinge-position' });
      const input = field(row, `Петля ${index + 1}: висота центра від низу фасаду, мм`, 'input',
        { type: 'number', step: '0.5', 'data-hinge-position': String(index) });
      input.value = String(height);
      input.addEventListener('change', () => change(current => {
        const next = current.pair.positions.map((value, i) => i === index ? (input.value === '' ? NaN : Number(input.value)) : value);
        return options(current, { positions: next });
      }));
      const drop = button('Прибрати', row);
      drop.setAttribute('data-remove-hinge', String(index));
      drop.addEventListener('click', () => change(current => removeFacadeHinges(current.choice, current.door.id, height)));
    }
    if (!pair) make('p', 'Висоти петель з’являться після призначення.', positions, { class: 'note' });
    add.disabled = !pair || pair.positions.length >= 10;
    remove.disabled = !pair;
    const report = installation.pairs.find(item => item.doorId === door.id);
    const model = report?.model;
    const overlay = facadeOverlays(door, state.parts, api.getCenter(product))[side.value];
    values.textContent = model
      ? `З моделі: накладання ${mm(model.overlay)} мм, зазор до корпуса ${mm(model.frontGap)} мм, низ фасаду вище низу боковини на ${mm(model.bottomOffset)} мм, товщина фасаду ${mm(model.doorThickness)} мм, боковини ${mm(model.sideThickness)} мм. Планка: 37 мм від передньої крайки, отвори через 32 мм.`
      : `З моделі: накладання на вибрану боковину ${overlay === null ? 'не визначене' : `${mm(overlay)} мм`}, товщина фасаду ${mm(door.thickness)} мм.`;
    refreshCompatibility(state);

    statuses.replaceChildren();
    const state_ = report ? calculationText[report.status] : null;
    make('li', !pair ? 'Розрахунок присадки: петлі фасаду не призначені.'
      : !report ? `Розрахунок присадки: неможливий. ${installation.reason}`
        : `Розрахунок присадки: ${state_}, дійсних отворів: ${report.operationCount}.`, statuses);
    const motion = api.motionIssues(product, door);
    make('li', motion.length
      ? `Перевірка руху (габаритна): зауважень ${motion.length}. Кінематика петлі не перевіряється.`
      : 'Перевірка руху (габаритна): конфліктів фасаду не виявлено. Кінематика петлі не перевіряється.', statuses);
    make('li', productionText, statuses);
    messages.replaceChildren();
    if (report) for (const text of hingeProblems({ pairs: [report] }, id => api.partName(product, id))) make('li', text, messages);
    show.disabled = !choice?.installation;
  }

  function describe(product, op, container) {
    const isDoor = op.article === hingeReference.hinge;
    const list = make('dl', '', container, { id: 'hinge-operation-details' });
    const row = (term, text) => { make('dt', term, list); make('dd', text, list); };
    row('Деталь', api.partName(product, op.partId));
    row('Операція', `${op.kind}, глухий отвір · ${op.article}`);
    row('Сторона свердління', isDoor ? 'внутрішня (тильна) сторона фасаду' : 'внутрішня сторона боковини');
    row('Координати', `X ${mm(op.x)} мм, Y ${mm(op.y)} мм (${op.anchor})`);
    row('Діаметр × глибина', `Ø${mm(op.diameter)} × ${mm(op.depth)} мм`);
    row('Точка в корпусі, мм', op.point.map(mm).join('; '));
    row('Статус розрахунку', op.status === 'VALIDATED' ? 'VALIDATED: правило звірене з джерелом' : `${op.status}: потрібна перевірка`);
    row('Джерело', `${op.source.document} · ${op.source.version} · ${op.source.locator}`);
    if (op.discrepancy) row('Розбіжність джерел',
      `${op.discrepancy.document}, ${op.discrepancy.locator}: ${mm(op.discrepancy.depth)} мм проти ${mm(op.depth)} мм. ${op.discrepancy.reason} Глибина ${mm(op.depth)} мм застосована для пробної присадки.`);
    row('Виробництво', 'не підтверджене');
  }

  function refreshDrilling(state) {
    if (drilling.hidden) return;
    const scroll = drilling.scrollTop;
    drilling.replaceChildren();
    const head = make('div', '', drilling, { class: 'hinge-drilling-head' });
    make('h3', `Присадка петель${state ? ` · ${state.product.name}` : ''}`, head);
    button('Закрити', head, 'hinge-drilling-close').addEventListener('click', () => {
      drilling.hidden = true;
      api.clearOperation();
    });
    const installation = state?.installation;
    if (!state?.choice?.installation) {
      make('p', 'Для вибраного корпуса петлі не призначені.', drilling);
      return;
    }
    const total = kind => installation.operations.filter(op => op.kind === kind).length;
    make('p', `Дійсні операції: ${installation.operations.length}. Чашки: ${total('чашка')} · кріплення чашок: ${total('кріплення чашки')} · кріплення планок: ${total('кріплення планки')}.`, drilling, { id: 'hinge-drilling-summary' });
    const problems = make('ul', '', drilling, { id: 'hinge-drilling-problems' });
    const name = id => api.partName(state.product, id);
    for (const text of installation.pairs.length ? hingeProblems(installation, name) : [installation.reason]) make('li', text, problems);
    const focused = api.focusedOperation();
    const current = installation.operations.find(op => op.id === focused);
    if (current) describe(state.product, current, drilling);
    for (const partId of new Set(installation.operations.map(op => op.partId))) {
      const own = installation.operations.filter(op => op.partId === partId);
      make('h4', `${name(partId)} · отворів: ${own.length}`, drilling);
      for (const op of own) {
        const entry = button(`${op.kind} · внутрішня сторона · X ${mm(op.x)} · Y ${mm(op.y)} · Ø${mm(op.diameter)} × ${mm(op.depth)} мм`, drilling);
        entry.setAttribute('data-operation', op.id);
        entry.setAttribute('aria-pressed', String(op.id === focused));
        entry.addEventListener('click', () => api.showOperation(state.product.id, op));
      }
    }
    drilling.scrollTop = scroll;
  }

  function refresh() {
    const state = context();
    if (state?.product.id !== undefined && result.dataset?.product !== state.product.id) {
      result.textContent = '';
      if (result.dataset) result.dataset.product = state.product.id;
    }
    refreshSection(state);
    refreshDrilling(state);
  }

  return { section, drilling, refresh };
}
