// The wizard panel shown in the left sidebar while a draft is previewed in the 3D view.
const CREATE_FIELDS = [
  ['name', 'Название', 'text'], ['width', 'Ширина, мм', 'number'], ['height', 'Высота, мм', 'number'],
  ['depth', 'Глубина, мм', 'number'], ['shelves', 'Полки', 'number'], ['doors', 'Фасады', 'number'], ['drawers', 'Ящики', 'number'],
];

export function createChangeWizard(document, { apply, cancel, setField, setChoice }) {
  const element = (tag, parent, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    parent?.append(node);
    return node;
  };
  const root = element('section', null, undefined, 'input-source-panel');
  root.id = 'change-wizard';
  root.hidden = true;
  root.setAttribute('aria-label', 'Предпросмотр изменения');
  const title = element('h3', root);
  const fields = element('div', root);
  const body = element('div', root);
  body.setAttribute('aria-live', 'polite');
  const actions = element('div', root, undefined, 'source-actions');
  const confirm = element('button', actions, undefined, 'primary');
  confirm.type = 'button';
  confirm.dataset.wizard = 'apply';
  const back = element('button', actions, 'Отмена');
  back.type = 'button';
  back.dataset.wizard = 'cancel';
  confirm.addEventListener('click', () => apply());
  back.addEventListener('click', () => cancel());

  const list = (heading, items, className) => {
    if (!items.length) return;
    element('h4', body, heading);
    const holder = element('ul', body, undefined, className);
    for (const item of items) element('li', holder, item);
  };
  const joined = names => names.join(', ');

  function showChange(description) {
    for (const change of description.parameters) element('p', body, `${change.label}: ${change.from} → ${change.to}`);
    element('h4', body, 'Что изменится');
    element('p', body, `Детали: ${description.count.from} → ${description.count.to}`);
    if (description.removed.length) element('p', body, `Удаляются: ${joined(description.removed)}`);
    if (description.added.length) element('p', body, `Добавляются: ${joined(description.added)}`);
    if (description.resized.length) element('p', body, `Меняют размер: ${joined(description.resized)}`);
    list('Требует внимания', [
      ...description.lostOperations.map(name => `Операция «${name}» потеряет цель.`),
      ...description.removedJoints.map(name => `Соединение «${name}» будет удалено.`),
      ...(description.removedFasteners ? [`Будет удалено компонентов крепежа: ${description.removedFasteners}.`] : []),
      ...description.brokenJoints.map(name => `Соединение «${name}» разорвётся.`),
      ...description.newIssues,
    ], 'error');
  }

  function showEdits(description, chosen) {
    if (!description.manualEdits.length) return;
    element('h4', body, 'Ваши ручные правки');
    for (const edit of description.manualEdits) {
      const group = element('fieldset', body);
      element('legend', group, edit.name);
      for (const [value, text] of [
        ['keep', `Оставить: ${edit.values.map(item => `${item.label} ${item.kept}`).join(', ')}`],
        ['recalculate', `Пересчитать: ${edit.values.map(item => `${item.label} ${Math.round(item.recalculated * 1000) / 1000}`).join(', ')}`],
      ]) {
        const label = element('label', group);
        const input = element('input', label);
        input.type = 'radio';
        input.name = `wizard-edit-${edit.partId}`;
        input.value = value;
        input.checked = (value === 'recalculate') === chosen.has(edit.partId);
        label.append(` ${text}`);
        input.addEventListener('change', () => setChoice(edit.partId, value === 'recalculate'));
      }
    }
  }

  function showFields(values) {
    if (fields.childElementCount) return;
    for (const [name, text, type] of CREATE_FIELDS) {
      const label = element('label', fields, text);
      const input = element('input', label);
      input.type = type;
      input.name = name;
      input.value = String(values[name] ?? '');
      input.addEventListener('change', () => setField(name, type === 'number' ? Number(input.value) : input.value));
    }
  }

  return {
    root,
    show(view) {
      root.hidden = false;
      title.textContent = view.title;
      confirm.textContent = view.kind === 'create' ? 'Создать' : 'Применить';
      confirm.disabled = !!view.errors.length;
      body.replaceChildren();
      if (view.kind === 'create') showFields(view.values);
      list('Изменение невозможно', view.errors, 'error');
      if (!view.description) return;
      if (view.kind === 'create') {
        const { count, area, neighbour, newIssues } = view.description;
        element('h4', body, 'Будет создано');
        element('p', body, `${count} деталей, ${area.toFixed(2)} м² плит`);
        if (neighbour) element('p', body, `Место: справа от «${neighbour}»`);
        list('Требует внимания', newIssues, 'error');
      } else {
        showChange(view.description);
        showEdits(view.description, view.chosen);
      }
    },
    hide() {
      root.hidden = true;
      fields.replaceChildren();
      body.replaceChildren();
    },
  };
}
