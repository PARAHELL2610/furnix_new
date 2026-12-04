import { calculateFreeFlap315Mass } from "./hafele-free-flap.js";

export const FREE_FLAP_17_C = Object.freeze({
  manufacturer: "Häfele",
  family: "Free Flap",
  series: "1.7",
  model: "C",
  manufacturerArticle: "372.91.322",
  supplier: "KRONAS",
  supplierArticle: "62984",
  coverColor: "Сірий",
  salesUnit: "Комплект",
  cabinetHeightRangeMm: Object.freeze([200, 450]),
  supplierFrontHeightRangeMm: Object.freeze([250, 400]),
  heightMassRows: Object.freeze({
    200: Object.freeze({ minMassKg: 6.8, maxMassKg: 14.7 }),
    250: Object.freeze({ minMassKg: 5.4, maxMassKg: 11.8 }),
    300: Object.freeze({ minMassKg: 4.4, maxMassKg: 9.6 }),
    350: Object.freeze({ minMassKg: 3.7, maxMassKg: 8.1 }),
    400: Object.freeze({ minMassKg: 3.2, maxMassKg: 7.0 }),
    450: Object.freeze({ minMassKg: 2.7, maxMassKg: 6.1 }),
  }),
  mechanismMaterial: "Сталь із нікельованим покриттям",
  coverMaterial: "Пластик",
  openingAngleDeg: 107,
  optionalLimitedAngleDeg: 90,
  limiterArticle: null,
  packageContents: null,
  sourceFile: "Hafele_Free_Flap_1_7_C_37291322_for_prompt.pdf",
  sourcePage: 1,
  sourceSection: "Розділ 3",
  verificationStatus: "preliminary-provided-reference",
  datasetVersion: "free-flap-1.7-c-reference-summary-v1",
});

function parseNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? { value } : { error: true };
  if (typeof value !== "string") return { error: true };
  const text = value.trim();
  if (!text) return { empty: true };
  if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(text)) return { error: true };
  const number = Number(text.replace(",", "."));
  return Number.isFinite(number) ? { value: number } : { error: true };
}

export function calculateFreeFlap17Mass({
  mode = "manual", totalFacadeMassKg, massElements = "unknown",
  frontHeightMm, frontWidthMm, thicknessMm, densityKgM3, densitySource = "",
  handlesTotalMassKg = "0", otherAddedMassKg = "0", facadeType = "solid-panel",
} = {}) {
  if (mode === "manual") {
    const mass = parseNumber(totalFacadeMassKg);
    if (mass.error) return { status: "invalid", errorText: "Введіть коректне числове значення маси" };
    if (mass.empty) return { status: "incomplete", errorText: "Введіть загальну масу фасаду" };
    if (mass.value < 0) return { status: "invalid", errorText: "Маса не може бути від’ємною" };
    const accountingNotes = {
      panel: "Введена маса стосується лише панелі; облік ручок та інших елементів окремо не підтверджений.",
      assembled: "Введена маса стосується зібраного фасаду; ручки та добавки повторно не додаються.",
      total: "Загальна маса рухомого фасаду прийнята як явне припущення застосунку; склад маси потребує перевірки.",
      unknown: "Не уточнено, які елементи входять у масу; таблиця довідки не пояснює облік ручки.",
    };
    return { status: "calculated", massKg: mass.value, mode, massElements, accountingNote: accountingNotes[massElements] || accountingNotes.unknown, massOrigin: "manual-total-no-additions" };
  }
  if (mode !== "estimate") return { status: "invalid", errorText: "Виберіть спосіб визначення маси" };
  if (facadeType !== "solid-panel") return { status: "invalid", errorText: "Оцінка застосовна лише до однорідної суцільної панелі. Для рамкового або комбінованого фасаду введіть відому загальну масу." };
  const estimate = calculateFreeFlap315Mass({
    frontHeightMm, frontWidthMm, thicknessMm, densityKgM3, densitySource,
    handlesTotalMassKg, otherIncludedMassKg: otherAddedMassKg,
    facadeType: "wood-panel",
  });
  if (estimate.status !== "estimated") return estimate;
  return {
    ...estimate,
    mode,
    massKg: estimate.selectionMassKg,
    massElements: "panel-handles-additions",
    accountingNote: "Геометрична оцінка панелі з явно введеною сумарною масою ручок та іншими добавками; це не формула виробника підйомника.",
    massOrigin: "estimated-panel-plus-user-entered-additions",
  };
}

