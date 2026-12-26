import { parseModuleCommand } from './assistant.mjs';

export function mountAiPreview(document, toolbar, sidebar, { preview }) {
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.textContent = 'AI · нижня шафа';
  toggle.setAttribute('aria-controls', 'ai-preview-panel');
  toggle.setAttribute('aria-expanded', 'false');
  const panel = document.createElement('form');
  panel.id = 'ai-preview-panel';
  panel.className = 'input-source-panel';
  panel.hidden = true;
  const heading = document.createElement('h3');
  heading.textContent = 'AI · нижня шафа';
  const label = document.createElement('label');
  label.textContent = 'Команда: ширина × висота × глибина, мм';
  const input = document.createElement('textarea');
  input.name = 'command'; input.maxLength = 500; input.rows = 3;
  label.append(input);
  const submit = document.createElement('button');
  submit.type = 'submit'; submit.className = 'primary'; submit.textContent = 'Попередній перегляд'; submit.disabled = true;
  const status = document.createElement('p');
  status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  status.textContent = 'Введіть команду, наприклад: Створи нижню шафу 600 × 720 × 560 мм.';
  panel.append(heading, label, submit, status);
  toolbar.append(toggle); sidebar.prepend(panel);
  toggle.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) input.focus();
  });
  input.addEventListener('input', () => { submit.disabled = !input.value.trim(); });
  panel.addEventListener('submit', event => {
    event.preventDefault();
    const parsed = parseModuleCommand(input.value);
    if (parsed.errors) { status.textContent = parsed.errors.join(' '); return; }
    try {
      const result = preview(parsed.args);
      status.textContent = result?.errors?.join(' ') || 'Перевірте попередній перегляд.';
    } catch (error) { status.textContent = error.message || 'Не вдалося створити перегляд.'; }
  });
  return { panel, toggle };
}
