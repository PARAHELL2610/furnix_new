import { partLabel } from './part-labels.mjs';
// The wizard panel shown in the left sidebar while a draft is previewed in the 3D view.
const CREATE_FIELDS = [
  ['name', 'Назва', 'text'], ['width', 'Ширина, мм', 'number'], ['height', 'Висота, мм', 'number'],
  ['depth', 'Глибина, мм', 'number'], ['shelves', 'Полиці', 'number'], ['doors', 'Фасади', 'number'], ['drawers', 'Шухляди', 'number'],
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
  root.setAttribute('aria-label', 'Попередній перегляд зміни');
  const title = element('h3', root);
  const fields = element('div', root);
  const body = element('div', root);
  body.setAttribute('aria-live', 'polite');
  const actions = element('div', root, undefined, 'source-actions');
  const confirm = element('button', actions, undefined, 'primary');
  confirm.type = 'button';
  confirm.dataset.wizard = 'apply';
  const back = element('button', actions, 'Скасувати');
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
    element('h4', body, 'Що зміниться');
    element('p', body, `Деталі: ${description.count.from} → ${description.count.to}`);
    if (description.removed.length) element('p', body, `Видаляються: ${joined(description.removed.map(partLabel))}`);
    if (description.added.length) element('p', body, `Додаються: ${joined(description.added.map(partLabel))}`);
    if (description.resized.length) element('p', body, `Змінюють розмір: ${joined(description.resized.map(partLabel))}`);
    list('Потребує уваги', [
      ...description.lostOperations.map(name => `Операція «${name}» втратить ціль.`),
      ...description.removedJoints.map(name => `З’єднання «${name}» буде видалено.`),
      ...(description.removedFasteners ? [`Буде видалено компонентів кріплення: ${description.removedFasteners}.`] : []),
      ...description.brokenJoints.map(name => `З’єднання «${name}» розірветься.`),
      ...description.newIssues,
    ], 'error');
  }

  function showEdits(description, chosen) {
    if (!description.manualEdits.length) return;
    element('h4', body, 'Ваші ручні правки');
    for (const edit of description.manualEdits) {
      const group = element('fieldset', body);
      element('legend', group, partLabel(edit.name));
      for (const [value, text] of [
        ['keep', `Залишити: ${edit.values.map(item => `${item.label} ${item.kept}`).join(', ')}`],
        ['recalculate', `Перерахувати: ${edit.values.map(item => `${item.label} ${Math.round(item.recalculated * 1000) / 1000}`).join(', ')}`],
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

  function showFields(values, readOnly) {
    if (!fields.childElementCount) {
      for (const [name, text, type] of CREATE_FIELDS) {
        const label = element('label', fields, text);
        const input = element('input', label);
        input.type = type;
        input.name = name;
        input.addEventListener('change', () => setField(name, type === 'number' ? Number(input.value) : input.value));
      }
    }
    const inputs = fields.querySelectorAll ? [...fields.querySelectorAll('input')] :
      fields.children.flatMap(label => [...(label.children ?? [])]);
    for (const input of inputs) {
      input.value = String(values[input.name] ?? '');
      input.readOnly = !!readOnly;
      input.disabled = false;
    }
  }

  return {
    root,
    show(view) {
      root.hidden = false;
      title.textContent = view.title;
      confirm.textContent = view.readOnly ? 'Застосувати' : { create: 'Створити', replace: 'Замінити' }[view.kind] ?? 'Застосувати';
      confirm.disabled = !!view.errors.length;
      body.replaceChildren();
      if (view.kind !== 'change') showFields(view.values, view.readOnly);
      list('Зміна неможлива', view.errors, 'error');
      if (view.readOnly) {
        element('p', body, `Тип: ${view.moduleTypeLabel ?? 'нижня шафа'}`);
        list('Деталі попереднього перегляду', view.previewParts ?? []);
      }
      if (!view.description) return;
      if (view.kind !== 'change') {
        const { count, area, neighbour, newIssues, replaced, lostOperations = [] } = view.description;
        if (view.kind === 'replace') {
          element('p', body, `Буде замінено корпус «${replaced}». Інші вироби залишаться.`);
        }
        element('h4', body, 'Буде створено');
        element('p', body, `${count} деталей, ${area.toFixed(2)} м² плит`);
        if (view.kind === 'replace') element('p', body, 'Місце: те саме, що в заміненого корпуса.');
        else if (neighbour) element('p', body, `Місце: праворуч від «${neighbour}»`);
        list('Потребує уваги', [...lostOperations.map(name => `Операція «${name}» втратить ціль.`), ...newIssues], 'error');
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
