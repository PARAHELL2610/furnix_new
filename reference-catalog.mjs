export const referenceKinds = {
  lift: 'Підйомники', hinge: 'Петлі', hinge_arm_cover: 'Заглушки плеча петлі',
  hinge_cup_cover: 'Заглушки чашки петлі', mounting_plate: 'Монтажні планки петель',
  runner: 'Напрямні', drawer_component: 'Компоненти шухляд', profile: 'Профілі',
  cover: 'Заглушки', support: 'Опори', handle: 'Ручки', accessory: 'Аксесуари', lock: 'Замки',
  screw: 'Гвинти', self_tapping_screw: 'Саморізи', euro_screw: 'Єврогвинти',
  confirmat: 'Конфірмати', bolt: 'Болти', dowel: 'Шканти', insert: 'Вставки',
  cam: 'Ексцентрики', nut: 'Гайки', washer: 'Шайби',
  panel_xml: 'Панельні деталі', material_sheet: 'Листові матеріали', material_edge: 'Крайки',
};

const sides = {left:'Ліва', top:'Верхня', right:'Права', bottom:'Нижня'};
const requiresPart = card => ['parts', 'materials', 'edges'].includes(card.category);
const title = card => [...new Set([
  card.product_id, card.category === 'parts' ? null : card.article, card.name,
].filter(Boolean))].join(' · ');
const key = ({ cardId, partId, side }) => JSON.stringify([cardId, partId, side]);

export function referenceLinks(product) {
  const links = product?.parameters?.referenceLinks;
  return Array.isArray(links) ? links.filter(link => link && typeof link.cardId === 'string' &&
    (link.partId === null || typeof link.partId === 'string') &&
    (link.side === null || Object.hasOwn(sides, link.side))) : [];
}

export function remapReferenceLinks(source, target, ids) {
  if (!Array.isArray(source.parameters.referenceLinks)) return;
  target.parameters.referenceLinks = referenceLinks(source)
    .map(link => ({...link, partId: ids.get(link.partId) ?? link.partId}));
}

export function referenceBomRows(product, parts, cards) {
  const partIds = new Set(parts.map(part => part.id));
  return referenceLinks(product).map(link => {
    const card = cards?.get(link.cardId);
    const section = card?.category === 'parts' ? 'panelParts' : card?.category === 'fasteners' ? 'fasteners' :
      card?.kind === 'profile' ? 'profiles' :
      ['materials','edges'].includes(card?.category) ? 'materialsAndEdges' : 'systemHardware';
    const missing = link.partId && !partIds.has(link.partId);
    return {
      section, name: [card ? title(card) : link.cardId, sides[link.side]].filter(Boolean).join(' · '),
      manufacturer: card?.manufacturer ?? '', article: card?.category === 'parts' ? '' : (card?.article ?? ''),
      quantity: null, unit: '', productId: product.id, nodeId: link.partId ?? product.id,
      dimensions: card?.dimensions_mm?.join(' × ') ?? '',
      source: [card?.source.report, card?.source.locator, link.cardId,
        missing ? 'Деталь відсутня' : '', card ? 'Посилання на еталон' : 'Картка еталона недоступна'].filter(Boolean).join(' · '),
      status: 'UNVERIFIED',
    };
  });
}

