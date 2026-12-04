import { hardwareCatalogItems, hardwareCatalogSources, hardwareItemKey } from "./hardware-catalog.mjs";
import { HAFELE_SERIES, HAFELE_COLORS, calculateHafele, estimateHafeleMass, getHafeleDimensionX } from "./hafele-free-space.js";
import { mountFreeFlap315 } from "./hafele-free-flap.js";
import { compareRestored, matchingCandidate, planRestore, restorableSystems, restoreReport } from "./lift-restore.mjs";
import { mountFreeFlap17 } from "./hafele-free-flap-17.js";

export const LIFT_MATERIALS = Object.freeze({
  chipboard: Object.freeze({ name: "ДСП 18–19 мм", massKgPerM2: 15.1 }),
  mdf: Object.freeze({ name: "МДФ 19 мм", massKgPerM2: 17.1 }),
});

export const LIFT_THRESHOLDS = Object.freeze({
  300: Object.freeze([4.2, 5.6, 7.1, 8.8]),
  400: Object.freeze([3.3, 4.7, 5.8, 6.9]),
  500: Object.freeze([2.4, 3.2, 4.0, 4.9]),
  600: Object.freeze([1.6, 2.1, 2.9, 3.2]),
});
export const LIFT_FORCES = Object.freeze([60, 80, 100, 120]);
export const LIFT_ARTICLES = Object.freeze({
  60: Object.freeze({ white: "83425", silver: "83426" }),
  80: Object.freeze({ white: "83427", silver: "83428" }),
  100: Object.freeze({ white: "83421", silver: "83422" }),
  120: Object.freeze({ white: "83423", silver: "83424" }),
});

function parseDimension(value) {
  if (typeof value === "number") return Number.isFinite(value) ? { value } : { error: "Введіть коректне число" };
  if (typeof value !== "string") return { error: "Введіть коректне число" };
  const text = value.trim();
  if (!text) return { empty: true };
  if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(text)) return { error: "Введіть коректне число" };
  const number = Number(text.replace(",", "."));
  return Number.isFinite(number) ? { value: number } : { error: "Введіть коректне число" };
}

export function selectLiftHeightColumn(heightMm) {
  if (!Number.isFinite(heightMm) || heightMm < 300 || heightMm > 600) return null;
  if (heightMm === 300) return 300;
  if (heightMm <= 400) return 400;
  if (heightMm <= 500) return 500;
  return 600;
}

export function selectLiftForce(massKg, heightColumnMm) {
  const thresholds = LIFT_THRESHOLDS[heightColumnMm];
  if (!thresholds || !Number.isFinite(massKg) || massKg < 0) return null;
  for (let i = 0; i < thresholds.length; i += 1) {
    if (massKg < thresholds[i]) return LIFT_FORCES[i];
  }
  return null;
}

export function calculateLift({ material, heightMm, widthMm, color = "white" } = {}) {
  const base = { status: "incomplete", material, heightMm: null, widthMm: null, areaM2: null, massKg: null, selectedHeightColumnMm: null };
  const h = parseDimension(heightMm);
  const w = parseDimension(widthMm);
  if (h.empty || w.empty) return { ...base, status: "incomplete", errorCode: "incomplete", errorText: "Введіть висоту та ширину фасаду" };
  if (h.error || w.error) return { ...base, status: "invalid", errorCode: "invalid-number", errorText: "Введіть коректне число" };
  if (!LIFT_MATERIALS[material]) return { ...base, status: "invalid", errorCode: "unknown-material", errorText: "Виберіть матеріал фасаду" };
  const height = h.value;
  const width = w.value;
  if (height < 300 || height > 600) return { ...base, status: "invalid", heightMm: height, widthMm: width, errorCode: "height-out-of-range", errorText: "Висота має бути від 300 до 600 мм" };
  if (width < 300) return { ...base, status: "invalid", heightMm: height, widthMm: width, errorCode: "width-out-of-range", errorText: "Ширина має бути не меншою за 300 мм" };
  const areaM2 = height * width / 1_000_000;
  const massKg = areaM2 * LIFT_MATERIALS[material].massKgPerM2;
  if (!Number.isFinite(areaM2) || !Number.isFinite(massKg)) return { ...base, status: "invalid", heightMm: height, widthMm: width, errorCode: "numeric-range", errorText: "Розміри виходять за числовий діапазон розрахунку" };
  const selectedHeightColumnMm = selectLiftHeightColumn(height);
  const forceN = selectLiftForce(massKg, selectedHeightColumnMm);
  if (forceN === null) return { ...base, status: "noMatch", heightMm: height, widthMm: width, areaM2, massKg, selectedHeightColumnMm, legacyResult: 0, errorCode: "no-match", errorText: "У межах таблиці GIFF Alto придатне зусилля не знайдене" };
  const articles = LIFT_ARTICLES[forceN];
  return { status: "calculated", material, heightMm: height, widthMm: width, areaM2, massKg, selectedHeightColumnMm, forceN, quantity: 2, articles: { ...articles }, selectedArticle: articles[color] || null, color };
}

