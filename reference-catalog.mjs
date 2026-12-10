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
    <p class="note">Знайдену картку можна зберегти як довідкове посилання. Для Hardware BOM призначте фурнітуру в параметрах корпуса або відповідного вузла.</p>
    <label>Тип<select id="reference-kind"></select></label>
    <label>Пошук за назвою, артикулом або виробником<input id="reference-search" type="search"></label>
    <p id="reference-search-status" class="note" role="status"></p>
    <label>Позиція<select id="reference-card"></select></label>
    <p id="reference-source" class="note"></p>
    <label>Цільова деталь<select id="reference-part"></select></label>
    <label id="reference-side-label">Сторона деталі<select id="reference-side"></select></label>
    <button class="primary" type="button" id="reference-assign" disabled>Зберегти довідкове посилання</button>
    <p id="reference-status" class="note" role="status"></p>
    <label>Збережене посилання для видалення<select id="reference-links"></select></label>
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
    const normalize = value => String(value ?? '').toLowerCase();
    const exact = card => Boolean(search) && normalize(card.article) === search;
    const hits = [...cards.values()].filter(card =>
      [card.name, card.article, card.product_id, card.manufacturer, card.supplier].some(value =>
        normalize(value).includes(search)));
    const matching = hits.filter(card => card.kind === kind).sort((a, b) => Number(exact(b)) - Number(exact(a)));
    const exactHere = matching.filter(exact);
    const otherKinds = [...new Set(hits.filter(exact).map(card => card.kind))].filter(value => value !== kind);
    const searchNotes = [];
    if (search && cards.size) {
      searchNotes.push(exactHere.length ? `Точних збігів: ${exactHere.length}.` : 'Точного артикула в обраному типі немає.');
      if (otherKinds.length) searchNotes.push(`Точний артикул є в інших типах: ${otherKinds.map(value => referenceKinds[value] || value).join(', ')}.`);
      if (matching.length > exactHere.length) searchNotes.push(`Інших збігів за текстом: ${matching.length - exactHere.length}.`);
      if (!hits.length) searchNotes.push('У базі збігів немає.');
    }
    field('search-status').textContent = searchNotes.join(' ');
    options(field('card'), [['','Виберіть позицію'], ...matching.map(card =>
      [card.id, [title(card), card.manufacturer].filter(Boolean).join(' · ')])]);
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
    field('source').textContent = card ? [card.manufacturer, card.variant, card.source.report, card.source.locator, card.dimensions_mm?.join(' × '),
      card.occurrences ? `Застосувань у джерелах: ${card.occurrences}` : ''].filter(Boolean).join(' · ') : '';
    options(field('links'), [['','Виберіть збережене посилання'], ...links.map(item => [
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
  field('search').addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    refresh();
    const matches = [...field('card').options].slice(1);
    if (matches.length) field('card').focus();
  });
  field('assign').addEventListener('click', () => {
    const {cabinet, links, link, reason} = refresh();
    if (reason) return;
    try {
      api.update(cabinet, [...links, link]);
      refresh();
      field('status').textContent = 'Довідкове посилання збережено.';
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