export function mountReferenceCatalog(document, api) {
  const root = document.createElement('details');
  root.id = 'reference-catalog';
  root.innerHTML = `
    <summary>Зведена база еталонів</summary>
    <p class="note">Посилання до специфікації. Для монтажу, заміни матеріалу та розкрою потрібні перевірені параметри для вибраного виробу.</p>
    <label>Тип<select id="reference-kind"></select></label>
    <label>Пошук за назвою, артикулом або виробником<input id="reference-search" type="search"></label>
    <label>Позиція<select id="reference-card"></select></label>
    <p id="reference-source" class="note"></p>
    <label>Цільова деталь<select id="reference-part"></select></label>
    <label id="reference-side-label">Сторона деталі<select id="reference-side"></select></label>
    <button class="primary" type="button" id="reference-assign" disabled>Додати до специфікації</button>
    <p id="reference-status" class="note" role="status"></p>
    <label>Посилання у виробі<select id="reference-links"></select></label>
    <button type="button" id="reference-remove" aria-describedby="reference-remove-status" disabled>Прибрати посилання</button>
    <p id="reference-remove-status" class="note"></p>
  `;
  const field = id => root.querySelector('#reference-' + id);
  const options = (select, entries, value = select.value) => {
    select.replaceChildren(...entries.map(([key, text]) => {
      const option = document.createElement('option');
      option.value = key;
      option.textContent = text;
      return option;
    }));
    if (entries.some(([key]) => key === value)) select.value = value;
  };
  options(field('kind'), Object.entries(referenceKinds));
  options(field('side'), [['','Виберіть сторону'], ...Object.entries(sides)]);
  let cards = new Map(), error = '', selectedId;
  function refresh() {
    const product = api.getSelected();
    const cabinet = product?.type === 'cabinet' ? product : null;
    const search = field('search').value.trim().toLowerCase();
    const kind = field('kind').value;
    const matching = [...cards.values()].filter(card => card.kind === kind &&
      [card.name, card.article, card.product_id, card.manufacturer, card.supplier].some(value =>
        typeof value === 'string' && value.toLowerCase().includes(search)));
    options(field('card'), [['','Виберіть позицію'], ...matching.map(card => [card.id, title(card)])]);
    const card = cards.get(field('card').value);
    const part = field('part');
    options(part, [['', card && requiresPart(card) ? 'Виберіть деталь' : 'Весь виріб'],
      ...(cabinet ? api.getParts(cabinet).map(item => [item.id, api.partLabel(item.name)]) : [])],
      cabinet?.id === selectedId ? part.value : '');
    selectedId = cabinet?.id;
    const edge = kind === 'material_edge';
    field('side-label').hidden = !edge;
    const link = {cardId:field('card').value, partId:part.value || null, side:edge ? field('side').value || null : null};
    const links = referenceLinks(cabinet);
    const reason = error || (!cards.size ? 'Завантаження бази еталонів…' :
      !matching.length ? 'За цим типом і пошуком позицій немає.' :
      !cabinet ? 'Виберіть корпус.' : !card ? 'Виберіть позицію.' :
      requiresPart(card) && !link.partId ? 'Виберіть цільову деталь.' :
      edge && !link.side ? 'Виберіть сторону крайки.' :
      links.some(item => key(item) === key(link)) ? 'Посилання вже є у специфікації.' : '');
    field('status').textContent = reason || `Позицій у списку: ${matching.length}.`;
    field('assign').disabled = Boolean(reason);
    field('source').textContent = card ? [card.source.report, card.source.locator, card.dimensions_mm?.join(' × '),
      card.occurrences ? `Застосувань у джерелах: ${card.occurrences}` : ''].filter(Boolean).join(' · ') : '';
    options(field('links'), [['','Виберіть посилання'], ...links.map(item => [
      key(item), [cards.has(item.cardId) ? title(cards.get(item.cardId)) : item.cardId,
        [...part.options].find(option => option.value === item.partId)?.textContent || item.partId,
        sides[item.side]].filter(Boolean).join(' · '),
    ])]);
    field('remove').disabled = !field('links').value;
    field('remove-status').textContent = !links.length ? 'У цьому виробі немає посилань.' :
      field('remove').disabled ? 'Виберіть посилання, яке потрібно прибрати.' : '';
    return {cabinet, links, link, reason};
  }
  for (const id of ['card','part','side','links']) field(id).addEventListener('change', refresh);
  field('kind').addEventListener('change', () => {
    field('part').value = '';
    field('side').value = '';
    refresh();
  });
  field('search').addEventListener('input', refresh);
  field('assign').addEventListener('click', () => {
    const {cabinet, links, link, reason} = refresh();
    if (reason) return;
    try {
      api.update(cabinet, [...links, link]);
      refresh();
      field('status').textContent = 'Додано до єдиної специфікації.';
    } catch (failure) { field('status').textContent = failure.message; }
  });
  field('remove').addEventListener('click', () => {
    const {cabinet, links} = refresh();
    const selected = field('links').value;
    if (!selected) return;
    try {
      api.update(cabinet, links.filter(link => key(link) !== selected));
      refresh();
      field('status').textContent = 'Посилання прибрано.';
    } catch (failure) { field('status').textContent = failure.message; }
  });
  root.refresh = () => { if (root.open) refresh(); };
  root.addEventListener('toggle', root.refresh);
  root.load = async () => {
    try {
      const response = await fetch('./tech-data/reference-catalog.json');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const catalog = await response.json();
      cards = new Map(catalog.cards.map(card => [card.id, card]));
    } catch (failure) { error = `Базу еталонів не завантажено: ${failure.message}`; }
    root.refresh();
  };
  root.getCards = () => cards;
  return root;
}
