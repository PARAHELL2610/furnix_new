// Move existing controls rather than recreating them, preserving values and listeners.
export function mountWorkspaceNavigation({ document, main, sidebar, sections, actions = [], onSelect = () => {} }) {
  const nav = document.createElement('nav');
  nav.id = 'workspace-navigation';
  nav.setAttribute('aria-label', 'Разделы проекта');
  const tabs = document.createElement('div');
  tabs.className = 'workspace-section-tabs';
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Инструменты проектирования');
  nav.append(tabs);
  const entries = sections.map(({ id, label, nodes, labelledBy }) => {
    const button = labelledBy ? null : document.createElement('button');
    if (button) {
      button.type = 'button';
      button.id = `workspace-tab-${id}`;
      button.textContent = label;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', `workspace-section-${id}`);
      tabs.append(button);
    }
    const content = document.createElement('section');
    content.id = `workspace-section-${id}`;
    content.className = 'workspace-section';
    content.setAttribute('role', button ? 'tabpanel' : 'region');
    content.setAttribute('aria-labelledby', labelledBy || button.id);
    for (const node of nodes.filter(Boolean)) content.append(node);
    sidebar.append(content);
    return { id, button, content };
  });
  const tabEntries = entries.filter(entry => entry.button);
  function select(id, notify = true) {
    const entry = entries.find(item => item.id === id);
    if (!entry) return;
    for (const item of entries) {
      const active = item === entry;
      item.content.hidden = !active;
      if (item.button) {
        item.button.setAttribute('aria-selected', String(active));
        item.button.tabIndex = active || (!entry.button && item === tabEntries[0]) ? 0 : -1;
      }
    }
    sidebar.scrollTop = 0;
    if (notify) onSelect(id);
  }
  for (const entry of tabEntries) entry.button.addEventListener('click', () => select(entry.id));
  tabs.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const index = tabEntries.findIndex(item => item.button === event.target);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabEntries.length - 1
      : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabEntries.length) % tabEntries.length;
    tabEntries[next].button.focus();
    select(tabEntries[next].id);
  });
  const commands = document.createElement('div');
  commands.className = 'workspace-quick-actions';
  commands.setAttribute('role', 'group');
  commands.setAttribute('aria-label', 'Действия с выбранным элементом');
  for (const action of actions) commands.append(action);
  nav.append(commands);
  main.prepend(nav);
  select(entries[0].id, false);
  return { select, nav };
}
