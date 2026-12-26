const CHOICES = Object.freeze({ clean: 'clean', continue: 'continue', cancel: 'cancel' });

export function createProjectStartDialog(document, { onClean, onContinue, onCancel = () => {} }) {
  const root = document.createElement('dialog');
  root.id = 'project-start-dialog';
  root.setAttribute('aria-labelledby', 'project-start-dialog-title');
  const form = document.createElement('form');
  form.method = 'dialog';
  form.className = 'project-start-dialog-form';
  const heading = document.createElement('h2');
  heading.id = 'project-start-dialog-title';
  heading.textContent = 'Новий проєкт';
  const message = document.createElement('p');
  message.textContent = 'У поточному вікні вже є конструкція. Виберіть, що зробити далі.';
  const actions = document.createElement('div');
  actions.className = 'source-actions';
  const makeButton = (choice, text, primary = false) => {
    const button = document.createElement('button');
    button.type = 'button';
    if (primary) button.className = 'primary';
    button.dataset.projectChoice = choice;
    button.textContent = text;
    actions.append(button);
    return button;
  };
  makeButton(CHOICES.clean, 'Почати чистий проєкт', true);
  makeButton(CHOICES.continue, 'Продовжити поточний проєкт');
  makeButton(CHOICES.cancel, 'Скасувати');
  form.append(heading, message, actions);
  root.append(form);
  document.body.append(root);

  const close = () => {
    if (typeof root.close === 'function') root.close();
    root.hidden = true;
  };
  const choose = choice => {
    close();
    if (choice === CHOICES.clean) onClean();
    else if (choice === CHOICES.continue) onContinue();
    else onCancel();
  };
  actions.querySelectorAll('[data-project-choice]').forEach(button => {
    button.addEventListener('click', () => choose(button.dataset.projectChoice));
  });

  return {
    root,
    requestStart(hasProject) {
      if (!hasProject) {
        onClean();
        return false;
      }
      root.hidden = false;
      if (typeof root.showModal === 'function' && !root.open) root.showModal();
      return true;
    },
    close,
  };
}