export function checkFreeFlap17C({ cabinetHeightMm, totalFacadeMassKg, frontHeightMm = "" } = {}) {
  const kh = parseNumber(cabinetHeightMm);
  const mass = parseNumber(totalFacadeMassKg);
  const frontHeight = parseNumber(frontHeightMm);
  const base = {
    status: "incomplete", model: "C", manufacturerArticle: FREE_FLAP_17_C.manufacturerArticle,
    cabinetHeightMm: null, totalFacadeMassKg: null, selectedRow: null,
    verificationStatus: FREE_FLAP_17_C.verificationStatus,
  };
  if (kh.error || mass.error || frontHeight.error) return { ...base, status: "invalid", errorText: "Перевірте числове введення" };
  const facadeHeightStatus = frontHeight.empty ? "not-entered" :
    frontHeight.value <= 0 ? "invalid" :
      frontHeight.value < 250 || frontHeight.value > 400 ? "out-of-described-range" : "within-described-range";
  if (facadeHeightStatus === "invalid") return { ...base, status: "invalid", facadeHeightStatus, errorText: "Висота фасаду має бути додатною" };
  if (kh.empty || mass.empty) return {
    ...base, status: "incomplete", facadeHeightStatus,
    errorText: "Введіть KH корпуса та масу фасаду; висота фасаду перевіряється окремо",
  };
  if (kh.value <= 0 || mass.value < 0) return { ...base, status: "invalid", facadeHeightStatus, errorText: "KH має бути додатним, маса — невід’ємною" };
  const [minKh, maxKh] = FREE_FLAP_17_C.cabinetHeightRangeMm;
  if (kh.value < minKh || kh.value > maxKh) return {
    ...base, status: "out-of-range", cabinetHeightMm: kh.value, totalFacadeMassKg: mass.value,
    facadeHeightStatus, massStatus: "not-checked", errorText: "Висота корпуса поза діапазоном наданої довідки 1.7 C",
  };
  const row = FREE_FLAP_17_C.heightMassRows[kh.value];
  if (!row) {
    const heights = Object.keys(FREE_FLAP_17_C.heightMassRows).map(Number);
    const lower = heights.filter((height) => height < kh.value).at(-1);
    const upper = heights.find((height) => height > kh.value);
    return {
      ...base, status: "no-exact-row", cabinetHeightMm: kh.value, totalFacadeMassKg: mass.value,
      facadeHeightStatus, massStatus: "no-exact-row", errorText: "Для цієї висоти KH у наданій довідці немає точного рядка",
      neighbouringRows: [lower, upper].filter(Number.isFinite),
    };
  }
  const common = {
    ...base, cabinetHeightMm: kh.value, totalFacadeMassKg: mass.value,
    facadeHeightMm: frontHeight.empty ? null : frontHeight.value,
    selectedRow: { cabinetHeightMm: kh.value, ...row },
    sourceFile: FREE_FLAP_17_C.sourceFile, sourcePage: FREE_FLAP_17_C.sourcePage,
    sourceSection: FREE_FLAP_17_C.sourceSection, facadeHeightStatus,
    rangeRule: "minMassKg <= totalFacadeMassKg <= maxMassKg",
  };
  if (mass.value < row.minMassKg) return { ...common, status: "below-range", massStatus: "below-range", errorText: "Маса нижча за діапазон моделі C для вказаної висоти корпуса" };
  if (mass.value > row.maxMassKg) return { ...common, status: "above-range", massStatus: "above-range", errorText: "Маса вища за діапазон моделі C для вказаної висоти корпуса" };
  return {
    ...common, status: "matched", massStatus: "matched",
    errorText: "За висотою корпуса та масою відповідає наданій таблиці; перевірка попередня",
  };
}

