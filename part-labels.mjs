// Generated panel names are identifiers: saved projects, panel keys and machining rules find
// panels by them. They stay as they are in the data and are translated only where they are shown.
// A name that is not a generated one (for example, typed by the user) is returned unchanged.

const FIXED = Object.freeze({
  'Боковина левая': 'Боковина ліва',
  'Боковина правая': 'Боковина права',
  'Дно': 'Дно',
  'Крыша': 'Кришка',
  'Задняя стенка': 'Задня стінка',
});

const DRAWER = Object.freeze({
  'перед': 'перед',
  'зад': 'зад',
  'дно': 'дно',
  'передня конструктивна стінка': 'передня конструктивна стінка',
  'декоративний фасад': 'декоративний фасад',
  'боковина левая': 'боковина ліва',
  'боковина правая': 'боковина права',
});

export function partLabel(name) {
  if (typeof name !== 'string') return name;
  if (Object.hasOwn(FIXED, name)) return FIXED[name];
  const shelf = name.match(/^Полка( \d+)?$/);
  if (shelf) return `Полиця${shelf[1] ?? ''}`;
  const drawer = name.match(/^(Шухляда \d+) (.+)$/);
  if (drawer && Object.hasOwn(DRAWER, drawer[2])) return `${drawer[1]} ${DRAWER[drawer[2]]}`;
  return name;
}