function esc(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

export function mountLiftCalculator(host, liftStorage = {}) {
  const savedCalculations = () => liftStorage.getCalculations?.() || [];
  const specificationItems = () => liftStorage.getSpecificationItems?.() || [];
  let currentCalculation = null;
  host.innerHTML = `
    <section class="lift-card" aria-labelledby="lift-heading">
      <h1 id="lift-heading">Підйомники</h1>
      <label class="lift-system-label">Система підйомників<select id="lift-system"><option value="giff">GIFF Alto</option><option value="hafele">Häfele Free Space</option><option value="hafele-free-flap">Häfele Free Flap</option><option value="blum">BLUM AVENTOS</option></select></label>
      <section id="lift-blum-panel" hidden>
        <h2>BLUM AVENTOS</h2>
        <label>Модель / артикул<select id="lift-blum-model" disabled></select></label>
        <p id="lift-blum-status" role="status"></p>
        <p class="note">Довідник BLUM ProDS 3.6.5. Для автоматичного підбору за розмірами та масою фасаду потрібна перевірена конфігурація ProDS.</p>
      </section>
      <div id="lift-giff-panel">
      <h2>GIFF Alto</h2>
      <p class="lift-intro">Підбір за масою фасаду та таблицею зусиль із наданого XLSX.</p>
      <div class="lift-grid">
        <label>Матеріал фасаду
          <select id="lift-material"><option value="chipboard">ДСП 18–19 мм — за вихідним XLSX</option><option value="mdf">МДФ 19 мм</option></select>
        </label>
        <label>Висота фасаду, мм<input id="lift-height" type="number" min="300" max="600" step="any" inputmode="decimal"></label>
        <label>Ширина фасаду, мм<input id="lift-width" type="number" min="300" step="any" inputmode="decimal"></label>
        <label>Колір підйомника
          <select id="lift-color"><option value="white">Білий</option><option value="silver">Срібло</option></select>
        </label>
      </div>
      <div id="lift-result" class="lift-result" role="status" aria-live="polite">Введіть висоту та ширину фасаду</div>
      <details class="lift-method"><summary>Таблиця підбору та методика</summary>
        <div class="lift-table-wrap"><table><thead><tr><th>Зусилля, N</th><th>Висота 300 мм</th><th>400 мм</th><th>500 мм</th><th>600 мм</th></tr></thead><tbody>${LIFT_FORCES.map((force, index) => `<tr><th>${force}</th>${[300, 400, 500, 600].map((height) => `<td>${LIFT_THRESHOLDS[height][index].toLocaleString("ru-RU", { maximumFractionDigits: 1 })} кг</td>`).join("")}</tr>`).join("")}</tbody></table></div>
        <p>Пороги строгі: за рівності порогу вибирається наступний ступінь. Висота 300 мм використовує колонку 300; далі використовуються найближчі верхні ступені 400, 500 і 600 мм без інтерполяції.</p>
        <p>Для ДСП вихідна книга вказує блок «ДСП 18–19 мм», але коефіцієнт 15,1 кг/м² підписаний як ЛДСП 18 мм. Окремого коефіцієнта для 19 мм у книзі немає; тут використовується саме вказане значення.</p>
        <p>Розрахунок не враховує ручки, скло, оздоблення, фурнітуру, запас, кут відкривання та монтажну геометрію. Вихідна книга задає два підйомники на фасад.</p>
        <p class="lift-unverified">Коефіцієнти та каталог перенесені з наданого XLSX; технічна достовірність даних виробника окремо не перевірялася. Наявність, ціни та актуальність артикулів не підтверджені.</p>
      </details>
      </div>
      <div id="lift-hafele-free-flap-panel" hidden>
        <label class="lift-system-label">Серія Free Flap<select id="lift-free-flap-series"><option value="1.7">1.7 · модель C</option><option value="3.15" selected>3.15 · модель G</option></select></label>
        <div id="lift-free-flap-17-panel"></div>
        <div id="lift-free-flap-315-panel" hidden></div>
      </div>
      <div id="lift-hafele-panel" hidden>
        <h2>Häfele Free Space</h2>
        <div class="lift-grid">
          <label>Серія<select id="hafele-series"><option value="1.11">Free Space 1.11 — з ручкою</option><option value="1.8-push">Free Space 1.8 push — без ручки</option></select></label>
          <label>Висота корпуса KH, мм<input id="hafele-kh" type="number" step="any" inputmode="decimal"></label>
          <label>Ширина корпуса, мм<input id="hafele-cabinet-width" type="number" step="any" inputmode="decimal"></label>
          <label>Внутрішня глибина корпуса, мм<input id="hafele-depth" type="number" step="any" inputmode="decimal"></label>
          <label>Спосіб задання маси<select id="hafele-mass-mode"><option value="manual">Ввести підсумкову масу фасаду</option><option value="estimate">Оцінити масу панелі та ручок</option></select></label>
          <label id="hafele-manual-mass-label">Маса для підбору, кг<input id="hafele-mass" type="number" min="0" step="any" inputmode="decimal"></label>
          <label>Колір підйомника<select id="hafele-color">${Object.entries(HAFELE_COLORS).map(([code,name])=>`<option value="${code}">${name}</option>`).join("")}</select></label>
        </div>
        <div id="hafele-estimate-fields" class="lift-grid" hidden>
          <label>Висота фасаду, мм<input id="hafele-front-height" type="number" min="1" step="any" inputmode="decimal"></label>
          <label>Ширина фасаду, мм<input id="hafele-front-width" type="number" min="1" step="any" inputmode="decimal"></label>
          <label>Матеріал фасаду<select id="hafele-material"><option value="chipboard">ДСП 18–19 мм — коефіцієнт XLSX GIFF</option><option value="mdf">МДФ 19 мм — коефіцієнт XLSX GIFF</option></select></label>
          <label>Маса однієї ручки, кг<input id="hafele-handle-mass" type="number" min="0" step="any" inputmode="decimal"></label>
          <label>Додаткова маса, кг<input id="hafele-extra-mass" type="number" min="0" step="any" value="0" inputmode="decimal"></label>
        </div>
        <div class="lift-grid">
          <label>Товщина фасаду Y, мм<input id="hafele-front-thickness" type="number" step="any" inputmode="decimal"></label>
          <label>Товщина верхньої панелі, мм<input id="hafele-top-thickness" type="number" step="any" inputmode="decimal"></label>
          <label>Кут відкривання<select id="hafele-angle"><option value="107">107°</option><option value="90">90° (обмежений)</option></select></label>
          <label>Фасад<select id="hafele-front-type"><option value="solid">Суцільний</option><option value="frame">Рамковий</option></select></label>
        </div>
        <button type="button" id="hafele-select-d">Обрати Free Space 1.11 D · 372.27.502</button>
        <div id="hafele-dimension-result" class="lift-result" role="status" aria-live="polite">Укажіть товщину фасаду та верхньої панелі для довідки X/Y.</div>
        <div id="hafele-result" class="lift-result" role="status" aria-live="polite">Введіть висоту корпуса KH і масу для підбору</div>
        <details class="lift-method"><summary>Таблиці підбору, монтаж і методика</summary>
          <div id="hafele-tables"></div>
          <p>Підбір виконується лише для точної висоти KH із таблиці. Значення маси на нижній і верхній межах включається; це прийняте правило читання запису «від–до», а не оператор із PDF. При перетині діапазонів показуються всі придатні моделі.</p>
          <p>Пряме введення означає підсумкову масу для підбору; ручка повторно не додається. Оцінка використовує формулу з інструкції, стор. 3: маса панелі + 2 × маса однієї ручки. Коефіцієнти 15,1/17,1 кг/м² узяті з XLSX GIFF, а не з документів Häfele.</p>
          <h3>Монтажна довідка Free Space 1.11</h3>
          <p>Джерела: інструкція Free Space 1.11, позначення 733.23.205, редакція 05.08.2019 (файл free-space-instruction 25.pdf), стор. 2, 4–5, 8–9, 11; брошура hafele-free-space 25.pdf, стор. 7, 11–13. Число «25» в імені файлу не вважається роком видання. Мінімальна внутрішня глибина 63 мм; розміри на схемі 173, 24,5 і 36,5 мм; кути 107° і обмежений 90°. Ці значення не є повною перевіркою монтажу.</p>
          <p>Розмір X для схеми відкритого фасаду при товщині верхньої панелі 16 мм (інструкція, стор. 2; брошура, стор. 12):</p><div class="lift-table-wrap"><table><thead><tr><th>Товщина фасаду Y, мм</th><th>16</th><th>18</th><th>19</th><th>22</th><th>24</th><th>26</th><th>28</th></tr></thead><tbody><tr><th>X, мм</th><td>117</td><td>110</td><td>107</td><td>96</td><td>90</td><td>83</td><td>76</td></tr></tbody></table></div>
          <p>На схемі корпуса 1.11: три отвори на сторону, Ø5 мм, глибина 12 мм, лінія отворів за 37 мм від переднього краю, перший за 102 мм від показаної верхньої бази, крок 32 мм; сторони дзеркальні. Це довідкові дані, а не згенерована присадка.</p>
          <p>На фасаді 1.11 показані міжосьова відстань 64 мм, базові розміри 12 і 25 мм, поправки A1/A2, K/A/F, рамковий профіль від 45 мм і RBmin = 26 + K − F; додаткове кріплення 372.27.600. Отвори корпуса вище — три на сторону; вони не замінюють два отвори кріплення фасаду. Для 1.8 push брошура окремо показує засувку Ø10 і розмір 90 мм — не трактувати останній як глибину свердління.</p>
          <p>Для рамкового фасаду профіль має бути не вужчим за 45 мм за вказаною схемою. Регулювання 1.11: зусилля, кут 107°→90°, висота ±2 мм, бокове положення ±1,5 мм, нахил ±2 мм (лінійна величина). Монтажний шаблон стор. 11 друкувати з оригінального PDF у масштабі 100%, звіривши розміри 32 і 37 мм.</p>
          <p>Free Space 1.8 push призначений для фасадів без ручки з Push-to-open. Окрема засувка видна в брошурі, але її артикул і включення в комплект не підтверджені. Інструкція монтажу 1.11 не вважається окремою перевіреною інструкцією 1.8 push.</p>
          <p>Інші сімейства Häfele з брошури не включені в автоматичний підбір: для них у наданих матеріалах немає необхідних таблиць.</p>
          <p class="lift-unverified">Відомості перенесені з користувацького опису наданих PDF; самі PDF у проєкт не додані й окремо не звірялися. Актуальність асортименту, наявність, ціни та склад продажу не підтверджені. На схемі 1.11 показана пара лівого та правого механізмів: артикули автоматично не подвоюються, комплектність продажу потрібно уточнити.</p>
        </details>
      </div>
      <section class="lift-storage" aria-labelledby="lift-storage-heading">
        <h2 id="lift-storage-heading">Розрахунки та специфікація</h2>
        <div class="lift-storage-actions"><label id="lift-candidate-label" hidden>Модель для позиції<select id="lift-candidate"></select></label><button type="button" id="lift-save-calculation">Зберегти розрахунок</button><button type="button" id="lift-add-specification" class="primary">Додати поточний розрахунок у специфікацію</button></div>
        <p id="lift-storage-status" class="lift-unverified" role="status" aria-live="polite">Збережені розрахунки та позиції специфікації входять у JSON проєкту. Для збереження на диск скачайте проєкт JSON.</p>
        <div id="lift-calculation-list"></div><div id="lift-specification-list"></div>
      </section>
    </section>`;
  const material = host.querySelector("#lift-material");
  const height = host.querySelector("#lift-height");
  const width = host.querySelector("#lift-width");
  const color = host.querySelector("#lift-color");
  const result = host.querySelector("#lift-result");
  const storageStatus = host.querySelector("#lift-storage-status");
  const candidateSelect = host.querySelector("#lift-candidate");
  const candidateLabel = host.querySelector("#lift-candidate-label");
  const renderStorage = () => {
    const calculations = savedCalculations();
    const items = specificationItems();
    host.querySelector("#lift-calculation-list").innerHTML = `<h3>Збережені розрахунки (${calculations.length})</h3>${calculations.length ? calculations.map((item) => `<div class="lift-saved-item"><span><strong>${esc(item.systemName)}</strong> · ${esc(item.title)} · ${esc(item.summary)} · ${esc(item.createdAt)}</span><button type="button" data-lift-restore="${esc(item.id)}" ${restorableSystems.includes(item.system) ? "" : "disabled"}>У форму</button><button type="button" data-lift-add-saved="${esc(item.id)}" ${item.eligible === false || !Number.isInteger(item.candidate?.quantity) ? "disabled" : ""}>У специфікацію</button><button type="button" data-lift-remove-saved="${esc(item.id)}" aria-label="Видалити розрахунок">Видалити</button></div>`).join("") : "<p>Поки немає збережених розрахунків.</p>"}`;
    host.querySelector("#lift-specification-list").innerHTML = `<h3>Підйомники в специфікації (${items.length})</h3>${items.length ? `<div class="lift-table-wrap"><table><thead><tr><th>Система</th><th>Модель / артикул</th><th>Параметри</th><th>К-сть позицій</th><th></th></tr></thead><tbody>${items.map((item) => `<tr><td>${esc(item.systemName)}</td><td>${esc(item.modelName)} · ${esc(item.article || "артикул не вказаний")}</td><td>${esc(item.summary)}</td><td>${item.quantity} ${esc(item.unit || "позиція")}</td><td><button type="button" data-lift-remove-spec="${esc(item.id)}">Прибрати</button></td></tr>`).join("")}</tbody></table></div>` : "<p>Позиції ще не додані.</p>"}`;
    host.querySelectorAll("[data-lift-restore]").forEach((button) => button.addEventListener("click", () => restoreCalculation(button.dataset.liftRestore)));
    host.querySelectorAll("[data-lift-add-saved]").forEach((button) => button.addEventListener("click", () => { liftStorage.addToSpecification?.(button.dataset.liftAddSaved); renderStorage(); }));
    host.querySelectorAll("[data-lift-remove-saved]").forEach((button) => button.addEventListener("click", () => { liftStorage.removeCalculation?.(button.dataset.liftRemoveSaved); renderStorage(); }));
    host.querySelectorAll("[data-lift-remove-spec]").forEach((button) => button.addEventListener("click", () => { liftStorage.removeSpecificationItem?.(button.dataset.liftRemoveSpec); renderStorage(); }));
  };
  // Puts a saved calculation back into its form and compares the new result with the saved one.
  const restoreCalculation = (id) => {
    const record = savedCalculations().find((item) => item.id === id);
    const plan = planRestore(record);
    if (!plan.supported) {
      storageStatus.textContent = plan.reason;
      return;
    }
    const field = (name) => host.querySelector(`#${name}`);
    const unusable = [];
    for (const { name, id: elementId, value } of plan.values) {
      const element = field(elementId);
      if (element.tagName === "SELECT") {
        const options = [...element.options];
        const fallback = options.find((option) => option.defaultSelected)?.value ?? options[0].value;
        if (value !== undefined && !options.some((option) => option.value === value)) unusable.push(name);
        element.value = value !== undefined && options.some((option) => option.value === value) ? value : fallback;
      } else {
        element.value = value ?? element.defaultValue;
        if (value !== undefined && element.value === "" && value !== "") unusable.push(name);
      }
      delete element.dataset.origin;
    }
    if (plan.origin) field(plan.origin.id).dataset.origin = plan.origin.value;
    if (plan.series) field("lift-free-flap-series").value = plan.series;
    const system = field("lift-system");
    system.value = plan.system;
    system.dispatchEvent(new Event("change"));
    if (plan.refresh) field(plan.refresh).dispatchEvent(new Event("change"));
    const index = matchingCandidate(record, currentCalculation);
    if (index >= 0) candidateSelect.value = String(index);
    const differences = compareRestored(record, describeCurrent());
    if (unusable.length) differences.push(`Форма не прийняла значення: ${unusable.join(", ")}.`);
    storageStatus.textContent = restoreReport(plan, differences);
  };
  const describeCurrent = () => {
    if (!currentCalculation) return null;
    const candidates = currentCalculation.candidates || [];
    const candidate = candidates[candidateSelect.value === "" ? 0 : Number(candidateSelect.value)] || null;
    return { ...currentCalculation, candidate, title: currentCalculation.title || currentCalculation.systemName };
  };
  const setCurrentCalculation = (value) => {
    currentCalculation = value;
    const candidates = value?.candidates || [];
    candidateLabel.hidden = candidates.length < 2;
    candidateSelect.replaceChildren(...candidates.map((candidate, index) => {
      const option = document.createElement("option"); option.value = String(index);
      option.textContent = `${candidate.modelName || candidate.name || "Модель"} · ${candidate.article || "артикул не вказаний"}`;
      return option;
    }));
    const savable = Boolean((value?.savable ?? value?.eligible) && candidates.length);
    const addable = Boolean(value?.eligible && candidates.length && Number.isInteger(candidates[0]?.quantity) && candidates[0].quantity > 0);
    host.querySelector("#lift-save-calculation").disabled = !savable;
    host.querySelector("#lift-add-specification").disabled = !addable;
  };
  const persistCurrentCalculation = (addToSpec) => {
    const record = describeCurrent();
    if (!record?.candidate || (addToSpec ? !record.eligible || !Number.isInteger(record.candidate.quantity) || record.candidate.quantity < 1 : !(record.savable ?? record.eligible))) return;
    if (addToSpec) liftStorage.addCurrentToSpecification?.(record);
    else liftStorage.saveCalculation?.(record);
    storageStatus.textContent = addToSpec ? "Підйомник доданий у специфікацію проєкту." : "Розрахунок збережений у проєкті. Натисніть «Зберегти проєкт JSON», щоб записати його на диск.";
    renderStorage();
  };
  host.querySelector("#lift-save-calculation").addEventListener("click", () => persistCurrentCalculation(false));
  host.querySelector("#lift-add-specification").addEventListener("click", () => persistCurrentCalculation(true));
  renderStorage();
  host.querySelector("#hafele-tables").innerHTML = Object.entries(HAFELE_SERIES).map(([key, data]) => `<h3>Free Space ${key === "1.11" ? "1.11" : "1.8 push"} — ${esc(data.sourceFile)}, стор. ${data.sourcePage}</h3><div class="lift-table-wrap"><table><thead><tr><th>KH, мм</th>${data.models.map((model) => `<th>${esc(model)}, кг</th>`).join("")}</tr></thead><tbody>${Object.entries(data.rows).map(([heightMm,row]) => `<tr><th>${heightMm}</th>${data.models.map((model) => `<td>${row[model].minMassKg}–${row[model].maxMassKg}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`).join("");
  const render = () => {
    const value = calculateLift({ material: material.value, heightMm: height.value, widthMm: width.value, color: color.value });
    setCurrentCalculation(value.status === "calculated" ? {
      system: "giff", systemName: "GIFF Alto", status: value.status, eligible: true,
      title: `GIFF Alto ${value.forceN} N`,
      inputs: { material: material.value, heightMm: height.value, widthMm: width.value, color: color.value },
      summary: `Фасад ${value.heightMm} × ${value.widthMm} мм; маса ${value.massKg} кг; зусилля ${value.forceN} N; ${value.quantity} шт.`,
      candidates: [{ modelName: `GIFF Alto ${value.forceN} N`, article: value.selectedArticle, quantity: value.quantity }],
    } : null);
    if (value.status === "incomplete" || value.status === "invalid") {
      result.className = `lift-result ${value.status}`;
      result.textContent = value.errorText;
      return;
    }
    if (value.status === "noMatch") {
      result.className = "lift-result no-match";
      result.innerHTML = `<p>${esc(value.errorText)}</p><dl><dt>Площа фасаду</dt><dd>${value.areaM2.toLocaleString("ru-RU", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} м²</dd><dt>Розрахункова маса</dt><dd><strong>${value.massKg.toLocaleString("ru-RU", { maximumFractionDigits: 12 })} кг</strong> <small>(точне значення розрахунку)</small></dd><dt>Колонка таблиці</dt><dd>${value.selectedHeightColumnMm} мм</dd></dl>`;
      return;
    }
    const massDisplay = value.massKg.toLocaleString("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const massExact = value.massKg.toLocaleString("ru-RU", { maximumFractionDigits: 12 });
    result.className = "lift-result calculated";
    result.innerHTML = `<dl><dt>Площа фасаду</dt><dd>${value.areaM2.toLocaleString("ru-RU", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} м²</dd><dt>Розрахункова маса</dt><dd><strong>${massDisplay} кг</strong> <small>(точне значення: ${massExact} кг)</small></dd><dt>Номінальне зусилля</dt><dd class="lift-force">GIFF Alto ${value.forceN} N — ${value.quantity} шт. на один фасад</dd><dt>Артикул, ${value.color === "white" ? "белый" : "срібло"}</dt><dd>${esc(value.selectedArticle)} <small>· L=245 мм</small></dd><dt>Інший колір</dt><dd>Білий: ${value.articles.white} · Срібло: ${value.articles.silver}</dd></dl>`;
  };
  for (const element of [material, height, width, color]) element.addEventListener("input", render);
  for (const element of [material, color]) element.addEventListener("change", render);
  render();
  const freeFlap17Controls = mountFreeFlap17(host.querySelector("#lift-free-flap-17-panel"), { onCalculation: (value) => setCurrentCalculation(value ? {
    system: "hafele-free-flap-1.7-c", systemName: "Häfele Free Flap 1.7 C", status: value.status,
    eligible: value.eligible, savable: value.savable, title: value.title,
    inputs: value.inputs, summary: value.summary, candidates: value.candidates,
    result: value.result, assumptions: value.assumptions,
    datasetVersion: value.datasetVersion, verificationStatus: value.verificationStatus,
  } : null) });
  const freeFlap315Controls = mountFreeFlap315(host.querySelector("#lift-free-flap-315-panel"), { onCalculation: (value) => setCurrentCalculation(value ? {
    system: "hafele-free-flap-3.15", systemName: "Häfele Free Flap 3.15", status: value.status,
    eligible: value.status === "matched", title: `Free Flap 3.15 G, KH ${value.cabinetHeightMm} мм`,
    inputs: {
      cabinetHeightMm: value.cabinetHeightMm, totalFacadeMassKg: value.totalFacadeMassKg,
      cabinetDepthMm: host.querySelector("#flap-depth").value,
      massOrigin: host.querySelector("#flap-total-mass").dataset.origin || "manual",
      frontHeightMm: host.querySelector("#flap-front-height").value,
      frontWidthMm: host.querySelector("#flap-front-width").value,
      thicknessMm: host.querySelector("#flap-thickness").value,
      densityKgM3: host.querySelector("#flap-density").value,
      densitySource: host.querySelector("#flap-density-source").value,
      handlesTotalMassKg: host.querySelector("#flap-handles-mass").value,
      otherIncludedMassKg: host.querySelector("#flap-other-mass").value,
      facadeType: host.querySelector("#flap-facade-type").value,
      openingMethod: host.querySelector("#flap-opening").value,
      openingAngleDeg: host.querySelector("#flap-angle").value,
    },
    summary: `KH ${value.cabinetHeightMm} мм; маса фасаду ${value.totalFacadeMassKg} кг`,
    candidates: [{ modelName: "Free Flap 3.15 G", article: value.manufacturerArticle, quantity: 1 }],
  } : null) });
  const system = host.querySelector("#lift-system");
  const freeFlapSeries = host.querySelector("#lift-free-flap-series");
  const freeFlap17Panel = host.querySelector("#lift-free-flap-17-panel");
  const freeFlap315Panel = host.querySelector("#lift-free-flap-315-panel");
  const giffPanel = host.querySelector("#lift-giff-panel");
  const hafelePanel = host.querySelector("#lift-hafele-panel");
  const freeFlapPanel = host.querySelector("#lift-hafele-free-flap-panel");
  const massMode = host.querySelector("#hafele-mass-mode");
  const massField = host.querySelector("#hafele-mass");
  const manualMassLabel = host.querySelector("#hafele-manual-mass-label");
  const estimateFields = host.querySelector("#hafele-estimate-fields");
  const hafeleResult = host.querySelector("#hafele-result");
  const hafeleDimensions = host.querySelector("#hafele-dimension-result");
  const hafeleInput = (id) => host.querySelector(`#${id}`);
  const renderHafele = () => {
    const estimating = massMode.value === "estimate";
    estimateFields.hidden = !estimating;
    manualMassLabel.hidden = estimating;
    let selectionMass = massField.value;
    let estimate = null;
    if (estimating) {
      estimate = estimateHafeleMass({
        frontHeightMm:hafeleInput("hafele-front-height").value,
        frontWidthMm:hafeleInput("hafele-front-width").value,
        material:hafeleInput("hafele-material").value,
        handleMassKg:hafeleInput("hafele-handle-mass").value,
        extraMassKg:hafeleInput("hafele-extra-mass").value,
      });
      selectionMass = estimate.status === "estimated" ? String(estimate.selectionMassKg) : "";
      hafeleResult.dataset.massOrigin = "calculated";
    } else hafeleResult.dataset.massOrigin = "manual";
    const value = calculateHafele({
      series:hafeleInput("hafele-series").value,
      cabinetHeightMm:hafeleInput("hafele-kh").value,
      cabinetWidthMm:hafeleInput("hafele-cabinet-width").value,
      innerDepthMm:hafeleInput("hafele-depth").value,
      selectionMassKg:selectionMass,
      color:hafeleInput("hafele-color").value,
    });
    if (["no-match","out-of-range","no-exact-row","invalid"].includes(value.status)) {
      liftStorage.removeIncompatibleLift?.("hafele-free-space");
      renderStorage();
    }
    setCurrentCalculation(value.status === "matched" ? {
      system: "hafele-free-space", systemName: "Häfele Free Space", status: value.status, eligible: true,
      title: `Free Space ${value.series === "1.11" ? "1.11" : "1.8 push"}`,
      inputs: {
        series: hafeleInput("hafele-series").value, cabinetHeightMm: hafeleInput("hafele-kh").value,
        cabinetWidthMm: hafeleInput("hafele-cabinet-width").value, innerDepthMm: hafeleInput("hafele-depth").value,
        selectionMassKg: value.selectionMassKg, massOrigin: hafeleResult.dataset.massOrigin,
        massMode: hafeleInput("hafele-mass-mode").value, manualMassKg: hafeleInput("hafele-mass").value,
        frontHeightMm: hafeleInput("hafele-front-height").value, frontWidthMm: hafeleInput("hafele-front-width").value,
        material: hafeleInput("hafele-material").value, handleMassKg: hafeleInput("hafele-handle-mass").value,
        extraMassKg: hafeleInput("hafele-extra-mass").value, frontThicknessMm: hafeleInput("hafele-front-thickness").value,
        topPanelThicknessMm: hafeleInput("hafele-top-thickness").value, openingAngleDeg: hafeleInput("hafele-angle").value,
        facadeType: hafeleInput("hafele-front-type").value, color: hafeleInput("hafele-color").value,
      },
      summary: `Серія ${value.series}; KH ${value.cabinetHeightMm} мм; маса ${value.selectionMassKg} кг`,
      candidates: value.candidates.map((item) => ({ modelName: `Free Space ${value.series} ${item.model}`, article: item.articleNumber ?? null, quantity: 1, range: `${item.minMassKg}–${item.maxMassKg} кг` })),
    } : null);
    if (estimate?.status === "incomplete" || estimate?.status === "invalid") {
      hafeleResult.className = `lift-result ${estimate.status}`;
      hafeleResult.textContent = estimate.errorText;
    } else if (value.status !== "matched") {
      hafeleResult.className = `lift-result ${value.status === "no-match" || value.status === "no-exact-row" ? "no-match" : value.status}`;
      hafeleResult.textContent = value.status === "no-exact-row" && value.neighbouringRows?.length ? `${value.errorText}. Сусідні рядки KH: ${value.neighbouringRows.join(" і ")} мм (лише для довідки).` : value.errorText;
    } else {
      const estimateLine = estimate ? `<dt>Площа фасаду</dt><dd>${estimate.panelAreaM2.toLocaleString("ru-RU",{minimumFractionDigits:3,maximumFractionDigits:3})} м²</dd><dt>Маса панелі</dt><dd>${estimate.panelMassKg.toLocaleString("ru-RU",{maximumFractionDigits:6})} кг; ручки за схемою: 2 × ${estimate.handleMassKg} кг; добавки: ${estimate.extraMassKg} кг</dd>` : "";
      const candidates = value.candidates.map((item) => `<article class="hafele-candidate"><h3>Free Space ${value.series === "1.11" ? "1.11" : "1.8 push"} ${esc(item.model)}</h3><p>Артикул ${esc(item.articleNumber || "не вказаний")} · ${esc(item.color || "колір не розпізнаний")}</p><p>При KH = ${value.cabinetHeightMm} мм: ${item.minMassKg}–${item.maxMassKg} кг. Маса для підбору: ${value.selectionMassKg} кг.</p><p class="note">Таблиця: ${esc(item.sourceFile)}, стор. ${item.sourcePage}; артикул: ${esc(item.articleSourceFile)}, стор. ${item.articleSourcePage}. Підбір за таблицею; не гарантія застосовності.</p><p class="note">Схема показує лівий і правий механізми. Одиниця продажу та комплектність артикулу не підтверджені; артикули автоматично не подвоюються.</p></article>`).join("");
      hafeleResult.className = `lift-result calculated ${value.installationStatus}`;
      const seriesLabel = value.series === "1.11" ? "1.11" : "1.8 push";
      const frameCheck = hafeleInput("hafele-front-type").value === "frame" ? "Для рамкового фасаду джерело вказує профіль шириною не менше 45 мм; розмір профілю не введений, тому ця перевірка не виконана." : "";
      const installText = value.installationStatus === "limited-check" ? "Ширина та внутрішня глибина відповідають доступним перевіркам. Це часткова перевірка, а не підтвердження повної сумісності монтажу." : value.installationNotes.map(esc).join("; ");
      hafeleResult.innerHTML = `<p><strong>Підбір моделі за таблицею</strong> · маса ${value.selectionMassKg} кг · ${hafeleResult.dataset.massOrigin === "manual" ? "Введено вручну" : "Розраховано за схемою"}</p><p>Серія Free Space ${seriesLabel}; кут ${hafeleInput("hafele-angle").value}° вказаний для довідки й не змінює підбір.</p><p>${frameCheck}</p><dl>${estimateLine}<dt>Перевірка розмірів установки</dt><dd>${installText}</dd></dl>${candidates}`;
    }
    const x = getHafeleDimensionX({frontThicknessMm:hafeleInput("hafele-front-thickness").value,topPanelThicknessMm:hafeleInput("hafele-top-thickness").value});
    hafeleDimensions.className = `lift-result ${x.status === "available" ? "calculated" : ""}`;
    hafeleDimensions.textContent = x.status === "available" ? `За схемою відкритого фасаду: X = ${x.xMm} мм (інструкція, стор. 2; брошура, стор. 12). Не універсальна координата свердління.` : x.errorText;
  };
  const blumPanel = host.querySelector("#lift-blum-panel");
  const blumModel = host.querySelector("#lift-blum-model");
  const blumStatus = host.querySelector("#lift-blum-status");
  let blumItems;
  let blumLoading = false;
  const showBlumSelection = () => {
    const item = blumItems?.find(candidate => hardwareItemKey(candidate) === blumModel.value);
    blumStatus.textContent = item?.article ? `Артикул BLUM: ${item.article}`
      : item ? `ID конфігурації ProDS: ${item.configurationId}. Замовний артикул залежить від комплектації.`
        : `Позицій у довіднику: ${blumItems?.length ?? 0}.`;
  };
  const loadBlum = async () => {
    if (blumItems || blumLoading) return;
    blumLoading = true;
    blumStatus.textContent = "Завантаження каталогу BLUM…";
    try {
      const response = await fetch(hardwareCatalogSources.BLUM.path);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const catalog = await response.json();
      if (catalog.supplier !== "BLUM" || !Array.isArray(catalog.items)) throw new Error("невідомий формат");
      blumItems = hardwareCatalogItems(catalog.items, "lifts", "");
      blumModel.append(new Option("Виберіть модель або артикул", ""));
      for (const item of blumItems) {
        const key = hardwareItemKey(item);
        blumModel.append(new Option(`${item.name} · ${key}`, key));
      }
      blumModel.disabled = !blumItems.length;
      showBlumSelection();
    } catch (error) {
      blumStatus.textContent = `Каталог BLUM не завантажений (${error.message}).`;
    } finally {
      blumLoading = false;
    }
  };
  blumModel.addEventListener("change", showBlumSelection);
  const renderSystem = () => {
    const isGiff = system.value === "giff";
    const isFreeSpace = system.value === "hafele";
    giffPanel.hidden = !isGiff;
    hafelePanel.hidden = !isFreeSpace;
    blumPanel.hidden = system.value !== "blum";
    freeFlapPanel.hidden = system.value !== "hafele-free-flap";
    if (isGiff) render();
    else if (isFreeSpace) renderHafele();
    else if (!blumPanel.hidden) {
      setCurrentCalculation(null);
      loadBlum();
    } else renderFlapSeries();
  };
  const renderFlapSeries = () => {
    const is17 = freeFlapSeries.value === "1.7";
    freeFlap17Panel.hidden = !is17;
    freeFlap315Panel.hidden = is17;
    if (is17) freeFlap17Controls.check();
    else freeFlap315Controls.check();
  };
  system.addEventListener("change", renderSystem);
  freeFlapSeries.addEventListener("change", renderFlapSeries);
  for (const input of host.querySelectorAll("#lift-hafele-panel input, #lift-hafele-panel select")) {
    input.addEventListener("input", renderHafele);
    input.addEventListener("change", renderHafele);
  }
  host.querySelector("#hafele-select-d").addEventListener("click", () => {
    const options = [...candidateSelect.options];
    const index = options.findIndex(option => option.textContent.includes("D") || option.textContent.includes("372.27.502"));
    if (index >= 0) {
      candidateSelect.value = String(index);
      storageStatus.textContent = "Обрано модель D 372.27.502. Повна монтажна присадка не підтверджена.";
    } else {
      storageStatus.textContent = "Модель D 372.27.502 не входить у поточний діапазон підбору.";
    }
  });
  renderSystem();
  return { calculate: render, calculateHafele: renderHafele, refreshStorage: renderStorage };
}

export function runLiftSelfChecks() {
  const checks = [];
  const check = (name, ok) => checks.push({ name, ok: Boolean(ok) });
  const close = (a, b) => Math.abs(a - b) < 1e-12;
  const samples = [
    ["chipboard", 300, 300, 60, 1.359], ["mdf", 300, 300, 60, 1.539],
    ["chipboard", 400, 600, 80, 3.624], ["mdf", 400, 600, 80, 4.104],
    ["chipboard", 500, 500, 100, 3.775], ["mdf", 500, 500, 120, 4.275],
    ["chipboard", 600, 300, 100, 2.718], ["mdf", 600, 300, 120, 3.078],
    ["chipboard", 600, 400, null, 3.624], ["mdf", 600, 400, null, 4.104], ["chipboard", 300, 1000, 80, 4.53],
  ];
  for (const [material, h, w, force, mass] of samples) {
    const result = calculateLift({ material, heightMm: h, widthMm: w });
    check(`sample ${material}/${h}/${w}`, close(result.massKg, mass) && (result.forceN ?? null) === force);
  }
  for (const [height, expected] of [[299.999, null], [300, 300], [300.001, 400], [399.999, 400], [400, 400], [400.001, 500], [500, 500], [500.001, 600], [600, 600], [600.001, null]]) check(`height boundary ${height}`, selectLiftHeightColumn(height) === expected);
  for (const [column, thresholds] of Object.entries(LIFT_THRESHOLDS)) {
    for (let i = 0; i < thresholds.length; i += 1) {
      const threshold = thresholds[i];
      check(`threshold ${column}/${threshold}/below`, selectLiftForce(threshold - 0.000001, Number(column)) === LIFT_FORCES[i]);
      check(`threshold ${column}/${threshold}/equal`, selectLiftForce(threshold, Number(column)) === (LIFT_FORCES[i + 1] ?? null));
      check(`threshold ${column}/${threshold}/above`, selectLiftForce(threshold + 0.000001, Number(column)) === (LIFT_FORCES[i + 1] ?? null));
    }
  }
  const validation = [
    ["empty", { material: "chipboard", heightMm: "", widthMm: "" }, "incomplete"],
    ["half empty", { material: "chipboard", heightMm: 400, widthMm: "" }, "incomplete"],
    ["empty with invalid second size", { material: "chipboard", heightMm: "", widthMm: "400abc" }, "incomplete"],
    ["height low", { material: "chipboard", heightMm: 299.999, widthMm: 300 }, "invalid"],
    ["width low", { material: "chipboard", heightMm: 300, widthMm: 299.999 }, "invalid"],
    ["negative", { material: "chipboard", heightMm: -1, widthMm: 300 }, "invalid"],
    ["text", { material: "chipboard", heightMm: "400abc", widthMm: 300 }, "invalid"],
    ["space", { material: "chipboard", heightMm: "   ", widthMm: 300 }, "incomplete"],
    ["comma", { material: "chipboard", heightMm: "400,5", widthMm: 500 }, "calculated"],
    ["dot", { material: "chipboard", heightMm: "400.5", widthMm: 500 }, "calculated"],
    ["NaN", { material: "chipboard", heightMm: NaN, widthMm: 300 }, "invalid"],
    ["Infinity", { material: "chipboard", heightMm: Infinity, widthMm: 300 }, "invalid"],
    ["boolean", { material: "chipboard", heightMm: true, widthMm: 300 }, "invalid"],
    ["unknown material", { material: "other", heightMm: 300, widthMm: 300 }, "invalid"],
    ["large width", { material: "chipboard", heightMm: 300, widthMm: 1e300 }, "noMatch"],
  ];
  for (const [name, input, status] of validation) check(`validation ${name}`, calculateLift(input).status === status);
  for (const [force, articles] of Object.entries(LIFT_ARTICLES)) {
    check(`catalog ${force}`, articles.white && articles.silver && Object.keys(articles).length === 2);
  }
  check("display rounding does not change threshold selection", selectLiftForce(4.199999, 300) === 60 && selectLiftForce(4.2, 300) === 80);
  const noMatch = calculateLift({ material: "chipboard", heightMm: 600, widthMm: 400 });
  check("no article for no-match", noMatch.status === "noMatch" && !noMatch.articles && noMatch.forceN === undefined);
  check("two lifts on successful result", calculateLift({ material: "chipboard", heightMm: 300, widthMm: 300 }).quantity === 2);
  check("color changes article only", calculateLift({ material: "chipboard", heightMm: 300, widthMm: 300, color: "white" }).forceN === calculateLift({ material: "chipboard", heightMm: 300, widthMm: 300, color: "silver" }).forceN && calculateLift({ material: "chipboard", heightMm: 300, widthMm: 300, color: "silver" }).selectedArticle === "83426");
  return { ok: checks.every((checkResult) => checkResult.ok), checks };
}