export function runFreeFlap17Checks() {
  const checks = [];
  const check = (name, ok) => checks.push({ name, ok: Boolean(ok) });
  const close = (actual, expected) => Math.abs(actual - expected) < 1e-12;
  const examples = [
    [200, 6.8, "matched"], [200, 14.7, "matched"], [200, 6.799999, "below-range"],
    [200, 14.700001, "above-range"], [250, 10, "matched"], [300, 7, "matched"],
    [350, 8.1, "matched"], [400, 7.000001, "above-range"], [450, 2.7, "matched"],
    [450, 6.1, "matched"], [325, 7, "no-exact-row"], [199.999, 10, "out-of-range"],
    [450.001, 5, "out-of-range"],
  ];
  for (const [height, mass, expected] of examples) check(`example ${height}/${mass}`, checkFreeFlap17C({ cabinetHeightMm: height, totalFacadeMassKg: mass }).status === expected);
  for (const [heightText, row] of Object.entries(FREE_FLAP_17_C.heightMassRows)) {
    const height = Number(heightText);
    for (const [name, mass, expected] of [
      ["min below", row.minMassKg - 0.000001, "below-range"], ["min equal", row.minMassKg, "matched"],
      ["max equal", row.maxMassKg, "matched"], ["max above", row.maxMassKg + 0.000001, "above-range"],
    ]) check(`boundary ${height}/${name}`, checkFreeFlap17C({ cabinetHeightMm: height, totalFacadeMassKg: mass }).status === expected);
  }
  check("KH and facade heights checked separately", checkFreeFlap17C({ cabinetHeightMm: 300, totalFacadeMassKg: 7, frontHeightMm: 350 }).facadeHeightStatus === "within-described-range" && checkFreeFlap17C({ cabinetHeightMm: 300, totalFacadeMassKg: 7, frontHeightMm: 420 }).facadeHeightStatus === "out-of-described-range");
  check("missing facade height does not block mass table", checkFreeFlap17C({ cabinetHeightMm: 300, totalFacadeMassKg: 7 }).status === "matched" && checkFreeFlap17C({ cabinetHeightMm: 300, totalFacadeMassKg: 7 }).facadeHeightStatus === "not-entered");
  check("manual mass is not incremented", calculateFreeFlap17Mass({ mode: "manual", totalFacadeMassKg: 3.98, massElements: "assembled" }).massKg === 3.98);
  const mass = calculateFreeFlap17Mass({ mode: "estimate", frontHeightMm: 300, frontWidthMm: 1000, thicknessMm: 18, densityKgM3: 700, handlesTotalMassKg: 0.2, otherAddedMassKg: 0, densitySource: "Введення користувача" });
  check("geometric mass example", mass.status === "estimated" && close(mass.areaM2, 0.3) && close(mass.volumeM3, 0.0054) && close(mass.panelMassKg, 3.78) && close(mass.massKg, 3.98));
  check("missing density source is invalid", calculateFreeFlap17Mass({ mode: "estimate", frontHeightMm: 300, frontWidthMm: 1000, thicknessMm: 18, densityKgM3: 700, handlesTotalMassKg: 0, otherAddedMassKg: 0 }).status === "invalid");
  check("unknowns stay unknown", FREE_FLAP_17_C.limiterArticle === null && FREE_FLAP_17_C.packageContents === null);
  check("supplier and manufacturer articles stay distinct", FREE_FLAP_17_C.manufacturerArticle !== FREE_FLAP_17_C.supplierArticle);
  check("angle does not alter model rows", FREE_FLAP_17_C.openingAngleDeg === 107 && FREE_FLAP_17_C.optionalLimitedAngleDeg === 90 && Object.keys(FREE_FLAP_17_C.heightMassRows).length === 6);
  return { ok: checks.every((item) => item.ok), checks };
}

