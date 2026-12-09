// Supplier profiles offered in the production tab. A profile converts the project data; it never owns it.
const cuttingPackage = Object.freeze({
  id: 'cutting', drilling: false, label: 'Тільки розкрій і крайка (без свердління)',
  composition: 'Деталі, матеріали, крайки по сторонах і перелік фурнітури. Свердління, пази та з’єднання не входять.',
});
const drillingPackage = Object.freeze({
  id: 'drilling', drilling: true, label: 'Розкрій, крайка і свердління',
  composition: 'Усе з пакета розкрою та кожна операція свердління. Непідтримувана або непідтверджена операція блокує пакет.',
});

export const manufacturingProfiles = Object.freeze([
  Object.freeze({
    id: 'kronas', supplier: 'KRONAS', program: 'KRONAS MASTER 3D', format: 'Universal JSON', version: '1.0',
    adapter: true, packages: Object.freeze([cuttingPackage, drillingPackage]),
    status: 'Налаштований частково: локальна перевірка та контрольний імпорт розкрою. Виробничий експорт не налаштований.',
    source: 'Специфікація Universal JSON v1.0 та технічні уточнення KRONAS від 08.12.2026.',
    supports: Object.freeze([
      ['Деталі', 'Чистові габарити по X та Y, товщина, матеріал, кількість. Розміри й координати в мм, до 3 десяткових знаків.'],
      ['Крайка', 'Так: по чотирьох сторонах. Фізичну орієнтацію сторін контрольним імпортом не перевірено.'],
      ['Фурнітура', 'Перелік: артикул, назва, одиниця, кількість. Без прив’язки до виробу — формат її не має.'],
      ['Свердління', 'FURNIX передає лише лицьові отвори деталі з явними локальними координатами. Присадка петель, пази та з’єднання не передаються.'],
    ]),
    missing: Object.freeze([
      'Підтвердження KRONAS, що файл FURNIX успішно імпортується (контрольного імпорту не було).',
      'Контрольна деталь із тильними й торцевими отворами для звірки перетворення координат FURNIX.',
      'Технологічні обмеження обраної філії та параметри клею для крайкованих деталей.',
      'Підтверджені артикули для матеріалів, крайок і фурнітури поточного проєкту. KRONAS підтвердив матеріал 119026, 18 мм.',
    ]),
    drillingMissing: Object.freeze([
      'Глибина отворів під планку 173H7100: 3 мм (підтвердження Blum Україна) проти 11,5 мм у PDF проєкту.',
      'Довжина саморіза планки та пробна присадка на матеріалі.',
    ]),
  }),
  Object.freeze({
    id: 'viyar', supplier: 'ВІЯР', program: 'ViyarPro', format: 'не визначено', version: '—',
    adapter: false, packages: Object.freeze([cuttingPackage, drillingPackage]),
    status: 'Профіль не налаштований.',
    source: 'tech-data/manufacturing-profiles.json: reviewStatus = unconfigured. Окремий CSV ViyarPro доступний у меню «Експорт» і цим профілем не перевіряється.',
    supports: Object.freeze([['Деталі', 'Не налаштовано.'], ['Крайка', 'Не налаштовано.'], ['Фурнітура', 'Не налаштовано.'], ['Свердління', 'Не налаштовано.']]),
    missing: Object.freeze(['Специфікація формату пакета або перевірений приклад від постачальника.', 'Технологічні обмеження та правила присадки постачальника.']),
    drillingMissing: Object.freeze([]),
  }),
  Object.freeze({
    id: 'own', supplier: 'Власне виробництво', program: 'не вибрана', format: 'не визначено', version: '—',
    adapter: false, packages: Object.freeze([cuttingPackage, drillingPackage]),
    status: 'Профіль не налаштований.',
    source: 'tech-data/manufacturing-profiles.json: reviewStatus = unconfigured.',
    supports: Object.freeze([['Деталі', 'Не налаштовано.'], ['Крайка', 'Не налаштовано.'], ['Фурнітура', 'Не налаштовано.'], ['Свердління', 'Не налаштовано.']]),
    missing: Object.freeze(['Верстат або програма-отримувач і формат її файлів.', 'Пропил, обрізка листа, мінімальні розміри та правила присадки.']),
    drillingMissing: Object.freeze([]),
  }),
]);
