export const FREE_FLAP_315 = Object.freeze({
  manufacturer: "Häfele",
  family: "Free Flap",
  series: "3.15",
  verificationStatus: "preliminary-reference-only",
  datasetVersion: "provided-reference-summary-v1",
  sourceSummary: Object.freeze([
    { file: "Hafele_Free_Flap_315_Fornex_Reference.docx", status: "Попереднє зведення; у ньому вказано, що оригінальна інструкція не була повністю перевірена" },
    { file: "Подъёмник Häfele Free Flap 3.15 G.pdf", page: 1, status: "Довідкова картка моделі G; не повна монтажна інструкція виробника" },
  ]),
  modelsWithoutLoadedTables: Object.freeze(["D", "E", "F"]),
  modelG: Object.freeze({
    model: "G",
    manufacturerArticle: "372.91.333",
    supplierArticle: "62977",
    supplierArticleSource: "Код KRONAS із довідкової картки; потребує підтвердження",
    coverColor: "Сірий",
    mechanismMaterial: "Сталь, нікельоване покриття",
    coverMaterial: "Пластик",
    cabinetHeightMinMm: 350,
    cabinetHeightMaxMm: 650,
    minimumCabinetDepthMm: 132,
    depthMeasurementBasis: "Не уточнено: зовнішня чи корисна внутрішня глибина",
    openingAngleDeg: 107,
    angleLimit90Mentioned: true,
    angleLimitComponentsKnown: false,
    sourceFile: "Подъёмник Häfele Free Flap 3.15 G.pdf",
    sourcePage: 1,
  }),
  heightMassRows: Object.freeze({
    350: Object.freeze({ minMassKg: 13.5, maxMassKg: 27.3 }),
    400: Object.freeze({ minMassKg: 11.8, maxMassKg: 23.3 }),
    450: Object.freeze({ minMassKg: 10.4, maxMassKg: 20.5 }),
    500: Object.freeze({ minMassKg: 9.2, maxMassKg: 18.3 }),
    550: Object.freeze({ minMassKg: 8.3, maxMassKg: 16.5 }),
    600: Object.freeze({ minMassKg: 7.6, maxMassKg: 15.0 }),
    650: Object.freeze({ minMassKg: 6.9, maxMassKg: 14.0 }),
  }),
  adapterRequirements: Object.freeze({
    woodPanel: Object.freeze({ required: false, article: null, note: "Для дерев’яних/плитних фасадів адаптер у зведенні не вказаний" }),
    aluminum20: Object.freeze({ required: true, article: null, note: "Для алюмінієвої рамки 20 мм вказаний окремий адаптер; артикул у документах не наведений" }),
    solidGlass: Object.freeze({ required: true, article: null, note: "Для суцільного скла вказаний адаптер для приклеювання; артикул не наведений" }),
    other: Object.freeze({ required: null, article: null, note: "Сумісність інших типів рамок не підтверджена" }),
  }),
  packageContents: Object.freeze(["Лівий механізм", "Правий механізм", "Заглушки", "Кріпильні планки", "Інструкція", "Свердлильний кондуктор"]),
  salesUnit: null,
  packageQuantity: null,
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

export function calculateFreeFlap315Mass({ frontHeightMm, frontWidthMm, thicknessMm, densityKgM3, handlesTotalMassKg = 0, otherIncludedMassKg = 0, densitySource = "", facadeType = "wood-panel" } = {}) {
  const fields = [frontHeightMm, frontWidthMm, thicknessMm, densityKgM3].map(parseNumber);
  const handles = parseNumber(handlesTotalMassKg === "" ? 0 : handlesTotalMassKg);
  const extras = parseNumber(otherIncludedMassKg === "" ? 0 : otherIncludedMassKg);
  if ([...fields, handles, extras].some((field) => field.error)) return { status: "invalid", errorCode: "invalid-number", errorText: "Введіть коректне число" };
  if ([...fields, handles, extras].some((field) => field.empty)) return { status: "incomplete", errorCode: "incomplete", errorText: "Заповніть розміри панелі, товщину, щільність і сумарні маси додаткових елементів" };
  if (!["wood-panel"].includes(facadeType)) return { status: "invalid", errorCode: "unsupported-estimate", errorText: "Оцінка за однією щільністю призначена лише для однорідної дерев’яної або плитної панелі. Для скла, рамки та комбінованого фасаду введіть загальну масу вручну" };
  if (![...fields].every((field) => field.value > 0) || handles.value < 0 || extras.value < 0) return { status: "invalid", errorCode: "out-of-range", errorText: "Розміри, товщина та щільність мають бути додатними; маси добавок — невід’ємними" };
  if (typeof densitySource !== "string" || !densitySource.trim()) return { status: "invalid", errorCode: "missing-density-source", errorText: "Укажіть джерело щільності матеріалу" };
  const [height, width, thickness, density] = fields.map((field) => field.value);
  const areaM2 = height * width / 1_000_000;
  const volumeM3 = height * width * thickness / 1_000_000_000;
  const panelMassKg = volumeM3 * density;
  const selectionMassKg = panelMassKg + handles.value + extras.value;
  if (![areaM2, volumeM3, panelMassKg, selectionMassKg].every(Number.isFinite)) return { status: "invalid", errorCode: "numeric-range", errorText: "Значення виходять за числовий діапазон розрахунку" };
  return {
    status: "estimated",
    areaM2,
    volumeM3,
    panelMassKg,
    handlesTotalMassKg: handles.value,
    otherIncludedMassKg: extras.value,
    selectionMassKg,
    densityKgM3: density,
    densitySource: densitySource.trim(),
    massOrigin: "estimated-panel-plus-user-entered-additions",
    method: "Геометрична оцінка панелі; не формула виробника підйомника",
    sourceFile: "Користувацьке введення щільності; довідкові документи Free Flap",
  };
}

export function checkFreeFlap315Mount({ cabinetDepthMm, facadeType, openingMethod, openingAngleDeg = 107 } = {}) {
  const depth = parseNumber(cabinetDepthMm);
  const notes = [];
  let depthStatus = "not-checked";
  if (depth.error || (!depth.empty && depth.value <= 0)) {
    depthStatus = "invalid";
    notes.push("Введіть коректну глибину корпуса");
  } else if (depth.empty) {
    notes.push("Глибина корпуса не вказана; перевірка монтажного обмеження не виконана");
  } else if (depth.value < FREE_FLAP_315.modelG.minimumCabinetDepthMm) {
    depthStatus = "below-reference-minimum";
    notes.push("Глибина нижча за значення 132 мм із довідки; база вимірювання в документі не уточнена");
  } else {
    depthStatus = "meets-reference-number";
    notes.push("Число глибини не менше за 132 мм із довідки, але база вимірювання та повна монтажна сумісність не підтверджені");
  }
  const adapter = FREE_FLAP_315.adapterRequirements[facadeType] || FREE_FLAP_315.adapterRequirements.other;
  if (adapter.required === true) notes.push(adapter.note);
  else if (adapter.required === null) notes.push(adapter.note);
  else if (!facadeType) notes.push("Тип фасаду не вказаний; необхідність адаптера не перевірена");
  if (openingMethod === "push") notes.push("Відкривання натисканням потребує перевірки сумісного виконання та компонентів; базовий артикул G сам по собі не підтверджує Push-to-open");
  else if (openingMethod !== "handle") notes.push("Спосіб відкривання не вказаний");
  if (Number(openingAngleDeg) === 90) notes.push("Обмеження кута до 90° згадане у Word-зведенні; необхідні компоненти не встановлені");
  else if (Number(openingAngleDeg) !== 107) notes.push("Кут відкривання не підтверджений наданою довідкою");
  notes.push("Перевірені монтажні креслення та карта присадки відсутні");
  return {
    status: depthStatus === "invalid" ? "invalid" : notes.length ? "preliminary-review" : "preliminary-review",
    depthMm: depth.value ?? null,
    depthStatus,
    minimumReferenceDepthMm: FREE_FLAP_315.modelG.minimumCabinetDepthMm,
    depthMeasurementBasis: FREE_FLAP_315.modelG.depthMeasurementBasis,
    adapter,
    notes,
    productionDrillingAvailable: false,
  };
}

export function checkFreeFlap315({ cabinetHeightMm, totalFacadeMassKg } = {}) {
  const base = { status: "incomplete", model: "G", manufacturerArticle: FREE_FLAP_315.modelG.manufacturerArticle, cabinetHeightMm: null, totalFacadeMassKg: null, selectedRow: null };
  const kh = parseNumber(cabinetHeightMm), mass = parseNumber(totalFacadeMassKg);
  if (kh.error || mass.error) return { ...base, status: "invalid", errorCode: "invalid-number", errorText: "Введіть коректне число" };
  if (kh.empty || mass.empty) return { ...base, status: "incomplete", errorCode: "incomplete", errorText: "Введіть висоту корпуса KH і загальну масу фасаду з ручкою" };
  if (kh.value <= 0 || mass.value < 0) return { ...base, status: "invalid", cabinetHeightMm: kh.value, totalFacadeMassKg: mass.value, errorCode: "out-of-range", errorText: "Висота корпуса має бути додатною, маса — невід’ємною" };
  if (kh.value < 350 || kh.value > 650) return { ...base, status: "out-of-range", cabinetHeightMm: kh.value, totalFacadeMassKg: mass.value, errorCode: "height-out-of-range", errorText: "Висота поза діапазоном наданої довідки" };
  const row = FREE_FLAP_315.heightMassRows[kh.value];
  if (!row) return { ...base, status: "no-exact-row", cabinetHeightMm: kh.value, totalFacadeMassKg: mass.value, errorCode: "no-exact-row", errorText: "Для цієї висоти в наданій довідці немає точного рядка", neighbouringRows: Object.keys(FREE_FLAP_315.heightMassRows).map(Number).filter((height) => height < kh.value).slice(-1).concat(Object.keys(FREE_FLAP_315.heightMassRows).map(Number).find((height) => height > kh.value) || []) };
  const common = { ...base, cabinetHeightMm: kh.value, totalFacadeMassKg: mass.value, selectedRow: { cabinetHeightMm: kh.value, ...row }, sourceFile: FREE_FLAP_315.modelG.sourceFile, sourcePage: FREE_FLAP_315.modelG.sourcePage, verificationStatus: FREE_FLAP_315.verificationStatus, rangeRule: "minMassKg ≤ totalFacadeMassKg ≤ maxMassKg" };
  if (mass.value < row.minMassKg) return { ...common, status: "below-range", errorCode: "below-range", errorText: "Маса нижча за діапазон G" };
  if (mass.value > row.maxMassKg) return { ...common, status: "above-range", errorCode: "above-range", errorText: "Маса вища за діапазон G" };
  return { ...common, status: "matched", errorCode: null, errorText: "Відповідає діапазону G за наданою довідкою", preliminary: true, otherModelsStatus: "Для перевірки D/E/F необхідні їхні таблиці" };
}

export function runFreeFlap315Checks() {
  const checks = [];
  const check = (name, ok) => checks.push({ name, ok: Boolean(ok) });
  const expected = [
    [350,13.5,"matched"],[350,27.3,"matched"],[350,13.499999,"below-range"],[350,27.300001,"above-range"],
    [400,12,"matched"],[450,10,"below-range"],[500,12,"matched"],[500,18.3,"matched"],[500,18.300001,"above-range"],
    [600,15,"matched"],[650,6.9,"matched"],[650,14,"matched"],[425,12,"no-exact-row"],[349.999,20,"out-of-range"],[650.001,10,"out-of-range"],
  ];
  for (const [height,mass,status] of expected) check(`sample ${height}/${mass}`,checkFreeFlap315({cabinetHeightMm:height,totalFacadeMassKg:mass}).status===status);
  for (const [height,row] of Object.entries(FREE_FLAP_315.heightMassRows)) {
    for (const [bound,mass,want] of [["min-below",row.minMassKg-0.000001,"below-range"],["min-equal",row.minMassKg,"matched"],["max-equal",row.maxMassKg,"matched"],["max-above",row.maxMassKg+0.000001,"above-range"]]) {
      check(`range ${height}/${bound}`,checkFreeFlap315({cabinetHeightMm:Number(height),totalFacadeMassKg:mass}).status===want);
    }
  }
  const empty = checkFreeFlap315({cabinetHeightMm:"",totalFacadeMassKg:""});
  check("empty is incomplete",empty.status==="incomplete");
  check("partial numeric string rejected",checkFreeFlap315({cabinetHeightMm:"500abc",totalFacadeMassKg:12}).status==="invalid");
  check("comma decimal accepted",checkFreeFlap315({cabinetHeightMm:"500",totalFacadeMassKg:"12,5"}).status==="matched");
  check("zero mass accepted at parsing but below range",checkFreeFlap315({cabinetHeightMm:500,totalFacadeMassKg:0}).status==="below-range");
  check("negative mass rejected",checkFreeFlap315({cabinetHeightMm:500,totalFacadeMassKg:-0.01}).status==="invalid");
  check("infinite value rejected",checkFreeFlap315({cabinetHeightMm:Infinity,totalFacadeMassKg:12}).status==="invalid");
  check("depth 132 is threshold only",checkFreeFlap315Mount({cabinetDepthMm:132,facadeType:"woodPanel",openingMethod:"handle"}).depthStatus==="meets-reference-number");
  check("depth 131.999 below threshold",checkFreeFlap315Mount({cabinetDepthMm:131.999,facadeType:"woodPanel",openingMethod:"handle"}).depthStatus==="below-reference-minimum");
  check("blank depth incomplete",checkFreeFlap315Mount({cabinetDepthMm:"",facadeType:"woodPanel",openingMethod:"handle"}).depthStatus==="not-checked");
  check("aluminum needs unknown adapter article",checkFreeFlap315Mount({cabinetDepthMm:132,facadeType:"aluminum20",openingMethod:"handle"}).adapter.required===true&&checkFreeFlap315Mount({cabinetDepthMm:132,facadeType:"aluminum20",openingMethod:"handle"}).adapter.article===null);
  check("glass needs unknown adapter article",checkFreeFlap315Mount({cabinetDepthMm:132,facadeType:"solidGlass",openingMethod:"handle"}).adapter.required===true&&checkFreeFlap315Mount({cabinetDepthMm:132,facadeType:"solidGlass",openingMethod:"handle"}).adapter.article===null);
  check("push not confirmed by base article",checkFreeFlap315Mount({cabinetDepthMm:132,facadeType:"woodPanel",openingMethod:"push"}).notes.some((note)=>note.includes("не підтверджує Push-to-open")));
  check("other models do not have data",FREE_FLAP_315.modelsWithoutLoadedTables.join("")==="DEF"&&!FREE_FLAP_315.heightMassRows.D);
  check("supplier and manufacturer articles distinct",FREE_FLAP_315.modelG.manufacturerArticle!==FREE_FLAP_315.modelG.supplierArticle);
  check("no current price stored",!Object.hasOwn(FREE_FLAP_315.modelG,"priceUAH")&&FREE_FLAP_315.modelG.supplierArticle==="62977");
  const estimate=calculateFreeFlap315Mass({frontHeightMm:500,frontWidthMm:1000,thicknessMm:18,densityKgM3:700,handlesTotalMassKg:0.2,otherIncludedMassKg:0,densitySource:"Контрольне введення",facadeType:"wood-panel"});
  check("panel estimate example",estimate.status==="estimated"&&estimate.areaM2===0.5&&estimate.volumeM3===0.009&&estimate.panelMassKg===6.3&&estimate.selectionMassKg===6.5);
  check("missing density source rejected",calculateFreeFlap315Mass({frontHeightMm:500,frontWidthMm:1000,thicknessMm:18,densityKgM3:700,handlesTotalMassKg:0,otherIncludedMassKg:0,facadeType:"wood-panel"}).status==="invalid");
  check("glass one-density estimate refused",calculateFreeFlap315Mass({frontHeightMm:500,frontWidthMm:1000,thicknessMm:18,densityKgM3:700,handlesTotalMassKg:0,otherIncludedMassKg:0,densitySource:"x",facadeType:"solidGlass"}).status==="invalid");
  return { ok: checks.every((item) => item.ok), checks };
}

function esc(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char]);
}