function esc(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

export function mountFreeFlap17(host, { onCalculation = () => {} } = {}) {
  host.innerHTML = `
    <div class="flap-subtabs" role="tablist" aria-label="Розділи Häfele Free Flap 1.7 C">
      <button type="button" role="tab" aria-selected="true" data-flap17-section="selection">Підбір</button>
      <button type="button" role="tab" aria-selected="false" data-flap17-section="characteristics">Характеристики</button>
      <button type="button" role="tab" aria-selected="false" data-flap17-section="installation">Комплектуючі та монтаж</button>
      <button type="button" role="tab" aria-selected="false" data-flap17-section="documents">Документи</button>
    </div>
    <section role="tabpanel" data-flap17-panel="selection">
      <p class="lift-unverified">Попередня перевірка за наданим зведенням. Таблична маса не уточнює, чи врахована ручка. Застосунок порівнює явно введену загальну масу рухомого фасаду та зберігає це припущення.</p>
      <div class="flap-grid">
        <label>Висота корпуса KH, мм<input id="flap17-kh" type="number" step="any" inputmode="decimal"></label>
        <label>Маса фасаду для порівняння, кг<input id="flap17-mass" type="number" min="0" step="any" inputmode="decimal"></label>
        <label>Склад введеної маси<select id="flap17-mass-elements"><option value="unknown">Не уточнений</option><option value="panel">Лише панель</option><option value="assembled">Зібраний фасад із ручками/добавками</option><option value="total">Загальна маса рухомого фасаду (припущення FURNIX)</option></select></label>
        <label>Висота фасаду, мм<input id="flap17-front-height" type="number" min="0" step="any" inputmode="decimal"><small>Діапазон опису KRONAS: 250–400 мм; це не таблиця KH.</small></label>
        <label>Ширина фасаду, мм<input id="flap17-front-width" type="number" min="0" step="any" inputmode="decimal"></label>
        <label>Спосіб визначення маси<select id="flap17-mass-mode"><option value="manual">Ввести загальну масу</option><option value="estimate">Розрахувати масу панелі</option></select></label>
        <label>Кут відкривання<select id="flap17-angle"><option value="107">107°</option><option value="90">90° з додатковим обмежувачем</option></select></label>
        <label>Кількість комплектів для специфікації<input id="flap17-quantity" type="number" min="1" step="1" inputmode="numeric" placeholder="Укажіть явно"></label>
      </div>
      <div id="flap17-estimate-fields" class="flap-grid" hidden>
        <label>Товщина панелі, мм<input id="flap17-thickness" type="number" min="0.1" step="any" inputmode="decimal"></label>
        <label>Щільність, кг/м³<input id="flap17-density" type="number" min="0.1" step="any" inputmode="decimal"></label>
        <label>Джерело щільності<input id="flap17-density-source" type="text" maxlength="200"></label>
        <label>Сумарна маса ручок, кг<input id="flap17-handles" type="number" min="0" step="any" value="0" inputmode="decimal"></label>
        <label>Інші добавки до маси, кг<input id="flap17-other" type="number" min="0" step="any" value="0" inputmode="decimal"></label>
        <label>Тип фасаду<select id="flap17-facade-type"><option value="solid-panel">Однорідна суцільна панель</option><option value="frame">Рамковий</option><option value="combined">Комбінований</option></select></label>
      </div>
      <div id="flap17-mass-result" class="lift-result" role="status" aria-live="polite">Введіть загальну масу або параметри панелі для оцінки.</div>
      <div id="flap17-result" class="lift-result" role="status" aria-live="polite">Введіть KH і масу фасаду.</div>
      <div class="flap-actions"><button type="button" id="flap17-check" class="primary">Перевірити модель C</button><button type="button" id="flap17-calculate-mass">Розрахувати масу</button><button type="button" id="flap17-use-estimate" disabled>Використати розраховану масу</button><button type="button" id="flap17-show-table">Показати таблицю</button><button type="button" id="flap17-reset">Скинути</button></div>
      <div id="flap17-table" hidden><h3>Таблиця моделі C</h3><div class="lift-table-wrap"><table><thead><tr><th>KH корпуса, мм</th><th>Мін. маса, кг</th><th>Макс. маса, кг</th></tr></thead><tbody>${Object.entries(FREE_FLAP_17_C.heightMassRows).map(([height, row]) => `<tr><th>${height}</th><td>${row.minMassKg.toFixed(1)}</td><td>${row.maxMassKg.toFixed(1)}</td></tr>`).join("")}</tbody></table></div><small>Джерело: ${esc(FREE_FLAP_17_C.sourceFile)}, стор. ${FREE_FLAP_17_C.sourcePage}, розділ ${esc(FREE_FLAP_17_C.sourceSection)}. Попередня перевірка за наданим зведенням.</small></div>
    </section>
    <section role="tabpanel" data-flap17-panel="characteristics" hidden>
      <h3>Häfele Free Flap 1.7, модель C</h3>
      <dl><dt>Артикул виробника</dt><dd>372.91.322</dd><dt>Артикул KRONAS</dt><dd>62984</dd><dt>Колір заглушок</dt><dd>Сірий</dd><dt>Одиниця продажу за довідкою</dt><dd>Комплект; точний склад невідомий</dd><dt>Висота корпуса KH</dt><dd>200–450 мм за наданою карткою</dd><dt>Висота фасаду</dt><dd>250–400 мм за описом KRONAS</dd><dt>Відкривання</dt><dd>107°; обмеження до 90° потребує окремого обмежувача</dd><dt>Механізм</dt><dd>Сталь із нікельованим покриттям; кріплення гвинтами</dd><dt>Фасад</dt><dd>Суцільний, кріплення монтажними елементами на засувках</dd></dl>
      <figure class="flap-angle-figure">
        <svg viewBox="0 0 360 230" role="img" aria-labelledby="flap17-angle-title flap17-angle-desc">
          <title id="flap17-angle-title">Схема відкривання фасаду</title>
          <desc id="flap17-angle-desc">Схематичне положення фасаду за вибраного кута, без перевірки монтажної геометрії.</desc>
          <path d="M100 70H280V205H100Z" fill="#edf1f4" stroke="#71808b" stroke-width="2" />
          <line x1="100" y1="70" x2="100" y2="205" stroke="#a1abb3" stroke-width="2" stroke-dasharray="6 5" />
          <circle cx="100" cy="70" r="5" fill="#263b4d" />
          <line id="flap17-angle-door" x1="100" y1="70" x2="-20" y2="45" stroke="#1976a5" stroke-width="8" stroke-linecap="round" />
          <text id="flap17-angle-label" x="115" y="48" font-size="15" fill="#263b4d">107°</text>
        </svg>
        <figcaption>Схема принципу відкривання, без перевірки монтажної геометрії.</figcaption>
      </figure>
      <p>Невідомі монтажні розміри, глибина, максимальна ширина й товщина фасаду в картці не вказані. Таблична маса не пояснює, чи включена ручка.</p>
    </section>
    <section role="tabpanel" data-flap17-panel="installation" hidden>
      <p>Регулювання висоти, бокового положення та нахилу; у картці наведено значення ±1,5 мм без однозначного діапазону для кожної осі. Регулювання утримувального зусилля вказане. Не призначайте ±1,5 мм усім осям автоматично.</p>
      <p id="flap17-limiter-note">За 107° додатковий обмежувач не вибраний.</p>
      <p>Для режиму 90° потрібен додатковий обмежувач. Його артикул і включення в комплект у наданій довідці не вказані.</p>
      <p>Склад комплекту, кількість механізмів, кріплення, адаптери, монтажні зазори та присадка не встановлені. Сумісність із Push-to-open не підтверджена. Монтажних креслень у доступних матеріалах немає.</p>
      <p>Доступна схема принципу відкривання, якщо буде додана, не перевіряє монтажну геометрію та зіткнення з меблями.</p>
    </section>
    <section role="tabpanel" data-flap17-panel="documents" hidden>
      <h3>Джерело даних</h3><p>${esc(FREE_FLAP_17_C.sourceFile)}, стор. ${FREE_FLAP_17_C.sourcePage}, розділ ${esc(FREE_FLAP_17_C.sourceSection)}. Надане зведення описує двосторінкову картку знань, а не повну оригінальну інструкцію.</p>
      <p class="lift-unverified">Сам PDF не знайдений у проєкті, папці завантажень чи папці вкладення; посилання «Відкрити PDF» не показуємо. Дані перенесені із завдання користувача й окремо не звірялися з виробником.</p>
    </section>`;

  const byId = (id) => host.querySelector(`#${id}`);
  const renderAngleSketch = () => {
    const angle = Number(byId("flap17-angle").value);
    const length = 135, radians = angle * Math.PI / 180;
    const door = byId("flap17-angle-door");
    door.setAttribute("x2", String(100 - Math.sin(radians) * length));
    door.setAttribute("y2", String(70 + Math.cos(radians) * length));
    byId("flap17-angle-label").textContent = `${angle}°`;
    byId("flap17-angle-desc").textContent = `Схематичне положення фасаду за ${angle} градусів, без перевірки монтажної геометрії.`;
  };
  byId("flap17-angle").addEventListener("change", renderAngleSketch);
  const result = byId("flap17-result"), massResult = byId("flap17-mass-result");
  const estimateFields = byId("flap17-estimate-fields"), massMode = byId("flap17-mass-mode");
  let lastEstimate = null;
  let lastCheck = null;
  let lastInputsSignature = "";
  const tabs = [...host.querySelectorAll("[data-flap17-section]")];
  tabs.forEach((button) => button.addEventListener("click", () => {
    tabs.forEach((tab) => {
      const active = tab === button;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      host.querySelector(`[data-flap17-panel="${tab.dataset.flap17Section}"]`).hidden = !active;
    });
  }));
  const inputs = () => ({
    cabinetHeightMm: byId("flap17-kh").value,
    totalFacadeMassKg: byId("flap17-mass").value,
    frontHeightMm: byId("flap17-front-height").value,
    frontWidthMm: byId("flap17-front-width").value,
    mode: massMode.value,
    massOrigin: byId("flap17-mass").dataset.origin || "manual",
    massElements: byId("flap17-mass-elements").value,
    openingAngleDeg: byId("flap17-angle").value,
    quantity: byId("flap17-quantity").value,
    thicknessMm: byId("flap17-thickness").value,
    densityKgM3: byId("flap17-density").value,
    densitySource: byId("flap17-density-source").value,
    handlesTotalMassKg: byId("flap17-handles").value,
    otherAddedMassKg: byId("flap17-other").value,
    facadeType: byId("flap17-facade-type").value,
  });
  const readEstimate = () => calculateFreeFlap17Mass({
    mode: "estimate", frontHeightMm: byId("flap17-front-height").value,
    frontWidthMm: byId("flap17-front-width").value, thicknessMm: byId("flap17-thickness").value,
    densityKgM3: byId("flap17-density").value, densitySource: byId("flap17-density-source").value,
    handlesTotalMassKg: byId("flap17-handles").value, otherAddedMassKg: byId("flap17-other").value,
    facadeType: byId("flap17-facade-type").value,
  });
  const renderMass = () => {
    const estimating = massMode.value === "estimate";
    estimateFields.hidden = !estimating;
    byId("flap17-mass").disabled = estimating;
    if (!estimating) {
      if (byId("flap17-mass").dataset.origin !== "estimated") lastEstimate = null;
      byId("flap17-use-estimate").disabled = true;
      massResult.className = "lift-result";
      massResult.textContent = "Введена маса використовується без повторного додавання ручок. Укажіть склад маси або залиште його неуточненим.";
      refreshCheck();
      return null;
    }
    lastEstimate = readEstimate();
    if (lastEstimate.status !== "estimated") {
      massResult.className = `lift-result ${lastEstimate.status === "invalid" ? "no-match" : ""}`;
      massResult.textContent = lastEstimate.errorText;
      byId("flap17-use-estimate").disabled = true;
    } else {
      massResult.className = "lift-result calculated";
      massResult.innerHTML = `<p>Площа ${lastEstimate.areaM2.toLocaleString("ru-RU", { maximumFractionDigits: 6 })} м²; об’єм ${lastEstimate.volumeM3.toLocaleString("ru-RU", { maximumFractionDigits: 9 })} м³; панель ${lastEstimate.panelMassKg.toLocaleString("ru-RU", { maximumFractionDigits: 9 })} кг.</p><p>Ручки ${lastEstimate.handlesTotalMassKg} кг; інші добавки ${lastEstimate.otherIncludedMassKg} кг.</p><p><strong>Оцінка загальної маси: ${lastEstimate.massKg.toLocaleString("ru-RU", { maximumFractionDigits: 9 })} кг.</strong></p><small>${esc(lastEstimate.method)}. Джерело щільності: ${esc(lastEstimate.densitySource)}.</small>`;
      byId("flap17-use-estimate").disabled = false;
    }
    refreshCheck();
    return lastEstimate;
  };
  const refreshCheck = () => {
    const state = inputs();
    const signature = JSON.stringify(state);
    const mass = state.mode === "estimate" && lastEstimate?.status === "estimated" ? lastEstimate.massKg : state.mode === "manual" ? state.totalFacadeMassKg : "";
    const value = checkFreeFlap17C({ cabinetHeightMm: state.cabinetHeightMm, totalFacadeMassKg: mass, frontHeightMm: state.frontHeightMm });
    const limitedAngle = Number(state.openingAngleDeg) === 90;
    byId("flap17-limiter-note").textContent = limitedAngle
      ? "Потрібен додатковий обмежувач до 90°. Артикул і включення в комплект у довідці не вказані."
      : "Вибраний основний кут 107°. Обмежувач 90° не вибраний.";
    const quantityValue = parseNumber(state.quantity);
    const quantityValid = !quantityValue.error && !quantityValue.empty && Number.isInteger(quantityValue.value) && quantityValue.value > 0;
    const resultClass = value.status === "matched" ? "calculated" : value.status === "incomplete" ? "" : "no-match";
    result.className = `lift-result ${resultClass}`;
    if (value.status === "matched") {
      const heightLine = value.facadeHeightStatus === "within-described-range" ? `Висота фасаду ${value.facadeHeightMm} мм знаходиться в діапазоні опису KRONAS.` : value.facadeHeightStatus === "out-of-described-range" ? `Висота фасаду поза діапазоном опису KRONAS 250–400 мм; сумісність потребує уточнення.` : "Висота фасаду не введена; додаткова перевірка не завершена.";
      const angle = Number(state.openingAngleDeg);
      const limiter = angle === 90 ? "Потрібен додатковий обмежувач. Артикул і включення в комплект у довідці не вказані." : "Додатковий обмежувач не вибраний.";
      result.innerHTML = `<p><strong>Häfele Free Flap 1.7 C · артикул ${FREE_FLAP_17_C.manufacturerArticle}</strong></p><p>KH ${value.cabinetHeightMm} мм; маса ${value.totalFacadeMassKg} кг; діапазон рядка ${value.selectedRow.minMassKg.toFixed(1)}–${value.selectedRow.maxMassKg.toFixed(1)} кг.</p><p>За висотою корпуса та масою відповідає наданій таблиці.</p><p>${esc(heightLine)}</p><p>Кут ${angle}°; ${esc(limiter)}</p><p>${esc(state.mode === "estimate" || state.massOrigin === "estimated" ? lastEstimate?.accountingNote || "" : (calculateFreeFlap17Mass({ mode: "manual", totalFacadeMassKg: mass, massElements: state.massElements }).accountingNote))}</p><p>Монтажні розміри в наданій картці відсутні.</p><p><strong>Загальний статус: попередня перевірка. Безумовний статус «Підходить» не призначається.</strong></p>`;
    } else if (["below-range", "above-range"].includes(value.status)) {
      const angle = Number(state.openingAngleDeg);
      const heightText = value.facadeHeightStatus === "not-entered" ? "Висота фасаду не введена; додаткова перевірка не завершена." : value.facadeHeightStatus === "out-of-described-range" ? "Висота фасаду поза діапазоном опису KRONAS 250–400 мм." : `Висота фасаду ${value.facadeHeightMm} мм у діапазоні опису KRONAS.`;
      result.innerHTML = `<p><strong>${esc(value.errorText)}</strong></p><p>Табличний діапазон для KH ${value.cabinetHeightMm} мм: ${value.selectedRow.minMassKg.toFixed(1)}–${value.selectedRow.maxMassKg.toFixed(1)} кг; введена маса: ${value.totalFacadeMassKg} кг.</p><p>${esc(heightText)}</p><p>${angle === 90 ? "Для кута 90° потрібен додатковий обмежувач; артикул і включення в комплект не вказані." : "Вибраний основний кут 107°."}</p><p>Загальний статус: попередня перевірка.</p>`;
    } else if (value.status === "out-of-range") {
      const heightText = value.facadeHeightStatus === "not-entered" ? "Висота фасаду не введена." : `Статус висоти фасаду: ${value.facadeHeightStatus}.`;
      result.innerHTML = `<p><strong>${esc(value.errorText)}</strong></p><p>Перевірка маси: не виконана, оскільки KH знаходиться поза діапазоном 200–450 мм.</p><p>${esc(heightText)}</p><p>Загальний статус: попередня перевірка.</p>`;
    } else if (value.status === "no-exact-row" && value.neighbouringRows?.length) {
      result.textContent = `${value.errorText}. Сусідні рядки ${value.neighbouringRows.join(" і ")} мм показані лише як довідка.`;
    } else {
      result.textContent = value.errorText || "Введіть KH і масу фасаду.";
    }
    const modelEligible = value.status === "matched" && value.facadeHeightStatus !== "out-of-described-range" && quantityValid;
    const massSavable = value.status === "matched" || ["below-range", "above-range", "no-exact-row", "out-of-range"].includes(value.status);
    lastCheck = { value, inputs: state, massKg: mass, quantity: quantityValid ? quantityValue.value : null, eligible: modelEligible, savable: massSavable };
    lastInputsSignature = signature;
    const selectionMass = Number.parseFloat(String(mass).replace(",", "."));
    onCalculation(value.status !== "incomplete" && value.status !== "invalid" ? {
      system: "hafele-free-flap-1.7-c", systemName: "Häfele Free Flap 1.7 C",
      status: value.status, savable: massSavable, eligible: modelEligible,
      title: `Free Flap 1.7 C, KH ${(value.cabinetHeightMm ?? state.cabinetHeightMm) || "—"} мм`,
      inputs: { ...state, totalFacadeMassKg: Number.isFinite(selectionMass) ? selectionMass : state.totalFacadeMassKg, massEstimate: (state.mode === "estimate" || state.massOrigin === "estimated") && lastEstimate?.status === "estimated" ? structuredClone(lastEstimate) : null },
      summary: `${value.massStatus || value.status}; KH ${(value.cabinetHeightMm ?? state.cabinetHeightMm) || "не задана"} мм; маса ${Number.isFinite(selectionMass) ? selectionMass : "не задана"} кг; фасад ${state.frontHeightMm || "не заданий"} мм; кут ${state.openingAngleDeg}°`,
      candidates: [{ modelName: `Free Flap 1.7 C ${state.openingAngleDeg}°`, article: FREE_FLAP_17_C.manufacturerArticle, quantity: quantityValid ? quantityValue.value : null, unit: FREE_FLAP_17_C.salesUnit }],
      result: structuredClone(value), assumptions: [value.facadeHeightStatus === "not-entered" ? "Висота фасаду не перевірена" : "Перевірка висоти фасаду за описом KRONAS", "Таблична маса не уточнює облік ручки", state.openingAngleDeg === "90" ? "Потрібен обмежувач із непідтвердженими артикулом і комплектністю" : "Обмежувач 90° не вибраний"],
      datasetVersion: FREE_FLAP_17_C.datasetVersion, verificationStatus: FREE_FLAP_17_C.verificationStatus,
    } : null);
    return value;
  };
  byId("flap17-check").addEventListener("click", refreshCheck);
  byId("flap17-calculate-mass").addEventListener("click", () => { massMode.value = "estimate"; renderMass(); });
  byId("flap17-use-estimate").addEventListener("click", () => {
    const estimate = readEstimate();
    if (estimate.status !== "estimated") return;
    byId("flap17-mass").value = String(estimate.massKg);
    lastEstimate = estimate;
    massMode.value = "manual";
    byId("flap17-mass-elements").value = "assembled";
    byId("flap17-mass").dataset.origin = "estimated";
    renderMass();
    refreshCheck();
  });
  byId("flap17-show-table").addEventListener("click", () => { byId("flap17-table").hidden = !byId("flap17-table").hidden; });
  byId("flap17-reset").addEventListener("click", () => {
    host.querySelectorAll("[data-flap17-panel] input").forEach((input) => { input.value = input.id === "flap17-handles" || input.id === "flap17-other" ? "0" : ""; delete input.dataset.origin; });
    host.querySelectorAll("[data-flap17-panel] select").forEach((select) => { select.selectedIndex = 0; });
    renderAngleSketch();
    byId("flap17-table").hidden = true;
    byId("flap17-mass").disabled = false;
    byId("flap17-use-estimate").disabled = true;
    massResult.className = "lift-result"; massResult.textContent = "Введіть загальну масу або параметри панелі для оцінки.";
    result.className = "lift-result"; result.textContent = "Введіть KH і масу фасаду.";
    lastEstimate = null; lastCheck = null; lastInputsSignature = ""; onCalculation(null);
  });
  for (const input of host.querySelectorAll("[data-flap17-panel] input, [data-flap17-panel] select")) {
    input.addEventListener("input", () => {
      if (input.id === "flap17-mass") { input.dataset.origin = "manual"; lastEstimate = null; refreshCheck(); }
      else if (massMode.value === "estimate" && ["flap17-front-height", "flap17-front-width", "flap17-thickness", "flap17-density", "flap17-density-source", "flap17-handles", "flap17-other", "flap17-facade-type"].includes(input.id)) renderMass();
      else refreshCheck();
    });
    input.addEventListener("change", () => {
      if (input.id === "flap17-mass-mode" || input.id === "flap17-facade-type") renderMass();
      else if (massMode.value === "estimate" && ["flap17-front-height", "flap17-front-width", "flap17-thickness", "flap17-density", "flap17-density-source", "flap17-handles", "flap17-other"].includes(input.id)) renderMass();
      else refreshCheck();
    });
  }
  renderAngleSketch();
  renderMass();
  return { check: refreshCheck, estimate: readEstimate };
}