export function mountFreeFlap315(host, { onCalculation = () => {} } = {}) {
  host.innerHTML = `
    <h2>Häfele Free Flap 3.15</h2>
    <div class="flap-subtabs" role="tablist" aria-label="Розділи Häfele Free Flap 3.15">
      <button type="button" role="tab" aria-selected="true" data-free-flap-section="selection">Підбір</button>
      <button type="button" role="tab" aria-selected="false" data-free-flap-section="characteristics">Характеристики</button>
      <button type="button" role="tab" aria-selected="false" data-free-flap-section="components">Комплектуючі</button>
      <button type="button" role="tab" aria-selected="false" data-free-flap-section="documents">Документи</button>
    </div>
    <section role="tabpanel" data-free-flap-panel="selection">
      <div class="flap-grid">
        <label>Висота корпуса KH, мм<input id="flap-kh" type="number" step="any" inputmode="decimal"></label>
        <label>Маса фасаду разом із ручкою, кг<input id="flap-total-mass" type="number" min="0" step="any" inputmode="decimal"></label>
        <label>Глибина корпуса, мм<input id="flap-depth" type="number" min="0" step="any" inputmode="decimal"><small>Джерело не уточнює, зовнішня це глибина чи корисна внутрішня.</small></label>
        <label>Тип фасаду<select id="flap-facade-type"><option value="">Не вказано</option><option value="woodPanel">Дерев’яний / плитний</option><option value="aluminum20">Алюмінієва рамка 20 мм</option><option value="solidGlass">Суцільне скло</option><option value="other">Інший</option></select></label>
        <label>Спосіб відкривання<select id="flap-opening"><option value="">Не вказано</option><option value="handle">З ручкою</option><option value="push">Натисканням</option></select></label>
        <label>Кут відкривання<select id="flap-angle"><option value="107">107°</option><option value="90">Обмеження до 90° (згадане у зведенні)</option></select></label>
      </div>
      <div class="flap-actions"><button type="button" id="flap-check" class="primary">Перевірити модель G</button><button type="button" id="flap-reset">Скинути</button></div>
      <p class="flap-origin">Попередня перевірка за наданою довідкою. Не є підтвердженою рекомендацією виробника.</p>
      <div id="flap-result" class="lift-result" role="status" aria-live="polite">Введіть висоту корпуса KH і загальну масу фасаду з ручкою</div>
      <div id="flap-install-result" class="lift-result" role="status" aria-live="polite">Монтажна перевірка не виконана</div>
      <details class="lift-method"><summary>Оцінити масу однорідної панелі</summary>
        <div class="flap-grid">
          <label>Висота фасаду, мм<input id="flap-front-height" type="number" min="0" step="any" inputmode="decimal"></label>
          <label>Ширина фасаду, мм<input id="flap-front-width" type="number" min="0" step="any" inputmode="decimal"></label>
          <label>Товщина, мм<input id="flap-thickness" type="number" min="0" step="any" inputmode="decimal"></label>
          <label>Щільність, кг/м³<input id="flap-density" type="number" min="0" step="any" inputmode="decimal"></label>
          <label>Джерело щільності<input id="flap-density-source" type="text" maxlength="240" placeholder="Наприклад, паспорт матеріалу"></label>
          <label>Сумарна маса ручок, кг<input id="flap-handles-mass" type="number" min="0" step="any" value="0" inputmode="decimal"></label>
          <label>Інші елементи, що враховуються, кг<input id="flap-other-mass" type="number" min="0" step="any" value="0" inputmode="decimal"></label>
        </div>
        <p>Розрахунок доступний лише для однорідного дерев’яного/плитного фасаду. Для скла, рамки та комбінованих фасадів введіть загальну масу вручну.</p>
        <div class="flap-actions"><button type="button" id="flap-estimate" class="primary">Розрахувати масу</button><button type="button" id="flap-use-estimate" disabled>Використати розраховану масу</button></div>
        <div id="flap-estimate-result" class="lift-result" role="status" aria-live="polite">Щільність не задана заздалегідь: введіть значення та джерело.</div>
      </details>
    </section>
    <section role="tabpanel" data-free-flap-panel="characteristics" hidden>
      <h3>Картка моделі G</h3>
      <dl class="flap-facts"><dt>Виробник</dt><dd>Häfele</dd><dt>Сімейство / серія</dt><dd>Free Flap 3.15</dd><dt>Модель</dt><dd>G</dd><dt>Артикул виробника</dt><dd>372.91.333</dd><dt>Код KRONAS із довідки</dt><dd>62977 — потребує підтвердження</dd><dt>Колір заглушок</dt><dd>Сірий</dd><dt>Механізм</dt><dd>Сталь, нікельоване покриття</dd><dt>Заглушки</dt><dd>Пластик</dd><dt>Висота корпуса KH</dt><dd>350–650 мм за довідкою</dd><dt>Глибина корпуса</dt><dd>Мінімум 132 мм за довідкою; вимірювальна база не уточнена</dd><dt>Кут</dt><dd>107°</dd><dt>Призначення</dt><dd>Підйом суцільного фасаду вгору</dd></dl>
      <p>У довідці згадані дерев’яні фасади, алюмінієві рамки та скло з відповідними адаптерами. Максимальна ширина не вказана. Літерні моделі не переводяться в ньютони.</p>
      <p>Можливість обмеження до 90° згадана лише у Word-зведенні; необхідні компоненти не встановлені. Діапазони окремих регулювань ±1,5 мм потребують уточнення за оригінальною інструкцією.</p>
      <p class="lift-unverified">Статус: попереднє зведення. Ціна 2 981,85 грн із картки не використовується як поточна ціна. Наявність невідома.</p>
      <h3>Таблиця маси моделі G</h3>
      <div class="lift-table-wrap"><table><thead><tr><th>KH корпуса, мм</th><th>Мін. маса, кг</th><th>Макс. маса, кг</th></tr></thead><tbody>${Object.entries(FREE_FLAP_315.heightMassRows).map(([height,row])=>`<tr><th>${height}</th><td>${row.minMassKg.toFixed(1)}</td><td>${row.maxMassKg.toFixed(1)}</td></tr>`).join("")}</tbody></table></div>
      <p class="lift-unverified">Таблиця перенесена з наданої довідкової картки PDF, стор. 1; не підтверджена за повною оригінальною таблицею виробника.</p>
      <h3>Моделі D, E і F</h3><p>Згадані у зведенні. Таблиця підбору не завантажена. Артикули та діапазони не призначаються.</p>
    </section>
    <section role="tabpanel" data-free-flap-panel="components" hidden>
      <p class="flap-origin">Склад, указаний у довідці; комплектація конкретної пропозиції потребує підтвердження.</p>
      <ul>${FREE_FLAP_315.packageContents.map((part)=>`<li>${esc(part)}</li>`).join("")}</ul>
      <p>Довідка перелічує лівий і правий механізми, але одиниця продажу та обсяг артикулу 372.91.333 не встановлені. Кількість упаковок автоматично не розраховується.</p>
      <h3>Адаптери</h3><ul><li>${esc(FREE_FLAP_315.adapterRequirements.aluminum20.note)}; артикул не вказаний.</li><li>${esc(FREE_FLAP_315.adapterRequirements.solidGlass.note)}; артикул не вказаний.</li><li>${esc(FREE_FLAP_315.adapterRequirements.other.note)}</li></ul>
      <p>Відкривання натисканням потребує перевірки сумісного виконання та компонентів. Базовий артикул G сам по собі не підтверджує Push-to-open.</p>
      <p>Код KRONAS 62977 зберігається окремо від артикулу виробника 372.91.333 і потребує підтвердження. Склад поставки, одиниця замовлення та пакування залишаються невідомими.</p>
    </section>
    <section role="tabpanel" data-free-flap-panel="documents" hidden>
      <h3>Джерела відомостей</h3>
      <ul>${FREE_FLAP_315.sourceSummary.map((source)=>`<li><strong>${esc(source.file)}</strong>${source.page ? `, стор. ${source.page}` : ""} — ${esc(source.status)}</li>`).join("")}</ul>
      <p>Зведення та PDF не є двома незалежними підтвердженнями одного параметра. Самих вихідних файлів у поточному проєкті немає; зовнішній шлях комп’ютера в інтерфейс не підставляється.</p>
      <p>У цій версії немає оригінальної монтажної інструкції. Не формуються координати свердління, глибини, зазори, виробнича карта та замовлення.</p>
      <p>Після отримання оригінального каталогу можна оновити дані та статус перевірки. Файли з проєкту зараз не можна відкрити з інтерфейсу.</p>
    </section>`;

  const byId = (id) => host.querySelector(`#${id}`);
  const result = byId("flap-result"), installResult = byId("flap-install-result"), estimateResult = byId("flap-estimate-result");
  const sections = [...host.querySelectorAll("[data-free-flap-section]")];
  sections.forEach((button) => button.addEventListener("click", () => {
    sections.forEach((candidate) => {
      const active = candidate === button;
      candidate.setAttribute("aria-selected", String(active));
      candidate.tabIndex = active ? 0 : -1;
      host.querySelector(`[data-free-flap-panel="${candidate.dataset.freeFlapSection}"]`).hidden = !active;
    });
  }));
  const updateInstall = () => {
    const value = checkFreeFlap315Mount({ cabinetDepthMm: byId("flap-depth").value, facadeType: byId("flap-facade-type").value, openingMethod: byId("flap-opening").value, openingAngleDeg: byId("flap-angle").value });
    installResult.className = `lift-result ${value.depthStatus === "below-reference-minimum" || value.depthStatus === "invalid" ? "no-match" : ""}`;
    installResult.innerHTML = `<strong>Перевірка встановлення: попередня</strong><p>Глибина корпуса: ${value.depthMm === null ? "не вказана" : `${value.depthMm} мм`}; числовий поріг довідки: ${value.minimumReferenceDepthMm} мм.</p><p>${value.notes.map(esc).join("; ")}</p><p>Основа вимірювання: ${esc(value.depthMeasurementBasis)}. Повна монтажна сумісність не підтверджена.</p>`;
  };
  const runCheck = () => {
    const value = checkFreeFlap315({ cabinetHeightMm: byId("flap-kh").value, totalFacadeMassKg: byId("flap-total-mass").value });
    onCalculation(value.status === "matched" ? value : null);
    result.className = `lift-result ${value.status === "matched" ? "calculated" : value.status === "incomplete" ? "" : "no-match"}`;
    if (value.status === "matched") {
      result.innerHTML = `<p><strong>Häfele Free Flap 3.15 G</strong></p><p>Артикул ${value.manufacturerArticle}, сірі заглушки.</p><p>Висота корпуса KH: ${value.cabinetHeightMm} мм.<br>Маса фасаду разом із ручкою: ${value.totalFacadeMassKg} кг.<br>Діапазон за довідкою: ${value.selectedRow.minMassKg.toFixed(1)}–${value.selectedRow.maxMassKg.toFixed(1)} кг.</p><p>Відповідає таблиці за висотою та масою. Перевірка попередня; оригінальні таблиця виробника та монтажні умови потребують підтвердження.</p>`;
    } else {
      const extra = value.status === "below-range" || value.status === "above-range" ? `<p>${esc(value.errorText)}. Для перевірки D/E/F необхідні їхні таблиці.</p>` : value.status === "no-exact-row" && value.neighbouringRows?.length ? `<p>${esc(value.errorText)} Сусідні рядки KH ${value.neighbouringRows.join(" і ")} мм показані лише для довідки.</p>` : `<p>${esc(value.errorText)}</p>`;
      result.innerHTML = extra;
    }
    updateInstall();
    return value;
  };
  const estimate = () => {
    const value = calculateFreeFlap315Mass({
      frontHeightMm: byId("flap-front-height").value,
      frontWidthMm: byId("flap-front-width").value,
      thicknessMm: byId("flap-thickness").value,
      densityKgM3: byId("flap-density").value,
      densitySource: byId("flap-density-source").value,
      handlesTotalMassKg: byId("flap-handles-mass").value,
      otherIncludedMassKg: byId("flap-other-mass").value,
      facadeType: byId("flap-facade-type").value === "woodPanel" ? "wood-panel" : byId("flap-facade-type").value,
    });
    if (value.status !== "estimated") {
      estimateResult.className = `lift-result ${value.status === "invalid" ? "no-match" : ""}`;
      estimateResult.textContent = value.errorText;
      byId("flap-use-estimate").disabled = true;
      return value;
    }
    estimateResult.className = "lift-result calculated";
    estimateResult.innerHTML = `<p>Площа: ${value.areaM2.toLocaleString("ru-RU",{minimumFractionDigits:3,maximumFractionDigits:3})} м²; об’єм: ${value.volumeM3.toLocaleString("ru-RU",{maximumFractionDigits:9})} м³.</p><p>Маса панелі: ${value.panelMassKg.toLocaleString("ru-RU",{maximumFractionDigits:9})} кг. Ручки: ${value.handlesTotalMassKg} кг; інші елементи: ${value.otherIncludedMassKg} кг.</p><p><strong>Загальна маса для підбору: ${value.selectionMassKg.toLocaleString("ru-RU",{maximumFractionDigits:9})} кг.</strong></p><small>${esc(value.method)}. Джерело щільності: ${esc(value.densitySource)}.</small>`;
    byId("flap-use-estimate").disabled = false;
    return value;
  };
  byId("flap-check").addEventListener("click", runCheck);
  byId("flap-reset").addEventListener("click", () => {
    host.querySelectorAll("[data-free-flap-panel] input").forEach((input) => { input.value = ""; });
    host.querySelectorAll("[data-free-flap-panel] select").forEach((select) => { select.selectedIndex = 0; });
    byId("flap-handles-mass").value = "0";
    byId("flap-other-mass").value = "0";
    result.className = "lift-result";
    result.textContent = "Введіть висоту корпуса KH і загальну масу фасаду з ручкою";
    installResult.className = "lift-result";
    installResult.textContent = "Монтажна перевірка не виконана";
    estimateResult.className = "lift-result";
    estimateResult.textContent = "Щільність не задана заздалегідь: введіть значення та джерело.";
    byId("flap-use-estimate").disabled = true;
    onCalculation(null);
  });
  byId("flap-estimate").addEventListener("click", estimate);
  byId("flap-use-estimate").addEventListener("click", () => {
    const value = estimate();
    if (value.status !== "estimated") return;
    byId("flap-total-mass").value = String(value.selectionMassKg);
    byId("flap-total-mass").dataset.origin = "estimated";
    runCheck();
  });
  for (const id of ["flap-depth", "flap-facade-type", "flap-opening", "flap-angle"]) byId(id).addEventListener("input", updateInstall);
  byId("flap-total-mass").addEventListener("input", () => { byId("flap-total-mass").dataset.origin = "manual"; runCheck(); });
  byId("flap-kh").addEventListener("input", runCheck);
  for (const id of ["flap-front-height", "flap-front-width", "flap-thickness", "flap-density", "flap-density-source", "flap-handles-mass", "flap-other-mass"]) byId(id).addEventListener("input", () => {
    if (byId("flap-use-estimate").disabled) return;
    const value = estimate();
    if (value.status === "estimated" && byId("flap-total-mass").dataset.origin === "estimated") {
      byId("flap-total-mass").value = String(value.selectionMassKg);
      runCheck();
    } else if (byId("flap-total-mass").dataset.origin === "estimated") {
      byId("flap-total-mass").value = "";
      byId("flap-total-mass").dataset.origin = "stale-estimate";
      runCheck();
    }
  });
  return { check: runCheck, estimate };
}
