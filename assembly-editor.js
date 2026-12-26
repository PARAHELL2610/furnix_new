import { mountWorkspaceNavigation } from './workspace-navigation.mjs';
import { precisionParts, profileOf, validPrecisionConstruction } from './cad-precision-profile.mjs';
import { rectangularPanelFrame } from './panel-frame.mjs';
import { KNOWN_KEYS, activeExternal, collectExtensions, exportV4, externalDependencies, lostTargets, unknownParameters, validDiagnostics, withExtensions } from './project-format.mjs';
import { countertopCutoutVertices, countertopError, countertopPlacement } from './countertop.mjs';
import { mountCountertopPanel } from './countertop-ui.mjs?v=2';
import { prepareCandidate } from './project-transaction.mjs';
import { evaluateGraph } from './dependency-graph.mjs';
import { describeChange, describeNewCabinet, recalculateOverride } from './change-preview.mjs';
import { createChangeWizard } from './change-wizard-ui.mjs';
import { createProjectStartDialog } from './project-start-dialog.mjs';
import { createAiCore } from './ai/core.mjs';
import { mountAiPreview } from './ai/preview-ui.mjs';
import { buildProjectGraph } from './product-graph.mjs';
import { createIntegrityCheck, createNormalizer } from './project-integrity.mjs';
import { activatePanelIdentity, completeIdentity, copyPanelIdentity, identityMatchesParameters, insertShelf, legacyShelfId, panelIdForName, reconcilePanels, removeShelf, shelfKey, validPanelIdentity, MAX_SHELVES } from './panel-identity.mjs';
import { createPrecisionPanel } from './precision-ui.mjs';
import { buildPrecisionBom, precisionHardwareRows } from './precision-bom.mjs';
import { calculateHardwareBom, syncHardwareBom, validHardwareSelection, validateHardwareRules, projectHardwareBom } from './hardware-bom-engine.mjs';
import { createInterfaceBomPanel } from './interface-bom.mjs';
import { mountReferenceCatalog, remapReferenceLinks } from './reference-catalog.mjs';
import { createHardwareBomPanel } from './hardware-bom-ui.mjs';
import { createUniversalExportPanel } from './universal-export-ui.mjs';
import { createManufacturingPanel } from './manufacturing/ui.mjs';
import {
  HARDWARE_TEMPLATE_STORAGE_KEY, SUPPLIERS_STORAGE_KEY, PRICES_STORAGE_KEY,
  applyHardwareTemplate, createHardwareTemplate, compareSupplierCosts,
  previewHardwareTemplate, previewPriceCsv, importPriceCsv, validStage4Supplier,
} from './stage4-supplier-comparison.mjs';
import {createStage7DrawerSelection} from './stage7-hafele-drawer.mjs';
import { hardwareKinds, hardwareCatalogItems, hardwareCatalogSources, hardwareItemKey } from './hardware-catalog.mjs';
import { calculateShelfInstallation, shelfSupport } from './shelf-installation.mjs';
import { calculateWallShelf, validWallShelfParameters, wallShelfBases } from './wall-shelf.mjs';
import { aventosSeries, validAventosSetup, planAventos, calculateAventosInstallation } from './aventos-installation.mjs';
import { mountTechTemplates } from './tech-data/assembly-adapter.mjs';
import { mountDrawerSystems } from './drawer-systems-ui.mjs';
import { cabinetCorner, cabinetCornerSigns, projectedResizeDelta, resizeFromCorner } from './cabinet-resize.mjs';
import { facadeHardwarePreview } from './facade-hardware-preview.mjs';
import { blum110, detailedHinge, freeSpaceD, isFreeSpaceD } from './facade-hardware-profiles.mjs';
import { assignFacadeHinges, assignReferenceHinges, calculateHingeInstallation, hingeFrontGap, hingeProblems, isDoorPanel, withHingeArmCover } from './hinge-installation.mjs';
import { createHingePanel } from './hinge-ui.mjs';
import { verification } from './hardware-machining.mjs';
import { partLabel } from './part-labels.mjs';
import { describeGroove, drawerBottomGrooves } from './drawer-grooves.mjs';
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  validLayout, layoutParts, layoutIssues, newLayout, splitOpening, setOpeningSize,
  openingAt, snapPanelCenter, insertPanel, resolveLayout, cabinetInterior, mountSketchMode,
  panelAt, panelRegion, movePanel, removePanel, parseSketchCommand, planSketchCommand,
} from "./sketch-mode.js?v=7";
import { createUndoHistory } from "./project-history.js?v=1";
import { viewPresets, viewFrustum, viewCameraPosition } from "./view-presets.js?v=1";
import { mountLiftCalculator } from "./lift-calculator.js?v=9";
import { DEFAULT_XRAY_STATE, applyXrayState, normalizeXrayState } from "./xray-view.mjs";

const byId = (id) => document.getElementById(id);
const viewport = byId("viewport");
let xrayState = { ...DEFAULT_XRAY_STATE };
const sidebar = document.querySelector("main > aside");
const colors = { oak: 0xc49a62, white: 0xe6e9ea, graphite: 0x525b66, hdf: 0x9eaaad };
const hardwareCategories = new Set(["case-joint", "back-panel", "shelf-support", "reinforcement"]);
const hardwareCategoryLabels = {
  "case-joint": "Корпусне з’єднання",
  "back-panel": "Кріплення задньої стінки",
  "shelf-support": "Полицетримач",
  reinforcement: "Підсилювальний кутик",
};
const hardwareTypes = [
  ["confirmat", "Конфірмат"],
  ["dowel", "Шкант"],
  ["minifix", "Minifix"],
  ["rafix", "Rafix"],
  ["screw", "Саморіз"],
  ["angle-bracket", "Кутик"],
];
const hardwareTypeLabels = Object.fromEntries(hardwareTypes);
const products = [];
let selected = { productId: null, partId: null, connectionId: null, hardwareComponentId: null };
let serial = 0;
let hardwareDraft = false;
let pendingExternalCsv = null;
let externalCsvFile = null;
let voiceRecognition = null;
// Finishes the current recording by hand when the browser never sends the "end" event.
let voiceFinish = null;
let voiceDraft = null;
let voiceSetDraft = null;
let voiceSetPreviewBoxes = [];
let latestAssemblyAnalysis = { issues: [], order: [], ranks: new Map(), zones: [] };
let latestProjectIssues = [];
let latestDependencies = { order: [], errors: [] };
// Set when the wizard panel is mounted; without it every edit is applied directly.
let changeWizard = null;
let wizardSession = null;
let projectStartDialog = null;
let availableConstructionChanges = [];
let constructionChangeNotice = "";
let refreshTechTemplates = null;
let refreshHingeUi = null;
// The drilling operation picked in the drilling list; it is marked in 3D while its panel stays selected.
let focusedDrilling = null;
let enableXray = null;
let refreshManufacturingUi = null;
const libraryStorageKey = "furnix.personal-module-library.v1";
// Catalog codes: the legacy oak/white/graphite/hdf plus any user code of Latin letters, digits, "-" and "_".
// Back panels always use "hdf"; thickness 0 means "not set", color is the 3D display color.
const materialCodePattern = /^[a-z0-9_-]{1,40}$/;
const materialColorPattern = /^#[0-9a-f]{6}$/i;
const defaultMaterialCatalog = () => [
  { code: "oak", name: "Дуб натуральний ЛДСП", unit: "лист", currency: "", supplier: "", price: "", priceSource: "", priceDate: "", priceValidUntil: "", priceStatus: "needs-review", grain: "directional" },
  { code: "white", name: "Білий ЛДСП", unit: "лист", currency: "", supplier: "", price: "", priceSource: "", priceDate: "", priceValidUntil: "", priceStatus: "needs-review", grain: "directional" },
  { code: "graphite", name: "Графіт ЛДСП", unit: "лист", currency: "", supplier: "", price: "", priceSource: "", priceDate: "", priceValidUntil: "", priceStatus: "needs-review", grain: "directional" },
  { code: "hdf", name: "ХДФ", unit: "лист", currency: "", supplier: "", price: "", priceSource: "", priceDate: "", priceValidUntil: "", priceStatus: "needs-review", grain: "none" },
];
const defaultSupplierProfile = (overrides = {}) => ({
  id: "viyarpro-ua",
  name: "ВИЯР / ViyarPro",
  country: "Україна",
  orderChannel: "ViyarPro",
  status: "needs-confirmation",
  services: ["Розкрій плит", "Крайкування", "Фрезерування", "Присадка"],
  acceptedFormats: [
    "CSV: фіксований порядок із 10 полів для ViyarPro",
    "БАЗИС через Bazis2Viyar; опубліковане посилання для завантаження зараз недоступне",
  ],
  lastVerifiedAt: "",
  sources: [
    "https://viyar.ua/ua/catalog/uslugi/",
    "https://www.viyar.pro/service/doc/?cid=dsp&s=intro",
    "https://www.viyar.pro/service/doc/?cid=dsp&s=details-import",
    "https://www.viyar.pro/service/doc/?cid=dsp&s=import-export",
    "https://www.viyar.pro/service/doc/?cid=dsp&s=cost",
    "https://www.viyar.pro/service/doc/?cid=dsp&s=limitations",
    "https://viyar.ua/ua/downloads/",
  ],
  ...overrides,
});
const defaultCollisionSettings = () => ({
  doorOpenAngle: 95,
  singleDoorHinge: "left",
  drawerExtension: 400,
  angularStep: 5,
  linearStep: 25,
  clearance: 10,
  toolAccessDepth: 100,
  toolAccessWidth: 80,
  showSweptEnvelope: true,
});
const defaultAssemblyPlan = () => ({ operations: [] });
const createProjectResources = () => ({
  id: `project-${globalThis.crypto?.randomUUID?.() || Date.now()}`,
  revision: 0,
  history: [],
  cutSettings: { trim: 10, minRemnant: 300, machineLength: 0, machineWidth: 0 },
  collisionSettings: defaultCollisionSettings(),
  environmentZones: [],
  assemblyPlan: defaultAssemblyPlan(),
  supplierProfile: defaultSupplierProfile(),
  estimates: [],
  liftCalculations: [],
  liftSpecificationItems: [],
  drawerSelections: [],
  remnants: [],
  materials: defaultMaterialCatalog(),
  supplierProfiles: [],
  importedPrices: {},
  hardwareTemplates: [],
});
let projectResources = createProjectResources();

const styles = document.createElement("style");
styles.textContent = `
  #assembly-panel{border:1px solid #344a63;border-radius:10px;background:#111c2c;padding:12px;margin:12px 0 18px}
  #assembly-panel h2{margin:4px 0 10px}
  #input-source-tabs{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin:8px 0}
  #input-source-tabs button{font-size:11px;padding:7px 5px}
  #input-source-tabs button[aria-selected="true"]{border-color:#79d3c0;background:#24453f}
  .input-source-panel{border:1px solid #344a63;border-radius:8px;padding:9px;margin:7px 0 12px}
  .input-source-panel[hidden]{display:none}
  .input-source-panel h3{margin:2px 0 7px;font-size:12px;color:#c5d6d3}
  .source-actions{display:grid;grid-template-columns:1fr 1fr;gap:5px}
  .source-actions button{font-size:10px;padding:7px 5px}
  #library-template-form{border-top:1px solid #344258;margin-top:8px;padding-top:7px}
  #library-template-form label,#external-csv-unit-label{font-size:11px;margin:6px 0}
  #library-template-form input,#external-csv-unit{padding:7px;font-size:12px}
  #library-template-form button,#external-csv-import,#external-csv-sample{width:100%;margin-top:5px}
  #library-template-list{display:grid;gap:4px;margin-top:7px}
  .library-template-row{display:flex;align-items:center;gap:4px}
  .library-template-row button{font-size:10px;padding:6px}
  .library-template-row button:first-child{flex:1;min-width:0;text-align:left;overflow:hidden;text-overflow:ellipsis}
  .library-template-delete{flex:0 0 auto}
  #external-csv-file{padding:7px;font-size:11px}
  #external-source-reference{padding:7px;font-size:12px}
  #external-csv-status{white-space:pre-line;font-size:11px;line-height:1.45;margin:6px 0}
  #external-csv-preview{max-height:150px;overflow:auto}
  #external-csv-preview table{font-size:10px}
  #external-csv-preview th,#external-csv-preview td{padding:5px 3px}
  #external-source-links{display:grid;gap:4px;margin:7px 0}
  #external-source-links a{color:#8ed4c1;font-size:11px}
  #viyar-source-links{display:grid;gap:4px;margin:7px 0}
  #viyar-source-links a{color:#8ed4c1;font-size:11px}
  #viyar-export-panel button{width:100%;margin-top:5px}
  #viyar-export-group{padding:7px;font-size:12px}
  #assembly-actions{display:grid;grid-template-columns:1fr 1fr;gap:6px}
  #assembly-actions button,#assembly-tree button{font-size:11px;padding:7px}
  #project-self-check-report{max-height:240px;overflow:auto;white-space:pre-wrap;font-size:11px;line-height:1.45;margin:6px 0}
  #project-self-check-report:empty{display:none}
  #project-self-check-report.error{color:#ffb2a9}
  #project-self-check-report.valid{color:#8ce0bb}
  #assembly-connection-form{border-top:1px solid #344258;margin-top:8px;padding-top:8px}
  #assembly-connection-form button{width:100%;margin-top:7px}
  #assembly-connection-note{font-size:11px;color:#ffcf91;line-height:1.45}
  #assembly-hardware-form{border-top:1px solid #344258;margin-top:8px;padding-top:8px}
  #assembly-hardware-form button{width:100%;margin-top:7px}
  #resource-settings{border-top:1px solid #344258;margin-top:8px;padding-top:8px;font-size:11px}
  #resource-settings summary{cursor:pointer;color:#a8bed6;font-weight:600}
  #resource-settings textarea{display:block;width:100%;margin-top:6px;padding:7px;background:#0f1a2b;color:#f6f8ff;border:1px solid #40526c;border-radius:8px}
  #sketch-panel{border:1px solid #344a63;border-radius:8px;padding:8px;margin:10px 0;background:#132235}
  #sketch-panel h3{margin:2px 0 6px;font-size:13px}
  #sketch-panel .sketch-row{display:flex;flex-wrap:wrap;gap:5px;align-items:flex-end;margin:6px 0}
  #sketch-panel .sketch-row label{flex:1 1 70px;margin:0;font-size:11px}
  #sketch-panel button{width:auto!important;font-size:11px;padding:6px 8px}
  #sketch-panel [aria-checked="true"]{background:#1d98c8;color:#071622}
  #material-catalog{overflow-x:auto}
  #material-add{display:flex;flex-wrap:wrap;align-items:flex-end;gap:6px;margin:8px 0;font-size:11px}
  #material-add strong,#material-add .note{flex-basis:100%}
  #material-add label{margin:0}
  #material-add button{width:auto!important}
  #material-catalog table{min-width:1000px}
  #resource-form button{width:100%;margin-top:6px}
  #supplier-profile,#estimate-panel{border:1px solid #344a63;border-radius:8px;padding:9px;margin:9px 0}
  #supplier-profile h3,#estimate-panel h3{margin:3px 0 7px;font-size:12px}
  #supplier-profile p,#estimate-panel p{font-size:11px;line-height:1.45}
  #supplier-profile .unverified{color:#ffcf91}
  #estimate-panel button{width:100%;margin-top:6px}
  #estimate-history{display:grid;gap:6px;margin-top:8px}
  .estimate-row{border:1px solid #344258;border-radius:6px;padding:7px;font-size:10px}
  .estimate-row strong{display:block;color:#dce7ea}
  .estimate-row button{width:auto!important}
  .estimate-row label{display:inline-flex;align-items:center;gap:4px;margin:4px 8px 0 0}
  #estimate-archive{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:8px;font-size:11px}
  #estimate-archive button{width:auto!important}
  #estimate-archive label{display:inline-flex;align-items:center;gap:4px;margin:0}
  #collision-settings{border:1px solid #344a63;border-radius:10px;background:#111c2c;padding:12px;margin:12px 0}
  #collision-settings summary{cursor:pointer;color:#a8bed6;font-weight:600}
  #collision-settings label{font-size:11px;margin:7px 0}
  #collision-settings input,#collision-settings select{padding:7px;font-size:12px}
  #collision-settings .collision-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 8px}
  #collision-settings button{width:100%;margin-top:6px}
  #environment-zone-list{display:grid;gap:5px;margin:8px 0}
  .environment-zone-row{display:flex;align-items:center;gap:5px;padding:6px;border:1px solid #344258;border-radius:6px;font-size:10px}
  .environment-zone-row span{flex:1;min-width:0;overflow-wrap:anywhere}
  .environment-zone-row button{width:auto;margin:0;padding:5px 7px}
  #collision-report{max-height:240px;overflow:auto;white-space:pre-wrap;font-size:11px;line-height:1.45}
  #collision-report.error{color:#ffb2a9}
  #collision-report.valid{color:#8ce0bb}
  #assembly-plan{border:1px solid #344a63;border-radius:10px;background:#111c2c;padding:12px;margin:12px 0}
  #assembly-plan summary{cursor:pointer;color:#a8bed6;font-weight:600}
  #assembly-plan label{font-size:11px;margin:7px 0}
  #assembly-plan input,#assembly-plan select{padding:7px;font-size:12px}
  #assembly-plan .plan-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 8px}
  #assembly-plan button{width:100%;margin-top:6px}
  #assembly-plan-dependencies{min-height:70px}
  #assembly-plan-graph{display:block;width:auto;max-width:none;max-height:420px;overflow:auto;background:#0d1722;border-radius:7px;margin:8px 0}
  #assembly-plan-graph text{font-family:Inter,system-ui,Arial,sans-serif}
  #assembly-plan-report{max-height:220px;overflow:auto;white-space:pre-wrap;font-size:11px;line-height:1.45}
  #assembly-plan-report.error{color:#ffb2a9}
  #assembly-plan-report.valid{color:#8ce0bb}
  #assembly-change-options{display:grid;gap:7px;margin:9px 0}
  .construction-change{border:1px solid #536149;border-radius:7px;padding:8px;font-size:11px}
  .construction-change strong{display:block;color:#e3eecf;margin-bottom:4px}
  .construction-change p{margin:4px 0;line-height:1.45}
  .construction-change .change-impact{color:#c1d2d3}
  .construction-change button{width:auto;padding:6px 9px}
  #assembly-plan-operations{display:grid;gap:7px;margin:8px 0}
  .assembly-operation{border:1px solid #344258;border-radius:7px;padding:7px;font-size:10px}
  .assembly-operation strong{display:block;color:#dce7ea}
  .assembly-operation select{margin-top:5px;min-height:58px}
  .assembly-operation button{width:auto;padding:4px 7px;font-size:10px}
  #material-catalog{overflow:auto}
  #material-catalog table{font-size:10px}
  #material-catalog input,#material-catalog select{min-width:78px;padding:5px;font-size:10px}
  #price-lists{border-top:1px solid #344a63;margin-top:10px;padding-top:6px}
  #price-lists code{font-size:10px}
  #price-list-sources,#price-list-status{white-space:pre-line;font-size:11px}
  #price-list-results{max-height:340px;overflow:auto}
  #price-list-results table{font-size:10px;width:100%}
  #price-list-results td,#price-list-results th{padding:3px 4px;vertical-align:top;text-align:left}
  #price-list-results select,#price-list-results button{font-size:10px;padding:3px;width:auto;margin:1px 0}
  #resource-status{white-space:pre-line}
  #voice-input{border:1px solid #344a63;border-radius:10px;background:#111c2c;padding:12px;margin:12px 0}
  #voice-input label[hidden]{display:none}
  #voice-input textarea{display:block;width:100%;min-height:90px;margin-top:6px;padding:8px;background:#0f1a2b;color:#f6f8ff;border:1px solid #40526c;border-radius:8px}
  #voice-input .voice-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 8px}
  #voice-input .voice-grid input,#voice-input .voice-grid select{padding:7px;font-size:12px}
  #voice-input .voice-actions{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
  #voice-input .voice-actions button{width:auto;margin:0}
  #voice-input-questions{white-space:pre-line}
  #voice-input-questions.error{color:#ffcf91}
  #voice-input-provenance{white-space:pre-line}
  #voice-input-status{white-space:pre-line}
  #voice-input .voice-set-module{border:1px solid #344a63;border-radius:8px;padding:6px 8px;margin:8px 0}
  #voice-input .voice-set-module legend{font-size:12px;color:#9fc4e8;padding:0 4px}
  #voice-input .voice-set-module input[readonly]{opacity:.7}
  #voice-set-questions,#voice-set-assumptions,#voice-set-preview,#voice-set-provenance{white-space:pre-line}
  #voice-set-questions.error{color:#ffcf91}
  .voice-set-notes{white-space:pre-line;color:#ffcf91;font-size:11px;margin:4px 0}
  #assembly-tree{max-height:230px;overflow:auto;margin:9px 0}
  #furniture-set{border:1px solid #344258;border-radius:8px;padding:10px;margin:10px 0}
  #furniture-set h3{margin:0 0 6px}
  #furniture-set-list{max-height:150px;overflow:auto}
  .furniture-set-module{display:block;width:100%;text-align:left;margin:3px 0;font-size:11px}
  .furniture-set-module.selected{border-color:#48c8f2;background:#18405a}
  #furniture-set-controls{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin-top:8px}
  #furniture-set-controls button{font-size:11px;padding:6px}
  #furniture-set-spec{max-height:210px;overflow:auto;margin-top:8px;font-size:10px}
  #furniture-set-spec table{width:100%;border-collapse:collapse}
  #furniture-set-spec th,#furniture-set-spec td{padding:3px;border-bottom:1px solid #344258;text-align:left}
  #furniture-set-warnings{white-space:pre-line}
  .assembly-node{display:block;width:100%;text-align:left;margin:3px 0}
  .assembly-node.selected{border-color:#48c8f2;background:#18405a}
  .assembly-node.assembly-node-warning{color:#ffcf91;border-color:#a8742f}
  .assembly-child{margin-left:13px!important;width:calc(100% - 13px)!important;color:#bdcbe0}
  #assembly-editor{border-top:1px solid #344258;margin-top:10px;padding-top:8px}
  #assembly-editor label{font-size:11px;margin:7px 0}
  #assembly-editor input,#assembly-editor select{padding:7px;font-size:12px}
  #assembly-message{font-size:11px;line-height:1.45;margin:8px 0 2px;color:#a8bed6;white-space:pre-line}
  #assembly-message.error{color:#ffb2a9}
  #assembly-message.valid{color:#8ce0bb}
  #assembly-canvas{display:block;width:100%;height:100%;touch-action:none}
  @media(max-width:680px){#assembly-tree{max-height:180px}}
`;
document.head.append(styles);

const panel = document.createElement("section");
panel.id = "assembly-panel";
panel.innerHTML = `
  <h2>Проєкт і дерево деталей</h2>
  <div id="input-source-tabs" role="tablist" aria-label="Способи отримання елементів">
    <button type="button" id="source-tab-library" role="tab" aria-selected="true" aria-controls="source-panel-library">Моя бібліотека</button>
    <button type="button" id="source-tab-external" role="tab" aria-selected="false" aria-controls="source-panel-external">Зовнішнє введення</button>
  </div>
  <section class="input-source-panel" id="source-panel-library" role="tabpanel" aria-labelledby="source-tab-library">
    <h3>Параметричні модулі FURNIX</h3>
    <p class="note">Виберіть модуль і налаштуйте його параметри після додавання в проєкт.</p>
    <div class="source-actions">
      <button type="button" data-builtin-module="base">Нижній корпус</button>
      <button type="button" data-builtin-module="wall">Верхній корпус</button>
      <button type="button" data-builtin-module="tall">Пенал</button>
    </div>
    <details><summary>Шаблони Tech Library</summary><div id="tech-template-list"></div></details>
    <h3 style="margin-top:10px">Особиста бібліотека</h3>
    <div id="library-template-list" aria-live="polite"></div>
    <form id="library-template-form">
      <label>Зберегти вибраний корпус як шаблон
        <input name="name" type="text" maxlength="80" placeholder="Наприклад, тумба під мийку" required>
      </label>
      <button type="submit">Зберегти в мою бібліотеку</button>
    </form>
    <h3>Шаблони фурнітури</h3>
    <form id="hardware-template-form">
      <label>Назва шаблону<input name="name" type="text" maxlength="80" placeholder="Наприклад, Blum для накладного фасаду" required></label>
      <button type="button" id="hardware-template-save">Зберегти як шаблон</button>
    </form>
    <label>Шаблон<select id="hardware-template-select"></select></label>
    <button type="button" id="hardware-template-preview">Переглянути комплект</button>
    <button type="button" id="hardware-template-apply">Застосувати до фасаду</button>
    <p id="hardware-template-status" class="note" role="status"></p>
    <p id="library-status" class="note" role="status">Шаблони зберігаються локально в цьому браузері.</p>
  </section>
  <section class="input-source-panel" id="source-panel-external" role="tabpanel" aria-labelledby="source-tab-external" hidden>
    <h3>Отримати дані із зовнішнього джерела</h3>
    <p class="note">Відкрийте каталог, потім підготуйте таблицю параметрів корпуса в CSV. Імпорт створює параметричні вироби FURNIX за розмірами з таблиці; вихідна геометрія SketchUp напряму не завантажується.</p>
    <div id="external-source-links">
      <a href="https://3dwarehouse.sketchup.com/" target="_blank" rel="noopener noreferrer">SketchUp 3D Warehouse ↗</a>
      <a href="https://hettich.partcommunity.com/3d-cad-models/" target="_blank" rel="noopener noreferrer">Hettich CAD ↗</a>
      <a href="https://www.blum.com/eu/en/services/industrial-production/cad-cam-dataservice/" target="_blank" rel="noopener noreferrer">Blum CAD/CAM ↗</a>
    </div>
    <label id="external-csv-unit-label">Одиниці розмірів у файлі
      <select id="external-csv-unit">
        <option value="mm">Міліметри (мм)</option>
        <option value="cm">Сантиметри (см)</option>
        <option value="m">Метри (м)</option>
        <option value="in">Дюйми (in)</option>
      </select>
    </label>
    <label>Таблиця корпусів CSV
      <input id="external-csv-file" type="file" accept=".csv,text/csv">
    </label>
    <label>Джерело / посилання
      <input id="external-source-reference" type="text" maxlength="240" placeholder="Наприклад, SketchUp або URL моделі">
    </label>
    <p class="note">Обов’язкові стовпці: name, width, height, depth. Необов’язкові: thickness, shelves, divider, back, color, doors, drawers. Допускаються російські назви стовпців. Усі розміри переводяться в мм.</p>
    <button type="button" id="external-csv-sample">Скачати зразок CSV</button>
    <p id="external-csv-status" class="note" role="status" aria-live="polite">Імпортовані розміри стануть параметрами FURNIX; 3D-форму корпуса буде побудовано за правилами конструктора.</p>
    <div id="external-csv-preview"></div>
    <label><input id="external-source-rights" type="checkbox" style="display:inline;width:auto;margin-right:6px">Підтверджую право використовувати ці дані</label>
    <button type="button" id="external-csv-import" disabled>Додати корпуси в проєкт</button>
  </section>
  <section id="voice-input" aria-labelledby="voice-input-heading">
    <h3 id="voice-input-heading">Опис голосом</h3>
    <p class="note">MVP розпізнає лише явні слова й числа за локальними правилами, це не ШІ-розбір. Для справжнього семантичного розбору потрібна окрема ШІ-інтеграція; зараз її немає.</p>
    <p class="note">Розпізнавання мовлення надає браузер і, залежно від його реалізації, аудіо може оброблятися службою браузера. Дозвіл нижче потрібно ввімкнути перед записом. FURNIX не надсилає текст опису в зовнішні ШІ-сервіси.</p>
    <label><input id="voice-speech-consent" type="checkbox" style="display:inline;width:auto;margin-right:6px">Дозволяю браузеру розпізнавати мовлення; розумію, що аудіо може оброблятися його службою</label>
    <div class="voice-actions">
      <button type="button" id="voice-record">Почати запис</button>
      <button type="button" id="voice-stop" disabled>Зупинити</button>
      <button type="button" id="voice-clear">Очистити</button>
    </div>
    <p id="voice-input-status" class="note" role="status" aria-live="polite"></p>
    <label for="voice-transcript">Розпізнаний текст або ручне введення</label>
    <p class="note">Якщо розпізнавання браузера не повертає текст, можна продиктувати засобами Windows: клацніть у полі нижче та натисніть Win+H, потім «Розібрати текст». Опис поки розбирається лише російською мовою.</p>
    <textarea id="voice-transcript" maxlength="2000" placeholder="Наприклад (російською): Создай кухонный нижний шкаф шириной 800, высотой 720 и глубиной 560 мм. ЛДСП 18 мм, две двери и одна полка."></textarea>
    <div class="voice-actions">
      <button type="button" id="voice-parse">Розібрати текст</button>
      <button type="button" id="voice-parse-set">Розібрати як комплект</button>
    </div>
    <div id="voice-draft-fields" hidden>
      <p class="note">Перевірте й заповніть параметри. Нерозпізнані поля — це не значення за замовчуванням.</p>
      <div class="voice-grid">
        <label>Тип виробу
          <select id="voice-product-type">
            <option value="">Не вказано</option>
            <option value="lower-cabinet">Нижній кухонний корпус</option>
            <option value="upper-cabinet">Верхній кухонний корпус</option>
            <option value="tall-cabinet">Пенал / високий корпус</option>
            <option value="cabinet">Інший корпусний виріб</option>
          </select>
        </label>
        <label>Назва виробу
          <input id="voice-name" maxlength="80">
        </label>
        <label>Ширина, мм
          <input id="voice-width" type="number" min="300" max="3000" step="any">
        </label>
        <label>Висота, мм
          <input id="voice-height" type="number" min="300" max="3000" step="any">
        </label>
        <label>Глибина, мм
          <input id="voice-depth" type="number" min="200" max="1200" step="any">
        </label>
        <label>Товщина плити, мм
          <input id="voice-thickness" type="number" min="10" max="40" step="any">
        </label>
        <label>Матеріал корпуса
          <select id="voice-material">
            <option value="">Не вказано</option>
            <option value="ldsp">ЛДСП</option>
            <option value="unsupported">Інший / не підтримується моделлю корпуса</option>
          </select>
        </label>
        <label>Декор / колір
          <select id="voice-color">
            <option value="">Не вказано</option>
            <option value="oak">Дуб натуральний</option>
            <option value="white">Білий</option>
            <option value="graphite">Графіт</option>
          </select>
        </label>
        <label>Полиці, шт.
          <input id="voice-shelves" type="number" min="0" max="12" step="1">
        </label>
        <label>Двері, шт.
          <input id="voice-doors" type="number" min="0" max="2" step="1">
        </label>
        <label>Шухляди, шт.
          <input id="voice-drawers" type="number" min="0" max="4" step="1">
        </label>
        <label>Вертикальна перегородка
          <select id="voice-divider">
            <option value="">Не вказано</option>
            <option value="yes">Так</option>
            <option value="no">Ні</option>
          </select>
        </label>
        <label>Задня стінка
          <select id="voice-back">
            <option value="">Не вказано</option>
            <option value="yes">Так</option>
            <option value="no">Ні</option>
          </select>
        </label>
        <label style="grid-column:1/-1">Названа фурнітура (не буде створена автоматично)
          <input id="voice-hardware" maxlength="300">
        </label>
      </div>
      <p id="voice-input-questions" class="error" role="status" aria-live="polite"></p>
      <label id="voice-units-confirm-label" hidden><input id="voice-units-confirm" type="checkbox" style="display:inline;width:auto;margin-right:6px">Перевірено: значення в розмірних полях указані в міліметрах</label>
      <label id="voice-hardware-confirm-label" hidden><input id="voice-hardware-confirm" type="checkbox" style="display:inline;width:auto;margin-right:6px">Підтверджую: названа фурнітура залишиться приміткою й не потрапить у модель</label>
      <div class="voice-actions">
        <button type="button" id="voice-confirm" class="primary" disabled>Підтвердити та створити виріб</button>
      </div>
      <p id="voice-input-provenance" class="note" aria-live="polite"></p>
    </div>
    <div id="voice-set-draft" hidden>
      <p class="note">Чернетка комплекту: розбір за локальними правилами без ШІ. Кожен модуль стане окремим корпусом. Порожні поля не розпізнані — це не значення за замовчуванням. Перевірки розміщення попередні й не підтверджують готовність до виробництва.</p>
      <div class="voice-grid">
        <label>Порядок розміщення
          <select id="voice-set-direction">
            <option value="">Не вказано</option>
            <option value="left-to-right">Зліва направо</option>
            <option value="right-to-left">Справа наліво</option>
          </select>
        </label>
        <label>Розміщення
          <select id="voice-set-placement">
            <option value="row">В ряд по порядку (чернетка)</option>
            <option value="manual">Вручну: X/Z кожного модуля</option>
          </select>
        </label>
      </div>
      <fieldset class="voice-set-module" id="voice-set-common">
        <legend>Спільні значення (заповнюють лише порожні поля модулів)</legend>
        <div class="voice-grid" id="voice-set-common-fields"></div>
        <div class="voice-actions"><button type="button" id="voice-set-fill">Заповнити порожні поля модулів</button></div>
      </fieldset>
      <div id="voice-set-modules"></div>
      <div class="voice-actions"><button type="button" id="voice-set-add-module">+ Порожній модуль</button></div>
      <p id="voice-set-assumptions" class="note"></p>
      <p id="voice-set-preview" class="note" aria-live="polite"></p>
      <p id="voice-set-questions" class="error" role="status" aria-live="polite"></p>
      <label id="voice-set-units-confirm-label" hidden><input id="voice-set-units-confirm" type="checkbox" style="display:inline;width:auto;margin-right:6px">Перевірено: розміри модулів указані в міліметрах</label>
      <label id="voice-set-notes-confirm-label" hidden><input id="voice-set-notes-confirm" type="checkbox" style="display:inline;width:auto;margin-right:6px">Підтверджую: призначення модулів і названа фурнітура залишаться примітками й не потраплять у модель</label>
      <div class="voice-actions">
        <button type="button" id="voice-set-confirm" class="primary" disabled>Підтвердити та створити комплект</button>
      </div>
      <p id="voice-set-provenance" class="note" aria-live="polite"></p>
    </div>
  </section>
  <section class="input-source-panel" id="viyar-export-panel">
    <h3>Експорт деталей у ViyarPro</h3>
    <p class="note">Формується CSV за опублікованою схемою ВІЯР: довжина, ширина, кількість, верхня/нижня/ліва/права крайки, текстура, назва, кратність. До імпорту виберіть у ViyarPro той самий матеріал і товщину. Отвори та інші операції в цей CSV не входять. Орієнтацію крайок підтвердьте контрольним імпортом.</p>
    <label>Група матеріалу й товщини
      <select id="viyar-export-group"></select>
    </label>
    <button type="button" id="viyar-export-csv">Скачати CSV для ViyarPro</button>
    <p id="viyar-export-status" class="note" role="status" aria-live="polite"></p>
    <div id="viyar-source-links">
      <a href="https://www.viyar.pro/service/doc/?cid=dsp&s=details-import" target="_blank" rel="noopener noreferrer">Інструкція та порядок стовпців ↗</a>
      <a href="https://www.viyar.pro/service/doc/?cid=dsp&s=import-export" target="_blank" rel="noopener noreferrer">Імпорт/експорт, зокрема Bazis2Viyar ↗</a>
      <a href="https://www.viyar.pro/service/doc/?cid=dsp&s=cost" target="_blank" rel="noopener noreferrer">Попередній розрахунок вартості ↗</a>
      <a href="https://www.viyar.pro/service/doc/?cid=dsp&s=limitations" target="_blank" rel="noopener noreferrer">Виробничі обмеження ↗</a>
    </div>
  </section>
  <div id="assembly-actions">
    <button type="button" id="assembly-add">+ Виріб</button>
    <button type="button" id="assembly-add-panel">+ Деталь</button>
    <button type="button" id="assembly-duplicate">Копіювати</button>
    <button type="button" id="assembly-delete">Видалити</button>
    <button type="button" id="assembly-add-joint">+ Конфірмат</button>
    <button type="button" id="assembly-add-hardware">+ Кріплення</button>
    <button type="button" id="assembly-spec-csv">Специфікація CSV</button>
    <button type="button" id="assembly-parts-svg">Креслення деталей SVG</button>
    <button type="button" id="assembly-assembly-svg">Схема складання SVG</button>
    <button type="button" id="assembly-dxf">Контури деталей DXF</button>
    <button type="button" id="project-self-check">Перевірити проєкт</button>
  </div>
  <div id="project-self-check-report" class="note" role="status" aria-live="polite"></div>
  <details id="resource-settings">
    <summary>Розкрій, матеріали та версії проєкту</summary>
    <form id="resource-form">
      <label>Припуск по периметру листа, мм<input name="trim" type="number" min="0" max="100" step="1"></label>
      <label>Мінімальний придатний залишок (по кожній стороні), мм<input name="minRemnant" type="number" min="0" max="3000" step="1"></label>
      <label>Максимальна довжина верстата, мм (0 — не задана)<input name="machineLength" type="number" min="0" max="10000" step="1"></label>
      <label>Максимальна ширина верстата, мм (0 — не задана)<input name="machineWidth" type="number" min="0" max="10000" step="1"></label>
      <label>Придатні залишки: код матеріалу, товщина, ширина, довжина (мм; по одному в рядку)
        <textarea name="remnants" rows="3" placeholder="oak,18,800,1200"></textarea>
      </label>
      <div id="material-catalog"></div>
      <section id="price-lists">
        <h3>Прайс-листи постачальників</h3>
        <p class="note">Прайси переводяться з xlsx командою <code>python tools/import_prices.py «папка з прайсами»</code> і зберігаються в папці <code>prices/</code> проєкту. Ціни вказані на дату файлу й отримують статус «потребує перевірки»: FURNIX не звіряє їх із постачальником. Плиту з прайса можна призначити матеріалу каталогу; крайка, фурнітура та інші позиції поки доступні лише для пошуку й будуть використані в розрахунках крайки та кошторису.</p>
        <div id="price-list-sources" class="note"></div>
        <div class="price-list-controls">
          <label>Прайс-лист<select id="price-list-select"></select></label>
          <label>Пошук за артикулом, назвою або групою<input id="price-list-search" type="search" maxlength="120" placeholder="наприклад: ЛДСП 2800x2070x18 білий"></label>
        </div>
        <div id="price-list-results"></div>
        <p id="price-list-status" class="note" role="status" aria-live="polite"></p>
        <h3>Імпорт власного прайса</h3>
        <label>Файл CSV<input id="price-import-file" type="file" accept=".csv,text/csv"></label>
        <label>Постачальник<input id="price-import-supplier" type="text" maxlength="120" placeholder="Наприклад, Тестовий постачальник А"></label>
        <label>Валюта<input id="price-import-currency" type="text" maxlength="12" value="UAH"></label>
        <label>Дата прайса<input id="price-import-date" type="date"></label>
        <details>
          <summary>Сопоставлення колонок</summary>
          <label>Артикул<input id="price-import-article-column" type="text" placeholder="Автовизначення"></label>
          <label>Назва<input id="price-import-name-column" type="text" placeholder="Автовизначення"></label>
          <label>Ціна<input id="price-import-price-column" type="text" placeholder="Автовизначення"></label>
          <label>Одиниця<input id="price-import-unit-column" type="text" placeholder="Автовизначення"></label>
          <label>Категорія<input id="price-import-category-column" type="text" placeholder="Автовизначення"></label>
        </details>
        <button type="button" id="price-import-preview">Попередній перегляд імпорту</button>
        <button type="button" id="price-import-accept" disabled>Прийняти прайс</button>
        <div id="price-import-preview-result" aria-live="polite"></div>
        <p id="price-import-status" class="note" role="status"></p>
        <h3>Порівняння постачальників</h3>
        <div id="supplier-comparison"></div>
        <button type="button" id="compare-suppliers">Порівняти постачальників</button>
      </section>
      <label>Історія редакцій проєкту<select name="revision"></select></label>
      <button type="button" id="resource-save">Зберегти ресурси та налаштування</button>
      <button type="button" id="resource-restore">Відновити вибрану редакцію</button>
      <button type="button" id="resource-optimize">Розрахувати розкрій</button>
      <button type="button" id="resource-cut-csv">Експорт карти розкрою CSV</button>
      <section id="supplier-profile" aria-live="polite"></section>
      <section id="estimate-panel">
        <h3>Версії кошторису</h3>
        <p>Створюється знімок проєкту, зафіксованих цін і свіжого плану розкрою. Невідомі вартості та непідтверджені правила будуть явно позначені.</p>
        <button type="button" id="estimate-create" class="primary">Створити версію кошторису</button>
        <div id="estimate-status" class="note" role="status" aria-live="polite"></div>
        <div id="estimate-archive">
          <button type="button" id="estimate-select-all">Вибрати все</button>
          <button type="button" id="estimate-select-none">Зняти вибір</button>
          <button type="button" id="estimate-archive-selected">Архівувати вибрані</button>
          <label><input type="checkbox" id="estimate-archive-remove"> Видалити з проєкту після архівування</label>
        </div>
        <div id="estimate-history" aria-live="polite"></div>
      </section>
    </form>
    <p id="resource-status" class="note">Ціни та верстатні обмеження не задані до введення користувачем.</p>
    <div id="resource-cut" class="layout"></div>
  </details>
  <details id="collision-settings" open>
    <summary>Перевірка руху та сервісних зон</summary>
    <p class="note">Зони задаються в координатах складання, мм: X — ширина, Y — висота від підлоги, Z — глибина (передня сторона зазвичай +Z). Перевірка попередня.</p>
    <div class="collision-grid">
      <label>Кут відкривання фасаду, °<input data-collision-setting="doorOpenAngle" type="number" min="0" max="180" step="1"></label>
      <label>Петлі одностулкового фасаду
        <select data-collision-setting="singleDoorHinge"><option value="left">Зліва</option><option value="right">Справа</option></select>
      </label>
      <label>Висування шухляди, мм<input data-collision-setting="drawerExtension" type="number" min="0" max="2000" step="10"></label>
      <label>Кутовий крок фасаду, °<input data-collision-setting="angularStep" type="number" min="1" max="15" step="1"></label>
      <label>Лінійний крок шухляди, мм<input data-collision-setting="linearStep" type="number" min="5" max="100" step="5"></label>
      <label>Зазор виявлення зіткнення, мм<input data-collision-setting="clearance" type="number" min="0" max="100" step="1"></label>
      <label>Доступ інструмента до кріплення, глибина, мм<input data-collision-setting="toolAccessDepth" type="number" min="0" max="1000" step="5"></label>
      <label>Ширина зони доступу до кріплення, мм<input data-collision-setting="toolAccessWidth" type="number" min="0" max="500" step="5"></label>
    </div>
    <label><input data-collision-setting="showSweptEnvelope" type="checkbox" style="display:inline;width:auto;margin-right:6px">Показувати огинальні руху в 3D</label>
    <form id="environment-zone-form">
      <h3>Додати об’ємну зону</h3>
      <label>Назва<input name="name" maxlength="80" placeholder="Наприклад, духовка або труба" required></label>
      <div class="collision-grid">
        <label>Тип
          <select name="type">
            <option value="appliance">Техніка / перешкода</option>
            <option value="pipe">Труба / комунікація</option>
            <option value="ventilation">Вентиляційний зазор</option>
            <option value="service">Зона обслуговування</option>
          </select>
        </label>
        <label>Центр X, мм<input name="x" type="number" step="1" required></label>
        <label>Центр Y, мм<input name="y" type="number" step="1" required></label>
        <label>Центр Z, мм<input name="z" type="number" step="1" required></label>
        <label>Розмір X, мм<input name="width" type="number" min="1" step="1" required></label>
        <label>Розмір Y, мм<input name="height" type="number" min="1" step="1" required></label>
        <label>Розмір Z, мм<input name="depth" type="number" min="1" step="1" required></label>
      </div>
      <button type="submit">Додати зону</button>
    </form>
    <div id="environment-zone-list" aria-live="polite"></div>
    <button type="button" id="collision-check" class="primary">Перевірити складання</button>
    <div id="collision-report" class="note" role="status" aria-live="polite"></div>
  </details>
  <details id="assembly-plan" open>
    <summary>Граф складальних операцій</summary>
    <p class="note">Залежності задають порядок. Для кожної операції можна вибрати цільову деталь, напрямок підходу та габарити монтажної зони.</p>
    <button type="button" id="assembly-plan-generate">Створити чорновий граф для всіх виробів</button>
    <form id="assembly-operation-form">
      <h3>Додати операцію</h3>
      <label>Назва операції<input name="name" maxlength="100" placeholder="Наприклад, установити полицю" required></label>
      <div class="plan-grid">
        <label>Виріб<select name="productId" required></select></label>
        <label>Цільова деталь<select name="targetPartId" required></select></label>
        <label>Тип
          <select name="kind">
            <option value="install">Установлення деталі</option>
            <option value="fasten">Кріплення / монтаж</option>
            <option value="inspect">Контроль операції</option>
          </select>
        </label>
        <label>Напрямок підходу
          <select name="approach">
            <option value="front">Спереду (+Z)</option>
            <option value="back">Ззаду (-Z)</option>
            <option value="left">Зліва (-X)</option>
            <option value="right">Справа (+X)</option>
            <option value="top">Зверху (+Y)</option>
            <option value="bottom">Знизу (-Y)</option>
          </select>
        </label>
        <label>Хід / довжина доступу, мм<input name="travel" type="number" min="0" max="2000" value="150" step="5" required></label>
        <label>Ширина монтажної зони, мм<input name="accessWidth" type="number" min="1" max="1000" value="100" step="1" required></label>
        <label>Висота монтажної зони, мм<input name="accessHeight" type="number" min="1" max="1000" value="100" step="1" required></label>
      </div>
      <label>Попередні операції (Ctrl/⌘ для кількох)
        <select id="assembly-plan-dependencies" name="dependsOn" multiple></select>
      </label>
      <button type="submit">Додати в граф</button>
    </form>
    <div id="assembly-plan-operations"></div>
    <svg id="assembly-plan-graph" role="img" aria-label="Граф залежностей складальних операцій"></svg>
    <button type="button" id="assembly-plan-check" class="primary">Перевірити фізичний порядок</button>
    <div id="assembly-plan-report" class="note" role="status" aria-live="polite"></div>
    <div id="assembly-change-options" aria-live="polite"></div>
  </details>
  <div id="assembly-tree" role="tree" aria-label="Вироби та деталі проєкту"></div>
  <section id="furniture-set" aria-labelledby="furniture-set-heading">
    <h3 id="furniture-set-heading">Меблевий комплект</h3>
    <p class="note">Комплект складається з окремих параметричних корпусів. X/Z — положення центра корпуса, Y — зміщення основи від підлоги; розміри та координати вказані в мм. Вибирайте модулі тут або в дереві; імпорт CSV і бібліотека також додають їх у проєкт.</p>
    <div id="furniture-set-list" aria-label="Корпуси комплекту"></div>
    <div id="furniture-set-selected" class="note" aria-live="polite"></div>
    <div id="furniture-set-controls">
      <button type="button" data-set-move="left">← 100 мм</button>
      <button type="button" data-set-move="front">Вперед +Z</button>
      <button type="button" data-set-move="right">100 мм →</button>
      <button type="button" data-set-move="back">Назад −Z</button>
      <button type="button" data-set-floor>На підлогу (Y=0)</button>
      <button type="button" data-set-rotate>Поворот 90°</button>
      <button type="button" data-set-duplicate>Дублювати</button>
      <button type="button" data-set-delete>Видалити</button>
      <button type="button" data-set-spec-export>Експорт специфікації</button>
    </div>
    <div id="furniture-set-warnings" class="note" role="status" aria-live="polite"></div>
    <div id="furniture-set-spec"></div>
  </section>
  <div id="assembly-editor"></div>
  <p id="assembly-message" role="status">Перевірка геометрії проєкту</p>
`;
sidebar.prepend(panel);
document.querySelector("header span").textContent = "· прототип v0.3 · корпусні меблі";
document.querySelector("aside.right .notice").textContent =
  "FURNIX — прототип для проєктування корпусних меблів. Розкрій і виробнича обробка потребують перевірки.";

const windowStyle = document.createElement("style");
windowStyle.textContent = `
  body{min-height:max(100vh,500px);height:max(100vh,500px);display:grid;grid-template-rows:54px 36px 42px 36px minmax(300px,1fr) 32px;overflow:auto;background:#101820;color:#e8edf0}
  body>header{height:54px;padding:0 18px;background:#18242b;border-color:#35434a}
  body>header strong{color:#8ed4c1}
  #window-menu,#command-toolbar{display:flex;align-items:center;gap:5px;padding:0 12px;background:#202d33;border-bottom:1px solid #35434a;min-width:0}
  #window-menu{position:relative;z-index:10;overflow:visible}
  .window-menu{position:relative;height:100%;display:flex;align-items:center}
  .window-menu summary{list-style:none;cursor:pointer;padding:7px 10px;border-radius:4px;color:#d9e2e4;font-size:12px}
  .window-menu summary::-webkit-details-marker{display:none}
  .window-menu[open] summary,.window-menu summary:hover{background:#34464a;color:#fff}
  .menu-items{position:absolute;top:31px;left:0;z-index:20;min-width:205px;padding:5px;background:#202d33;border:1px solid #53646a;box-shadow:0 8px 20px #0008}
  .menu-items :is(button,a){display:block;width:100%;text-align:left;border:0;border-radius:3px;background:transparent;padding:8px 10px;font-size:12px;font-weight:500}
  .menu-items a{color:inherit;text-decoration:none}
  .menu-items :is(button,a):hover{background:#344b4c}
  .menu-items .btns button.primary{background:#1d98c8;color:#071622}
  .menu-items .btns button.primary:hover{background:#59c9ec}
  #command-toolbar{gap:7px;background:#18242b}
  #command-toolbar button{padding:7px 11px;border-radius:4px;font-size:12px}
  #command-toolbar .history-arrow{display:inline-grid;place-items:center;flex:none;width:1em;height:1em;padding:0;font-size:24px;line-height:1}
  #window-menu button[data-view][aria-pressed="true"]{background:#31524b;color:#fff}
  #xray-toolbar-group{position:relative;display:flex;align-items:center;gap:4px;flex:0 0 auto}#xray-toolbar-group>button{padding:7px 10px;border-radius:4px;font-size:12px}#xray-controls[hidden]{display:none!important}#xray-controls .xray-options label input{width:auto;margin:0}@media(max-width:620px){#xray-controls{grid-template-columns:1fr!important;gap:5px!important}#xray-controls .xray-options{grid-template-columns:repeat(2,max-content)!important;justify-content:start!important}}
  #app-tabs{position:relative;z-index:7;display:flex;align-items:stretch;gap:4px;padding:3px 12px;background:#1c292e;border-bottom:1px solid #35434a}
  .calculator-menu>summary,#countertop-toolbar{cursor:pointer;border:1px solid #40526c;border-radius:4px;padding:5px 12px;background:#1b3249;color:#eef;font-size:12px;font-weight:600;white-space:nowrap}
  .calculator-menu[open]>summary{background:#31524b;border-color:#79d3c0}
  .calculator-popup{position:absolute;top:100%;left:12px;width:min(760px,calc(100vw - 24px));max-height:calc(100dvh - 190px);overflow:auto;border:1px solid #53646a;border-radius:6px;background:#172126;box-shadow:0 8px 20px #0008}
  .aventos-planner{padding:10px}
  .aventos-planner .aventos-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:0 8px}
  .aventos-planner fieldset{margin:8px 0}
  .aventos-planner [hidden]{display:none}
  .aventos-elevation{position:relative;max-width:210px;border:1px solid #7691a8;background:#182329;margin:6px 0}
  .aventos-elevation>span{position:absolute;box-sizing:border-box;border:1px solid #79d3c0;background:#31524b}
  #shelf-page{box-sizing:border-box;width:min(520px,calc(100vw - 24px));padding:12px}
  #shelf-page .shelf-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 0;border-top:1px solid #35434a}
  #shelf-page .shelf-row>span{flex:1}
  #shelf-page .shelf-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:0 8px}
  #shelf-page [hidden]{display:none}
  #shelf-page details[data-shelf-supports]{margin:0 0 8px 8px}
  .lift-card{max-width:980px;margin:0 auto;border:1px solid #435950;border-radius:12px;background:#202c32;padding:24px;color:#e8edf0}
  .lift-card [hidden]{display:none!important}
  .hafele-candidate{border-top:1px solid #42534b;padding:8px 0}.hafele-candidate h3{color:#9ce2c4;margin:4px 0}.lift-card h2{color:#a8d7c8;margin:10px 0}
  .lift-card h1{margin:0 0 8px;color:#a8d7c8;font-size:24px}
  .lift-intro,.lift-card p{line-height:1.55;color:#c4d1ce}
  .lift-grid{display:grid;grid-template-columns:repeat(2,minmax(180px,1fr));gap:4px 16px;margin:22px 0}
  .lift-grid label{font-size:13px}
  .lift-result{min-height:70px;border:1px solid #465750;border-radius:8px;padding:14px;background:#182329}
  .lift-result.calculated{border-color:#568b72}.lift-result.invalid,.lift-result.no-match{border-color:#a87454;color:#ffcfad}
  .lift-result dl{display:grid;grid-template-columns:minmax(150px,230px) 1fr;gap:8px 16px;margin:0}
  .lift-result dt{color:#a9bbb5}.lift-result dd{margin:0;color:#eff5f2}.lift-result small{color:#b0c0ba;font-size:11px}
  .lift-result .lift-force{font-size:18px;font-weight:700;color:#9ce2c4}
  .lift-method{margin-top:18px;border-top:1px solid #435950;padding-top:14px}.lift-method summary{cursor:pointer;color:#a8d7c8;font-weight:600}
  .lift-table-wrap{overflow-x:auto;margin-top:12px}.lift-method table{min-width:540px}.lift-method td,.lift-method th{text-align:center;padding:8px}
  .lift-unverified{border-left:3px solid #c39155;padding-left:10px;color:#ffcfad!important}
  #document-title{margin-left:auto;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#c2d0d1;font-size:12px}
  main{display:grid;min-height:0;height:auto;grid-template-columns:250px minmax(300px,1fr) 330px;grid-template-rows:minmax(0,1fr);overflow:hidden}
  main>aside{min-width:0;min-height:0;padding:12px;background:#202c32;border-color:#35434a;overflow:auto}
  main>aside.right{border-left:1px solid #35434a}
  .stage{min-width:0;min-height:0;background:radial-gradient(circle at 50% 42%,#344b4c,#121b20 72%)}
  #viewport{inset:0}
  .resize-corner{position:absolute;z-index:2;transform:translate(-50%,-50%);width:12px;height:12px;padding:0;border:1px solid #e8fbff;border-radius:50%;background:#167f9d;cursor:nwse-resize;touch-action:none}
  .resize-corner:hover,.resize-corner:focus-visible{background:#e8fbff;outline:2px solid #167f9d;z-index:3}
  .resize-corner[hidden]{display:none}
  #corner-drag-controls{position:absolute;top:10px;left:10px;z-index:4;max-width:min(360px,calc(100% - 20px));padding:6px;background:#172126;border:1px solid #53646a;border-radius:6px}
  #corner-drag-controls[hidden]{display:none}
  #corner-drag-status,#sketch-drag-status{display:block;margin-top:4px;font-size:11px}
  #sketch-drag-controls{position:sticky;top:0;z-index:1;background:#202d33;padding:5px}
  #product-parameters{margin-left:auto}
  .window-menu.form-menu{position:static;flex:none}
  .form-menu>summary{white-space:nowrap;font-weight:600}
  .form-menu>.menu-items{top:100%;right:12px;left:auto;width:min(760px,calc(100vw - 24px));min-width:0;max-height:calc(100dvh - 106px);overflow:auto;padding:12px}
  #parameter-heading{display:flex;flex-wrap:wrap;align-items:flex-start;gap:0 16px}
  #parameter-heading label{width:min(100%,max(110px,10vw))}
  #parameter-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 12px;align-items:start}
  .form-menu label{margin:5px 0;font-size:11px}
  #parameter-heading input,#parameter-fields :is(input,select),.construction-options-grid :is(input,select){margin-top:4px;padding:7px;border-radius:4px;background:#121d21;border-color:#52605f}
  #parameter-fields :is(input,select),.construction-options-grid :is(input,select){width:50%}
  #parameter-fields>div>label :is(input,select){width:min(100%,max(64px,30%))}
  #hinge-mounting-label[hidden]{display:none}
  #construction-catalog-status{display:block;color:#a8c8bc}
  .construction-options-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px 12px}.form-menu .note{margin:5px 0}
  #hinge-section[hidden]{display:none}#hinge-section h3{margin:10px 0 4px}#hinge-section fieldset{margin:8px 0;padding:6px 10px;border:1px solid #46575d}
  #hinge-section :is(input,select){margin-left:6px;padding:5px;border-radius:4px;background:#121d21;border:1px solid #52605f;color:inherit;width:auto}
  .menu-items #hinge-section button,.menu-items #blum-installation-controls button{display:inline-block;width:auto;margin:3px 6px 3px 0;border:1px solid #52707a;background:#29404a}
  .menu-items #hinge-section button:disabled{opacity:.5}
  .hinge-position{display:flex;align-items:center;gap:8px}#hinge-status,#hinge-messages{margin:6px 0;padding-left:18px;font-size:11px}#hinge-messages,#hinge-result,#hinge-drilling-problems{color:#ffcf8f}
  #hinge-drilling-panel{position:fixed;top:206px;right:8px;bottom:40px;width:min(430px,calc(100vw - 16px));z-index:30;overflow:auto;padding:10px 12px;background:#1b272d;border:1px solid #53646a;box-shadow:0 8px 24px #000a;font-size:11px}
  #hinge-drilling-panel[hidden]{display:none}.hinge-drilling-head{display:flex;justify-content:space-between;align-items:center;gap:8px}
  #hinge-drilling-panel button[data-operation]{display:block;width:100%;text-align:left;margin:2px 0;padding:5px 7px;font-size:11px;background:#23343b;border:1px solid #46575d}
  #hinge-drilling-panel button[data-operation][aria-pressed="true"]{background:#7a2b1c;border-color:#ff7a5c}
  #hinge-operation-details{display:grid;grid-template-columns:max-content 1fr;gap:2px 8px;margin:6px 0;padding:8px;border:1px solid #ff7a5c}
  #hinge-operation-details dd{margin:0}
  #parameter-fields .btns{grid-column:1/-1;margin:7px 0 0}
  #countertop-panel textarea{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:8px;background:#121d21;color:inherit;border:1px solid #52605f;border-radius:4px;font:inherit}
  #countertop-plan{position:absolute;inset:0;z-index:3;display:grid;grid-template-rows:minmax(0,1fr) auto;background:#132033;padding:12px}
  .countertop-heading{display:flex;align-items:center;gap:8px}
  .countertop-heading button{flex:none;padding:0;width:32px;height:32px;font-size:20px;line-height:1}
  #countertop-orbit-surface{position:absolute;inset:0;z-index:3;touch-action:none}
  #countertop-plan[hidden],#countertop-orbit-surface[hidden]{display:none}
  #countertop-plan svg{width:100%;height:100%;touch-action:none}
  #countertop-plan [data-vertex]{fill:#ffd28b;cursor:grab}
  #countertop-plan [data-vertex].selected{fill:#fff;stroke:#84ded4;stroke-width:6}
  #countertop-panel [data-edge-segments]{display:grid;gap:4px;margin:6px 0}
  #countertop-panel [data-profile-preview] svg{width:100%;max-height:140px}
  #countertop-panel .countertop-close{display:flex;align-items:center;gap:7px}
  #countertop-panel .countertop-close input{width:auto;margin:0}
  #countertop-supports{max-height:160px;overflow:auto}
  #countertop-manual[hidden],#countertop-supports[hidden]{display:none}
  #countertop-panel p:empty{margin:0}
  #status-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;min-width:0;overflow:hidden;padding:0 12px;background:#172126;border-top:1px solid #35434a;font-size:11px}
  #status-bar #status-errors,#status-bar #status-geometry{min-width:0;overflow:hidden}
  #status-bar #errors,#status-bar #assembly-message{margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #status-bar #errors{color:#ffb2a9}
  #status-bar #assembly-message{flex:1;text-align:right}
  #status-bar #assembly-message{max-width:100%;min-width:0}
  #status-bar #assembly-message.error{color:#ffb2a9}
  #status-bar #assembly-message.valid{color:#8ce0bb}
  body.left-hidden main{grid-template-columns:minmax(300px,1fr) 330px}
  body.left-hidden main>.stage{grid-column:1}
  body.left-hidden main>.right{grid-column:2}
  body.right-hidden main{grid-template-columns:250px minmax(300px,1fr)}
  body.right-hidden main>.stage{grid-column:2}
  body.left-hidden.right-hidden main{grid-template-columns:minmax(0,1fr)}
  body.left-hidden.right-hidden main>.stage{grid-column:1}
  main>.is-hidden{display:none!important}
  @media(max-width:1080px){main{grid-template-columns:220px minmax(260px,1fr) 290px}}
  @media(max-width:820px){
    body{min-height:max(100vh,424px);height:max(100vh,424px);grid-template-rows:50px 36px 40px 36px minmax(230px,1fr) 32px}
    body>header{height:50px}
    #window-menu,#command-toolbar{padding-left:7px;padding-right:7px}
    #app-tabs{padding-left:7px}
    #window-menu{overflow-x:auto}
    .form-menu>.menu-items{position:fixed;top:86px;right:7px}
    #command-toolbar button{padding:6px 8px}
    #document-title{max-width:30%}
    main,body.left-hidden main,body.right-hidden main,body.left-hidden.right-hidden main{position:relative;height:100%;grid-template-columns:minmax(0,1fr)}
    main>aside,main>aside.right{display:none;position:absolute;z-index:5;top:0;bottom:0;width:min(88vw,320px);box-shadow:0 0 24px #0009}
    body.show-left main>.workspace-sidebar{display:block!important;left:0}
    body.show-right main>.right{display:block!important;right:0}
    main>.stage,body.left-hidden main>.stage,body.right-hidden main>.stage,body.left-hidden.right-hidden main>.stage{grid-column:1}
  }
  @media(max-width:520px){.construction-options-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#document-title{display:none}#command-toolbar button{font-size:11px}#status-bar{font-size:10px}.lift-card{padding:16px}.lift-grid{grid-template-columns:1fr}.lift-result dl{grid-template-columns:1fr;gap:3px}.lift-result dd{margin-bottom:8px}}
`;
windowStyle.textContent += `
  #workspace-navigation{grid-column:1/-1;grid-row:1;min-width:0;padding:7px 12px;background:#1c292e;border-bottom:1px solid #52605f;z-index:6}
  .workspace-section-tabs{display:flex;flex-wrap:wrap;gap:5px}
  #workspace-navigation button{font-size:12px;padding:7px 10px;border-radius:5px;white-space:normal}
  #workspace-navigation [aria-selected="true"]{background:#31524b;border-color:#79d3c0;color:#fff}
  .workspace-quick-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
  .workspace-quick-actions:empty{display:none}
  #window-menu #assembly-delete{color:#ffcec7}
  #design-panel{grid-template-rows:auto minmax(0,1fr)}
  #design-panel>aside,#design-panel>.stage{grid-row:2}
  .workspace-section[hidden],#assembly-panel[hidden]{display:none!important}
  .workspace-section>details{margin:0!important}
  #manufacturing-panel textarea{width:100%;padding:7px;background:#121d21;color:inherit;border:1px solid #52605f}
  #manufacturing-panel pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:300px;overflow:auto}
  #manufacturing-panel h4{margin:14px 0 6px;border-top:1px solid #35434a;padding-top:8px}#manufacturing-panel h5{margin:8px 0 4px}
  #manufacturing-panel label{display:block;margin:5px 0}#manufacturing-panel :is(select,input:not([type=checkbox]):not([type=file])){display:block;width:100%;padding:5px;border-radius:4px;background:#121d21;color:inherit;border:1px solid #52605f}
  #manufacturing-panel .manufacturing-product{display:grid;grid-template-columns:auto 1fr;gap:2px 6px;align-items:center}.manufacturing-product small{grid-column:2;color:#a8c8bc}
  #manufacturing-panel .manufacturing-confirm{display:flex;gap:6px;align-items:center}#manufacturing-panel input[type=checkbox]{width:auto;margin:0;flex:none}
  #manufacturing-panel fieldset{margin:8px 0;padding:6px 8px;border:1px solid #46575d}#manufacturing-panel ul{padding-left:18px}#manufacturing-panel li{margin:5px 0}
  #manufacturing-panel .manufacturing-not-transferred{font-size:11px}#manufacturing-panel .manufacturing-not-transferred li{margin:2px 0}
  .manufacturing-error strong{color:#ffb4a2}.manufacturing-warning strong{color:#ffcf8f}
  #manufacturing-preview table{width:100%;border-collapse:collapse;font-size:10px}#manufacturing-preview :is(td,th){border:1px solid #46575d;padding:3px;text-align:left;vertical-align:top;overflow-wrap:anywhere}
  #manufacturing-download-reason{display:block;color:#ffcf8f;font-size:11px}#manufacturing-panel button:disabled{opacity:.5}
  .workspace-section>.input-source-panel{margin:0}
  .workspace-sidebar{overflow-x:hidden}
  .workspace-sidebar.wizard-open>:not(#change-wizard){display:none!important}
  #change-wizard ul{padding-left:16px;margin:4px 0}
  #change-wizard fieldset{border:1px solid #344a63;border-radius:6px;margin:6px 0}
  #change-wizard fieldset input,#change-wizard fieldset label{display:inline-block;width:auto;margin:2px 4px 2px 0}
  #change-wizard fieldset label{display:block}
  .workspace-section #assembly-tree{max-height:none}
  .workspace-section #assembly-editor{border-top:0;margin-top:0;padding-top:0}
  @media(max-width:820px){#design-panel>aside{grid-row:2}#workspace-navigation{padding:5px 7px}#workspace-navigation button{padding:5px 7px;font-size:11px}}
`;
document.head.append(windowStyle);

const main = document.querySelector("main");
main.id = "design-panel";
main.setAttribute("role", "tabpanel");
sidebar.classList.add("workspace-sidebar");
const header = document.querySelector("body > header");
const menuBar = document.createElement("nav");
menuBar.id = "window-menu";
menuBar.setAttribute("aria-label", "Головне меню");
menuBar.innerHTML = `
  <details class="window-menu"><summary>Файл</summary><div class="menu-items">
    <button type="button" id="new-project">Новий проєкт</button>
    <button type="button" data-action="load">Відкрити проєкт JSON</button>
    <button type="button" data-action="save">Зберегти проєкт JSON</button>
    <button type="button" id="file-menu-export-v4" data-workspace-section="export-v4" aria-controls="workspace-section-export-v4">Вивантажити копію v4…</button>
    <button type="button" data-action="csv">Експорт деталей CSV</button>
    <button type="button" data-action="facade-svg">Експорт ескізу фасадів SVG</button>
  </div></details>
  <details class="window-menu"><summary>Редагування</summary><div class="menu-items" id="edit-menu-items">
    <button type="button" data-action="undo" title="Скасувати (Ctrl+Z)">Скасувати (Ctrl+Z)</button>
    <button type="button" data-action="redo" title="Повторити (Ctrl+Y)">Повторити (Ctrl+Y)</button>
  </div></details>
  <details class="window-menu"><summary id="view-menu-summary">Вигляд</summary><div class="menu-items">
    <button type="button" data-view="3d" aria-pressed="true">3D (перспектива)</button>
    <button type="button" data-view="front" aria-pressed="false">Спереду</button>
    <button type="button" data-view="top" aria-pressed="false">Зверху</button>
    <button type="button" data-view="left" aria-pressed="false">Зліва</button>
  </div></details>
  <details class="window-menu"><summary>Виріб</summary><div class="menu-items" id="product-menu-items">
    <button type="button" data-action="update">Оновити модель</button>
    <button type="button" id="countertop-menu" data-workspace-section="countertop" aria-controls="workspace-section-countertop">Контур стільниці</button>
    <button type="button" data-action="reset">Відновити типовий зразок</button>
  </div></details>
  <details class="window-menu"><summary>Інструменти</summary><div class="menu-items">
    <button type="button" data-panel="left">Показати або сховати дерево проєкту</button>
    <button type="button" data-panel="right">Показати або сховати специфікацію</button>
    <button type="button" data-panel="parameters">Відкрити налаштування фурнітури</button>
  </div></details>
  <details class="window-menu"><summary id="export-menu-summary">Експорт</summary><div class="menu-items">
    <button type="button" id="export-menu-viyar" data-workspace-section="export" aria-controls="workspace-section-export">ВІЯР</button>
    <button type="button" data-workspace-section="manufacturing" aria-controls="workspace-section-manufacturing">KRONAS</button>
    <button type="button" disabled title="Експорт МТ поки не підключений">МТ</button>
  </div></details>
  <details class="window-menu"><summary>Бібліотека</summary><div class="menu-items" id="library-menu-items">
    <button type="button" id="library-menu-templates" data-workspace-section="library" aria-controls="workspace-section-library">Моя бібліотека та шаблони</button>
    <button type="button" id="library-menu-voice" data-workspace-section="voice" aria-controls="workspace-section-voice">Голосове введення</button>
    <button type="button" id="library-menu-assembly" data-workspace-section="assembly" aria-controls="workspace-section-assembly">Порядок складання</button>
    <button type="button" id="library-menu-properties" data-workspace-section="properties" aria-controls="workspace-section-properties">Властивості та ескіз</button>
    <button type="button" id="library-menu-precision" data-workspace-section="precision" aria-controls="workspace-section-precision">Точність CAD · 3860</button>
    <button type="button" id="library-menu-universal" data-workspace-section="universal" aria-controls="workspace-section-universal">Універсальний JSON v1.0</button>
    <button type="button" id="library-menu-hardware-bom" data-workspace-section="hardware-bom" aria-controls="workspace-section-hardware-bom">Комплектація</button>
    <button type="button" id="library-menu-unified-bom" data-workspace-section="unified-bom" aria-controls="workspace-section-unified-bom">Єдина специфікація BOM</button>
  </div></details>
  <details class="window-menu"><summary>Вікно</summary><div class="menu-items">
    <button type="button" data-panel="left">Дерево проєкту</button>
    <button type="button" data-panel="right">Виробнича специфікація</button>
    <button type="button" data-panel="parameters">Панель фурнітури</button>
  </div></details>
  <details class="window-menu"><summary>Довідка</summary><div class="menu-items"><button type="button" data-info>FURNIX CAD/CAM · прототип редактора корпусних виробів</button></div></details>
  <details class="window-menu form-menu" id="product-parameters">
    <summary aria-controls="product-parameter-form">Параметри виробу ▾</summary>
    <div class="menu-items" id="product-parameter-form"><div id="parameter-heading"></div><div id="parameter-fields"></div></div>
  </details>
  <details class="window-menu form-menu" id="construction-menu">
    <summary aria-controls="construction-options">Фурнітура ▾</summary>
    <div class="menu-items" id="construction-options"></div>
  </details>
  <details class="window-menu form-menu" id="back-panel-menu">
    <summary aria-controls="back-panel-options">Задня стінка ▾</summary>
    <div class="menu-items" id="back-panel-options"></div>
  </details>
`;
header.insertAdjacentElement("afterend", menuBar);
byId("edit-menu-items").append(byId("assembly-duplicate"), byId("assembly-delete"));
byId("product-menu-items").prepend(byId("assembly-add"));

const toolbar = document.createElement("div");
toolbar.id = "command-toolbar";
toolbar.setAttribute("role", "toolbar");
toolbar.setAttribute("aria-label", "Основні команди");
toolbar.innerHTML = `
  <button type="button" data-action="load">Відкрити</button>
  <button type="button" data-action="save">Зберегти</button>
  <button type="button" id="undo" class="history-arrow" disabled aria-label="Скасувати" title="Скасувати (Ctrl+Z)">↶</button>
  <button type="button" id="redo" class="history-arrow" disabled aria-label="Повторити" title="Повторити (Ctrl+Y)">↷</button>
  <button type="button" data-action="update" class="primary">Оновити модель</button>
  <button type="button" data-action="csv">Деталі CSV</button>
  <span id="document-title"></span>
`;
menuBar.insertAdjacentElement("afterend", toolbar);
const xrayToolbarButton = document.createElement("button");
xrayToolbarButton.type = "button";
xrayToolbarButton.id = "xray-toolbar-toggle";
xrayToolbarButton.textContent = "X-Ray: вимк.";
xrayToolbarButton.setAttribute("aria-pressed", "false");
xrayToolbarButton.title = "Перемкнути X-Ray і відкрити налаштування прозорості";
xrayToolbarButton.setAttribute("aria-controls", "xray-controls");
xrayToolbarButton.setAttribute("aria-expanded", "false");
const xrayToolbarGroup = document.createElement("div");
xrayToolbarGroup.id = "xray-toolbar-group";
xrayToolbarGroup.append(xrayToolbarButton);
toolbar.append(xrayToolbarGroup);

const appTabs = document.createElement("nav");
appTabs.id = "app-tabs";
appTabs.setAttribute("aria-label", "Розділи FURNIX");
appTabs.innerHTML = `
  <details class="calculator-menu" name="furnix-calculators">
    <summary id="tab-lifts" aria-controls="lift-page">Фасади</summary>
    <section class="calculator-popup" id="lift-page" aria-labelledby="tab-lifts"></section>
  </details>
  <details class="calculator-menu" name="furnix-calculators">
    <summary id="tab-drawers" aria-controls="drawer-page">Шухляди</summary>
    <section class="calculator-popup" id="drawer-page" aria-labelledby="tab-drawers"></section>
  </details>
  <details class="calculator-menu" name="furnix-calculators">
    <summary id="tab-shelves" aria-controls="shelf-page">Полиці</summary>
    <section class="calculator-popup" id="shelf-page" aria-labelledby="tab-shelves"></section>
  </details>
  <button type="button" id="countertop-toolbar" data-workspace-section="countertop" aria-controls="workspace-section-countertop">Стільниця</button>
`;
toolbar.insertAdjacentElement("afterend", appTabs);
const techLibraryLink = document.createElement('a');
techLibraryLink.href = './tech.html';
techLibraryLink.target = '_blank';
techLibraryLink.rel = 'noopener';
techLibraryLink.textContent = 'Технічна бібліотека ↗';
byId("library-menu-items").append(techLibraryLink);
mountDrawerSystems(byId("drawer-page"), {
  getSelectedProduct: selectedProduct,
  applyDrawerSelection: (product, result) => applyStage7DrawerSelection(product, result),
  removeDrawerSelection: (product) => removeStage7DrawerSelection(product),
  invalidateDrawerSelection: (product) => removeStage7DrawerSelection(product),
});
const liftPage = byId("lift-page");
byId("shelf-page").parentElement.addEventListener("toggle", renderShelfPanel);
main.setAttribute("aria-label", "Проєктування");
const liftControls = mountLiftCalculator(liftPage, {
  getCalculations: () => projectResources.liftCalculations,
  getSpecificationItems: () => projectResources.liftSpecificationItems,
  saveCalculation: storeLiftCalculation,
  addCurrentToSpecification: (record) => addLiftSpecificationItem(record),
  addToSpecification: (id) => {
    const record = projectResources.liftCalculations.find((item) => item.id === id);
    if (record) addLiftSpecificationItem(record, record.id);
  },
  removeCalculation: removeLiftCalculation,
  removeSpecificationItem: removeLiftSpecificationItem,
  removeIncompatibleLift: (system) => removeIncompatibleLiftSelection(system),
});
mountAventosPlanner(liftPage);
function closeCalculatorPanels() {
  appTabs.querySelectorAll(".calculator-menu[open]").forEach(menu => { menu.open = false; });
}
document.addEventListener("pointerdown", event => {
  if (!appTabs.contains(event.target)) closeCalculatorPanels();
});
appTabs.addEventListener("keydown", event => {
  const menu = event.target.closest(".calculator-menu[open]");
  if (event.key !== "Escape" || !menu) return;
  event.preventDefault();
  menu.open = false;
  menu.querySelector("summary").focus();
});

sidebar.querySelector(":scope > h2").remove();
byId("parameter-heading").append(byId("name").closest("label"));
const parameterFields = byId("parameter-fields");
const parameterColumns = [
  ["height", "depth", "width"],
  ["shelves", "divider", "doors", "drawers"],
  ["thickness", "back", "color", "edgeThickness", "sheet", "kerf"],
];
for (const ids of parameterColumns) {
  const column = document.createElement("div");
  column.append(...ids.map(id => byId(id).closest("label")));
  parameterFields.append(column);
}
parameterFields.append(byId("update").closest(".btns"));
byId("back-panel-options").innerHTML = `
    <fieldset id="back-panel-fields" class="construction-options-grid">
      <label>Задня стінка<select id="back-enabled"><option value="yes">Є</option><option value="no">Без стінки</option></select></label>
      <label>Матеріал<select id="back-material"><option value="hdf">ХДФ</option><option value="cabinet">Матеріал корпуса</option></select></label>
      <label>Товщина, мм<input id="back-thickness" type="number" min="0.1" max="60" step="any" required></label>
      <label>Ширина, мм<input id="back-width" type="number" min="1" max="3000" step="any" placeholder="За шириною корпуса"></label>
      <label>Висота, мм<input id="back-height" type="number" min="1" max="3000" step="any" placeholder="За висотою корпуса"></label>
      <label>Зміщення назовні від задньої площини, мм<input id="back-offset" type="number" min="0" max="100" step="any" required></label>
      <label>Кріплення задньої стінки<select id="back-fixing"><option value="">Не задано</option><option value="groove">Паз</option><option value="screws">Саморізи</option><option value="staples">Скоби</option></select></label>
      <label>Крок кріплення, мм<input id="back-fixing-pitch" type="number" min="20" max="500" step="1" placeholder="не заданий"></label>
    </fieldset>
    <button class="primary" type="button" id="back-apply" aria-describedby="back-status">Застосувати задню стінку</button>
    <p class="note" id="back-status" role="status"></p>`;
byId("construction-options").innerHTML = `
    <p class="note">3D-попередній перегляд фурнітури. Звіряйте монтаж з інструкцією виробника.</p>
    <p class="note" id="hardware-preview-reference" hidden></p>
    <div class="construction-options-grid">
      <label>Вид фурнітури<select id="construction-hardware-kind">${Object.entries(hardwareKinds).map(([id, [label]]) => `<option value="${id}">${label}</option>`).join("")}</select></label>
      <label>Каталог<select id="construction-hardware-catalog">${Object.entries(hardwareCatalogSources).map(([id, {label}]) => `<option value="${id}">${label}</option>`).join("")}</select></label>
      <label>Виробник<select id="hinge-maker"><option value="">Усі виробники</option><option>Blum</option><option>Hettich</option><option>Häfele</option><option>GIFF</option><option>GTV</option><option>Інший</option></select></label>
      <label>Модель / артикул<select id="hinge-model"></select><span id="construction-catalog-status" role="status"></span></label>
      <label id="hinge-mounting-label">Тип накладання<select id="hinge-mounting"><option value="">Не заданий</option><option value="overlay">Накладна</option><option value="half-overlay">Напівнакладна</option><option value="inset">Вкладна</option></select></label>
      <label>Кількість<input id="hinge-quantity" type="number" min="0" max="100" step="1" placeholder="не задано"></label>
    </div>
    <div id="blum-installation-controls" hidden>
      <p class="note">Призначення за еталоном Blum установлює зазор між фасадом і передньою площиною корпуса 1,5 мм.</p>
      <button type="button" id="blum-installation-apply">Обидва фасади двостулкової шафи: по 3 петлі з планками 173H7100</button>
      <button type="button" id="blum-installation-clear">Зняти всі петлі корпуса</button>
      <fieldset id="blum-arm-covers" hidden>
        <legend>Заглушки на плече 70.1503.BP</legend>
        <label><input id="blum-arm-cover-left" type="checkbox">Лівий фасад</label>
        <label><input id="blum-arm-cover-right" type="checkbox">Правий фасад</label>
      </fieldset>
      <p class="note" id="blum-installation-status" role="status"></p>
    </div>`;
const constructionOptionsFields = ["hinge-maker", "hinge-model", "hinge-mounting", "hinge-quantity"];
const constructionCatalogs = new Map();
let constructionCatalogProduct;

function constructionHardwareChoice(options, kind) {
  return (kind === "hinges" ? options.hinges : options.hardware?.[kind]) || {};
}

function syncConstructionOptionsUi() {
  if (typeof refreshHingeUi === "function") refreshHingeUi();
  const p = selectedProduct();
  const options = p?.parameters?.constructionOptions || {};
  const back = options.backPanel || {};
  const kind = byId("construction-hardware-kind").value;
  const choice = constructionHardwareChoice(options, kind);
  const showInstallation = kind === "hinges" && (choice.article === blum110.article || choice.installation);
  byId("blum-installation-controls").hidden = !showInstallation;
  if (showInstallation) {
    const installation = getHingeInstallation(p);
    byId("blum-arm-covers").hidden = !installation.instances.length;
    for (const side of ["left", "right"]) {
      byId(`blum-arm-cover-${side}`).checked = installation.components.some(
        component => component.side === side && component.article === "70.1503.BP");
    }
    byId("blum-installation-clear").hidden = !choice.installation;
    const conflicts = installation.operations.filter(operation => operation.status === verification.CONFLICT).length;
    byId("blum-installation-status").textContent = installation.reason ||
      `Blum · ${installation.instances.length} комплектів · ${installation.operations.length} отворів${conflicts ? ` · ${conflicts} з конфліктом глибини` : ""}.`;
  }
  const catalogSelect = byId("construction-hardware-catalog");
  if (constructionCatalogProduct !== p?.id) {
    constructionCatalogProduct = p?.id;
    if (Object.hasOwn(hardwareCatalogSources, choice.supplier || "")) catalogSelect.value = choice.supplier;
  }
  const source = catalogSelect.value;
  const catalogue = constructionCatalogs.get(source);
  const reference = byId("hardware-preview-reference");
  reference.replaceChildren();
  reference.hidden = true;
  const detail = kind === "hinges" && choice.article === blum110.article
    ? { text: "Деталізований накладний варіант: петля 71B3550 і планка 173H7100. Геометрія уточнюється за накладанням фасаду. ", url: blum110.drawing }
    : kind === "lifts" && isFreeSpaceD(choice)
      ? { text: "Free Space D: 1 комплект на один фасад, лівий і правий механізми. ", url: freeSpaceD.drawing } : null;
  if (detail) {
    const link = document.createElement("a");
    link.href = detail.url;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Схема виробника ↗";
    reference.append(detail.text, link);
    reference.hidden = false;
  }
  byId("back-fixing").value = back.fixing || "";
  byId("back-fixing-pitch").value = back.pitch ?? "";
  byId("back-enabled").value = p?.parameters?.back ? "yes" : "no";
  byId("back-material").value = back.material === "cabinet" ? "cabinet" : "hdf";
  byId("back-thickness").value = back.thickness ?? 3;
  byId("back-width").value = back.width ?? "";
  byId("back-height").value = back.height ?? "";
  byId("back-offset").value = back.offset ?? 0;
  const backReason = p?.type !== "cabinet" ? "Виберіть корпус." :
    p.parameters.construction ? "Задня панель контрольного вузла задається в розділі «Точність CAD»." :
    p.parameters.constructionOptions?.wallShelf ? "Для настінної полиці задня стінка не передбачена." : "";
  byId("back-panel-fields").disabled = byId("back-apply").disabled = Boolean(backReason);
  byId("back-status").textContent = backReason;
  const maker = byId("hinge-maker");
  maker.disabled = source === "BLUM";
  maker.value = maker.disabled ? "Blum" :
    (!choice.supplier || choice.supplier === source) && [...maker.options].some(option => option.value === choice.manufacturer) ? choice.manufacturer : "";
  byId("hinge-mounting-label").hidden = kind !== "hinges";
  byId("hinge-mounting").value = choice.mounting || "";
  byId("hinge-quantity").value = choice.quantity ?? "";
  const items = hardwareCatalogItems(catalogue?.items || [], kind, maker.value);
  const saved = !choice.supplier || choice.supplier === source ? hardwareItemKey(choice) || choice.model || "" : "";
  const entries = items.map(item => [hardwareItemKey(item), `${hardwareItemKey(item)} — ${item.name}${item.configurationId ? " (конфігурація)" : ""}`]);
  if (saved && !entries.some(([article]) => article === saved)) entries.unshift([saved, `${saved} — збережено в проєкті`]);
  const select = byId("hinge-model");
  addSelectOptions(select, [["", source === "BLUM" ? "Виберіть модель або артикул" : "Виберіть артикул"], ...entries], saved);
  select.disabled = !entries.length;
  byId("construction-catalog-status").textContent = catalogue?.error || (!catalogue ? "Завантаження каталогу…" :
    [items.length ? `Позицій: ${items.length}` : "Для цього виду та виробника позиції відсутні.", hardwareCatalogSources[source]?.note].filter(Boolean).join(" "));
}
byId("construction-hardware-kind").addEventListener("change", syncConstructionOptionsUi);
byId("construction-hardware-catalog").addEventListener("change", syncConstructionOptionsUi);
const hingePanel = createHingePanel(document, {
  getSelected: selectedProduct,
  getSelectedPartId: () => selected.partId,
  getParts: getProductParts,
  getInstallation: (product) => getHingeInstallation(product),
  partsFor: (product) => (parameters) => generatedParts({ ...product, parameters }),
  getCenter: (product) => (panel) => partLocalBox(panel, product).center,
  partName: (product, partId) => partLabel(findPartById(getProductParts(product), partId)?.name || partId),
  apply: (product, hinges) => {
    const options = { ...product.parameters.constructionOptions, hinges };
    if (!hinges) delete options.hinges;
    applyPanelParameters(product, { ...product.parameters, constructionOptions: options });
  },
  selectDoor: (productId, doorId) => selectItem(productId, doorId),
  motionIssues: (product, door) => latestCollisionIssues
    .filter((issue) => !issue.startsWith("Інформація:") && issue.includes(`${product.name} · ${partLabel(door.name)}`)),
  showDrilling: () => {
    closeMenus();
    enableXray?.();
  },
  showOperation: (productId, op) => {
    focusedDrilling = { productId, partId: op.partId, id: op.id };
    selectItem(productId, op.partId);
  },
  focusedOperation: () => focusedDrilling && selected.productId === focusedDrilling.productId &&
    selected.partId === focusedDrilling.partId ? focusedDrilling.id : null,
  clearOperation: () => {
    focusedDrilling = null;
    renderModel();
  },
});
byId("construction-options").prepend(hingePanel.section);
const referenceCatalogPanel =
  mountReferenceCatalog(document, {
    getSelected: selectedProduct,
    getParts: getProductParts,
    partLabel,
    update: (product, referenceLinks) => applyPanelParameters(product, { ...product.parameters, referenceLinks }),
  });
byId("construction-options").prepend(referenceCatalogPanel);
const aventosHardwarePanel = mountAventosPlanner(byId("construction-options"));
document.body.append(hingePanel.drilling);
refreshHingeUi = () => {
  hingePanel.section.hidden = byId("construction-hardware-kind").value !== "hinges";
  aventosHardwarePanel.hidden = byId("construction-hardware-kind").value !== "lifts";
  hingePanel.refresh();
};
byId("blum-installation-apply").onclick = () => {
  const product = selectedProduct();
  if (product?.type !== "cabinet") return;
  try {
    const parameters = referenceHingeParameters(product);
    applyPanelParameters(product, parameters);
  } catch (error) {
    byId("blum-installation-status").textContent = error.message;
  }
};
byId("blum-installation-clear").onclick = () => {
  const product = selectedProduct();
  const options = product?.parameters.constructionOptions;
  if (!options?.hinges?.installation) return;
  const { hinges, ...rest } = options;
  applyPanelParameters(product, { ...product.parameters, constructionOptions: rest });
};
for (const side of ["left", "right"]) {
  const input = byId(`blum-arm-cover-${side}`);
  input.addEventListener("change", () => {
    const product = selectedProduct();
    if (product?.type !== "cabinet" || !getHingeInstallation(product).instances.length) return;
    const options = product.parameters.constructionOptions;
    const hinges = withHingeArmCover(options.hinges, side, input.checked);
    applyPanelParameters(product, { ...product.parameters, constructionOptions: { ...options, hinges } });
  });
}
byId("back-apply").onclick = () => {
  const p = selectedProduct();
  if (byId("back-apply").disabled || !p) return;
  const number = id => byId(id).value === "" ? null : byId(id).valueAsNumber;
  const invalid = [...byId("back-panel-fields").querySelectorAll("input")].find(input => !input.validity.valid);
  if (invalid) {
    invalid.reportValidity();
    return;
  }
  const backPanel = {material: byId("back-material").value, thickness: number("back-thickness"),
    width: number("back-width"), height: number("back-height"), offset: number("back-offset"),
    fixing: byId("back-fixing").value, pitch: number("back-fixing-pitch")};
  const back = byId("back-enabled").value === "yes";
  try {
    applyPanelParameters(p, {...p.parameters, back,
      constructionOptions: {...p.parameters.constructionOptions, backPanel}});
    byId("back-status").textContent = back ? "Задню стінку застосовано. Кріплення записано без автоматичної присадки." : "Задню стінку прибрано.";
  } catch (error) {
    byId("back-status").textContent = error.message;
  }
};
for (const id of constructionOptionsFields) byId(id).addEventListener("change", () => {
  const p = selectedProduct();
  if (!p || p.type !== "cabinet") return;
  const old = p.parameters.constructionOptions || {};
  const numberOrNull = value => value === "" ? null : Number(value);
  p.parameters.constructionOptions = { ...old };
  {
    const kind = byId("construction-hardware-kind").value;
    const previous = constructionHardwareChoice(old, kind);
    const manufacturer = byId("hinge-maker").value;
    const key = byId("hinge-model").value;
    const source = byId("construction-hardware-catalog").value;
    const item = hardwareCatalogItems(constructionCatalogs.get(source)?.items || [], kind, manufacturer).find(row => hardwareItemKey(row) === key);
    const choice = { ...previous, quantity: numberOrNull(byId("hinge-quantity").value) };
    if (id === "hinge-model" && (item || !key)) {
      choice.article = item?.article || "";
      choice.configurationId = item?.configurationId || "";
      choice.model = item?.name || "";
      choice.variant = item?.variant || "";
      choice.supplier = item ? source : "";
      choice.manufacturer = item?.manufacturer || manufacturer;
    }
    if (id === "hinge-maker") {
      choice.manufacturer = manufacturer;
      choice.supplier = source;
      if (!item) Object.assign(choice, { article: "", configurationId: "", model: "", variant: "" });
    }
    if (kind === "hinges") {
      choice.mounting = byId("hinge-mounting").value;
      p.parameters.constructionOptions.hinges = choice;
    } else {
      p.parameters.constructionOptions.hardware = { ...old.hardware, [kind]: choice };
    }
  }
  renderModel();
});
const statusBar = document.createElement("div");
statusBar.id = "status-bar";
statusBar.setAttribute("aria-label", "Рядок повідомлень");
statusBar.innerHTML = '<span>Стан моделі</span><div id="status-errors"></div><div id="status-geometry"></div>';
main.insertAdjacentElement("afterend", statusBar);
statusBar.querySelector("#status-errors").append(byId("errors"));
statusBar.querySelector("#status-geometry").append(byId("assembly-message"));
byId("errors").setAttribute("role", "status");

const documentTitle = byId("document-title");
const syncDocumentTitle = () => { documentTitle.textContent = byId("name").value.trim() || "Без назви"; };
byId("name").addEventListener("input", syncDocumentTitle);
syncDocumentTitle();

menuBar.addEventListener("click", (event) => {
  if (event.target.closest("#new-project")) {
    closeMenus();
    if (startNewProject()) {
      setMenuOpen(byId("product-parameters"), true);
      byId("name").focus();
    }
    return;
  }
  const action = event.target.closest("[data-action]");
  const panelTarget = event.target.closest("[data-panel]");
  if (action) byId(action.dataset.action)?.click();
  if (panelTarget) {
    const target = panelTarget.dataset.panel;
    if (target === "parameters") {
      const menu = byId("construction-menu");
      setMenuOpen(menu, true);
      menuSummary(menu).focus();
      return;
    }
    else {
      const panelElement = target === "left" ? sidebar : document.querySelector("main > aside.right");
      const hiddenClass = target === "left" ? "left-hidden" : "right-hidden";
      const showClass = target === "left" ? "show-left" : "show-right";
      panelElement.classList.toggle("is-hidden");
      document.body.classList.toggle(hiddenClass, panelElement.classList.contains("is-hidden"));
      document.body.classList.toggle(showClass, !panelElement.classList.contains("is-hidden"));
      if (compactPanels && !panelElement.classList.contains("is-hidden")) {
        const otherPanel = target === "left" ? rightSidebar : sidebar;
        const otherHiddenClass = target === "left" ? "right-hidden" : "left-hidden";
        const otherShowClass = target === "left" ? "show-right" : "show-left";
        otherPanel.classList.add("is-hidden");
        document.body.classList.add(otherHiddenClass);
        document.body.classList.remove(otherShowClass);
      }
    }
  }
  // Keep the installation form open so its outcome stays visible.
  if (event.target.closest(".menu-items :is(button,a)") && !event.target.closest("#blum-installation-controls, #hinge-section")) closeMenus();
});

// Menus are <details>, which the browser opens independently of each other. The bar takes over:
// a summary click is handled here, so at most one menu per level is open and aria-expanded stays in sync.
// Nested <details> inside .menu-items work the same way and close together with their parent.
function menuSummary(menu) {
  return menu.querySelector(":scope > summary");
}
function menuSiblings(menu) {
  return [...menu.parentElement.children].filter((item) => item !== menu && item.matches("details.window-menu"));
}
function setMenuOpen(menu, open) {
  if (open) menuSiblings(menu).forEach((sibling) => setMenuOpen(sibling, false));
  menu.open = open;
  menuSummary(menu)?.setAttribute("aria-expanded", String(open));
  if (!open) menu.querySelectorAll("details.window-menu[open]").forEach((nested) => setMenuOpen(nested, false));
}
function closeMenus() {
  menuBar.querySelectorAll("details.window-menu").forEach((menu) => {
    if (menu.open || menuSummary(menu)?.getAttribute("aria-expanded") === "true") setMenuOpen(menu, false);
  });
}
function topMenus() {
  return [...menuBar.querySelectorAll(":scope > details.window-menu")];
}
for (const menu of menuBar.querySelectorAll("details.window-menu")) {
  const summary = menuSummary(menu);
  if (!menu.classList.contains("form-menu")) summary.setAttribute("aria-haspopup", "menu");
  summary.setAttribute("aria-expanded", "false");
  summary.addEventListener("click", (event) => {
    event.preventDefault();
    setMenuOpen(menu, !menu.open);
  });
  // Moving the pointer along the bar switches menus only while one of them is already open.
  summary.addEventListener("pointerenter", () => {
    if (!menu.open && menuSiblings(menu).some((sibling) => sibling.open)) setMenuOpen(menu, true);
  });
}
document.addEventListener("pointerdown", (event) => {
  if (!menuBar.contains(event.target)) closeMenus();
});
menuBar.addEventListener("keydown", (event) => {
  const menus = topMenus();
  const current = event.target.closest("details.window-menu");
  if (event.key === "Escape") {
    const open = menus.find((menu) => menu.open);
    if (!open) return;
    event.preventDefault();
    closeMenus();
    menuSummary(open).focus();
    return;
  }
  if (!current || !menus.includes(current)) return;
  const items = [...current.querySelectorAll(":scope > .menu-items :is(button:not(:disabled),a[href])")];
  const onSummary = event.target === menuSummary(current);
  if ((event.key === "ArrowRight" || event.key === "ArrowLeft") && onSummary) {
    event.preventDefault();
    const next = menus[(menus.indexOf(current) + (event.key === "ArrowRight" ? 1 : menus.length - 1)) % menus.length];
    if (current.open) setMenuOpen(next, true);
    menuSummary(next).focus();
  } else if (event.key === "ArrowDown" && onSummary) {
    event.preventDefault();
    setMenuOpen(current, true);
    const firstField = current.classList.contains("form-menu") ? current.querySelector(":is(input,select):not(:disabled)") : null;
    (firstField || items[0])?.focus();
  } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && items.includes(event.target)) {
    event.preventDefault();
    const index = items.indexOf(event.target);
    items[(index + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length].focus();
  }
});
toolbar.addEventListener("click", (event) => {
  const action = event.target.closest("[data-action]");
  if (action) byId(action.dataset.action)?.click();
});
const rightSidebar = document.querySelector("main > aside.right");
let compactPanels;
function syncPanelBreakpoint() {
  const nextCompact = window.innerWidth <= 820;
  if (compactPanels === nextCompact) return;
  compactPanels = nextCompact;
  sidebar.classList.toggle("is-hidden", nextCompact);
  rightSidebar.classList.toggle("is-hidden", nextCompact);
  document.body.classList.toggle("left-hidden", nextCompact);
  document.body.classList.toggle("right-hidden", nextCompact);
  document.body.classList.remove("show-left", "show-right");
}
window.addEventListener("resize", syncPanelBreakpoint);
syncPanelBreakpoint();

// Each tool occupies its own panel; the horizontal navigation remains visible above 3D.
const projectFiles = document.createElement("section");
projectFiles.hidden = true;
projectFiles.append(...[...sidebar.children].filter((node) => node !== panel));
document.body.append(projectFiles);
const universalExportPanel = createUniversalExportPanel(document, () => ({
  id: projectResources.id,
  materials: projectResources.materials,
  edgeThickness: Number(byId("edgeThickness").value),
  products: products.filter(product => product.type === "cabinet").map(product => ({
    id: product.id, name: product.name,
    parts: getProductParts(product).map(part => ({...part, materialCode: projectMaterialCode(product, part)})),
  })),
  hardware: [
    ...products.flatMap(product => (product.hardwareComponents || []).map(item => ({
      name: `${product.name} / ${item.model || item.type}`, article: item.article,
      measure: item.unit, count: item.quantity,
    }))),
    ...(projectResources.liftSpecificationItems || []).map(item => ({
      name: `${item.systemName} / ${item.modelName}`, article: item.article,
      measure: item.unit, count: item.quantity,
    })),
  ],
}), downloadFile);
const manufacturingPanel = createManufacturingPanel(document, () => manufacturingSource(), downloadFile, parseCsvRows);
refreshManufacturingUi = () => manufacturingPanel.refreshIfShown();
const precisionPanel = createPrecisionPanel(document, {
  getSelected: selectedProduct,
  getParts: getProductParts,
  getMaterials: () => projectResources.materials,
  add: (parameters, materials) => {
    const added = addCabinets([parameters], {kind: "builtin-library", name: `${parameters.construction.id} · джерельний контрольний вузол`}, (draft) => {
      for (const material of materials) {
        if (!draft.resources.materials.some(item => item.code === material.code)) draft.resources.materials.push(material);
      }
    });
    if (added) renderResourceControls();
    return added?.[0] ?? null;
  },
  update: (product, parameters) => applyPanelParameters(product, parameters),
  download: downloadFile,
});
const hardwareBomPanel = createHardwareBomPanel(document, {
  getSelected: selectedProduct,
  getProducts: () => products,
  getHingeInstallation,
  getShelfInstallation,
  isPrecision: product => Boolean(product && profileOf(product)),
  exportPrecision: async product => {
    await precisionPanel.ensureSources();
    const source = precisionPanel.getMountingSource(product);
    if (source?.source?.assembly !== `${profileOf(product).module}.CB`) {
      throw new Error("Джерело комплектації контрольного вузла недоступне.");
    }
    const bom = buildPrecisionBom([product], getProductParts, projectResources.materials, source);
    downloadFile("furnix-hardware-bom-diagnostic.csv", csvText(precisionHardwareRows(bom, source.source)), "text/csv;charset=utf-8");
    byId("hardware-csv-status").textContent = "Діагностичний CSV вузла підготовлено · UNVERIFIED.";
    return true;
  },
  detailedCsv: bom => csvText([
    ["product_id", "node_id", "article", "manufacturer", "variant", "side", "quantity", "unit"],
    ...bom.installations.flatMap(({ productId, doorId, side, components }) => components.map(component =>
      [productId, component.partId || doorId || productId, component.article, component.manufacturer,
        component.variant, component.hand && component.hand !== "none" ? component.hand : side, component.quantity, component.unit])),
  ]),
  setExportState: (disabled, reason, caption) => {
    byId("hardware-csv").disabled = disabled;
    byId("hardware-csv").textContent = caption;
    byId("hardware-csv-status").textContent = reason;
  },
  getPartName: (productId, partId) => {
    const product = products.find(item => item.id === productId);
    return product && findPartById(getProductParts(product), partId)?.name;
  },
  showPart: (productId, partId) => {
    const product = products.find(item => item.id === productId);
    if (!product || !findPartById(getProductParts(product), partId)) return;
    selectItem(productId, partId);
    setView("3d", product);
  },
  update: (product, parameters) => applyPanelParameters(product, parameters),
  download: downloadFile,
  onError: message => { byId("errors").textContent = message; },
});
const interfaceBomPanel = createInterfaceBomPanel(document, {
  getProducts: () => products,
  getParts: getProductParts,
  getDrawerBom: () => projectHardwareBom(products),
  getResources: () => projectResources,
  getReferenceCards: referenceCatalogPanel.getCards,
  download: downloadFile,
});
const exportV4Panel = createExportV4Panel();
const countertopPanel = mountCountertopPanel(document, {
  get: () => projectResources.countertop,
  getCabinets: () => countertopCabinets(products),
  getMaterials: () => [
    ...projectResources.materials,
    ...[...referenceCatalogPanel.getCards().values()].filter(card => card.category === 'materials'),
  ],
  save: (part) => {
    if (!commitEdit((draft) => { draft.countertop = part; }, refuseByThrowing)) return;
    renderModel();
    frameAssembly();
  },
  showView: (view) => {
    countertopPanel.setView(view);
    updateCountertopPreview();
  },
  leave: () => {
    workspaceNavigation.select('project');
    byId('countertop-toolbar').focus();
  },
  previewChanged: updateCountertopPreview,
});
const workspaceNavigation = mountWorkspaceNavigation({
  document, main, sidebar,
  sections: [
    { id: "project", label: "Вироби та деталі", nodes: [byId("assembly-tree"), byId("assembly-actions"), byId("project-self-check-report")] },
    { id: "external", label: "Імпорт CSV", nodes: [byId("source-panel-external")] },
    { id: "export-v4", labelledBy: "file-menu-export-v4", nodes: [exportV4Panel] },
    { id: "library", labelledBy: "library-menu-templates", nodes: [byId("source-panel-library")] },
    { id: "voice", labelledBy: "library-menu-voice", nodes: [byId("voice-input")] },
    { id: "set", label: "Меблевий комплект", nodes: [byId("furniture-set")] },
    { id: "properties", labelledBy: "library-menu-properties", nodes: [byId("assembly-editor")] },
    { id: "countertop", labelledBy: "countertop-menu", nodes: [countertopPanel.panel] },
    { id: "resources", label: "Матеріали та розкрій", nodes: [byId("resource-settings")] },
    { id: "collision", label: "Перевірка руху", nodes: [byId("collision-settings")] },
    { id: "assembly", labelledBy: "library-menu-assembly", nodes: [byId("assembly-plan")] },
    { id: "export", labelledBy: "export-menu-viyar", nodes: [byId("viyar-export-panel")] },
    { id: "universal", labelledBy: "library-menu-universal", nodes: [universalExportPanel] },
    { id: "manufacturing", label: "Виробництво", nodes: [manufacturingPanel] },
    { id: "precision", labelledBy: "library-menu-precision", nodes: [precisionPanel] },
    { id: "hardware-bom", labelledBy: "library-menu-hardware-bom", nodes: [hardwareBomPanel] },
    { id: "unified-bom", labelledBy: "library-menu-unified-bom", nodes: [interfaceBomPanel] },
  ],
  onSelect: (id) => {
    if (id === "countertop") {
      countertopPanel.refresh();
      countertopPanel.setView('top');
    } else countertopPanel.setView(null);
    updateCountertopPreview();
    if (id === "universal") universalExportPanel.refreshUniversal();
    if (id === "export-v4") exportV4Panel.refreshExport();
    if (id === "manufacturing") manufacturingPanel.refreshManufacturing();
    if (id === "precision") precisionPanel.refreshPrecision();
    if (id === "hardware-bom") hardwareBomPanel.refreshHardware();
    if (id === "unified-bom") interfaceBomPanel.refreshInterfaceBom();
    sidebar.classList.remove("is-hidden");
    document.body.classList.remove("left-hidden");
    if (compactPanels) {
      document.body.classList.add("show-left", "right-hidden");
      document.body.classList.remove("show-right");
      rightSidebar.classList.add("is-hidden");
    }
  },
});
function selectWorkspaceSection(event) {
  const entry = event.target.closest("[data-workspace-section]");
  if (!entry) return;
  closeCalculatorPanels();
  workspaceNavigation.select(entry.dataset.workspaceSection);
  entry.closest(".window-menu")?.querySelector("summary")?.focus();
}
menuBar.addEventListener("click", selectWorkspaceSection);
appTabs.addEventListener("click", selectWorkspaceSection);
byId("source-panel-external").hidden = false;
for (const id of ["resource-settings", "collision-settings", "assembly-plan"]) byId(id).open = true;
panel.hidden = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#132033");
const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
camera.position.set(3.6, 2.9, 4.5);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.domElement.id = "assembly-canvas";
viewport.replaceChildren(renderer.domElement, countertopPanel.plan, countertopPanel.orbitSurface);
// Fixed views (front/top/left) use an orthographic camera; "3d" returns to the perspective one.
const orthoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 1000);
let activeCamera = camera;
let activeView = "3d";
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 2.1));
const light = new THREE.DirectionalLight(0xffffff, 2.4);
light.position.set(3, 5, 4);
scene.add(light);
const modelGroup = new THREE.Group();
scene.add(modelGroup);
const countertopScene = new THREE.Scene();
countertopScene.background = scene.background;
countertopScene.add(...scene.children.filter(object => object.isLight).map(lamp => lamp.clone()));
const countertopGroup = new THREE.Group();
countertopScene.add(countertopGroup);
const countertopCamera = new THREE.PerspectiveCamera(40, 1, 0.001, 100);
const countertopControls = new OrbitControls(countertopCamera, countertopPanel.orbitSurface);
countertopControls.enableDamping = true;
let countertopPreviewSignature;
xrayToolbarGroup.style.zIndex = "9";
const xrayControls = byId("xray-controls");
if (xrayControls) {
  xrayToolbarGroup.append(xrayControls);
  xrayControls.hidden = true;
  xrayControls.querySelector("legend")?.remove();
  xrayControls.querySelector("small")?.remove();
  Object.assign(xrayControls.style, {
    position: "absolute", zIndex: "30", top: "100%", right: "0",
    width: "min(270px, calc(100vw - 24px))", maxWidth: "270px", display: "grid",
    gridTemplateColumns: "1fr", alignItems: "center",
    gap: "6px", padding: "7px 8px", boxShadow: "0 8px 24px #0008",
  });
  const xrayOptions = xrayControls.querySelector(".xray-options");
  if (xrayOptions) Object.assign(xrayOptions.style, {
    display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    justifyContent: "start", gap: "5px 8px",
  });
  const opacityLabel = byId("xray-opacity")?.closest("label");
  if (opacityLabel) {
    opacityLabel.style.cssText = "display:grid;grid-template-columns:1fr auto;align-items:center;gap:2px 8px;margin:0;white-space:nowrap";
    byId("xray-opacity").style.cssText = "grid-column:1/-1;width:100%;margin:2px 0";
  }
  xrayOptions?.querySelectorAll("label").forEach(label => {
    label.style.cssText = "display:flex;align-items:center;gap:4px;margin:0;white-space:normal";
  });
  xrayOptions?.querySelectorAll('input[type="checkbox"]').forEach(input => {
    input.style.cssText = "width:auto;margin:0";
  });
  const setXrayPanelOpen = open => {
    xrayControls.hidden = !open;
    xrayToolbarButton.setAttribute("aria-expanded", String(open));
  };
  const syncXrayControls = (enabled = xrayState.enabled) => {
    xrayState = normalizeXrayState({
      enabled,
      opacity: byId("xray-opacity").value,
      ...Object.fromEntries([...xrayControls.querySelectorAll("[data-xray]")].map((input) => [input.dataset.xray, input.checked])),
    });
    byId("xray-opacity-value").textContent = xrayState.opacity + "%";
    xrayToolbarButton.setAttribute("aria-pressed", String(xrayState.enabled));
    xrayToolbarButton.textContent = xrayState.enabled ? "X-Ray: увімк." : "X-Ray: вимк.";
    if (typeof applyXrayState === "function" && typeof xrayState !== "undefined") applyXrayState(modelGroup, xrayState);
  };
  enableXray = () => {
    if (!xrayState.enabled) syncXrayControls(true);
  };
  xrayToolbarButton.addEventListener("click", () => {
    syncXrayControls(!xrayState.enabled);
    setXrayPanelOpen(true);
  });
  xrayToolbarGroup.addEventListener("pointerleave", event => {
    if (event.pointerType !== "touch") setXrayPanelOpen(false);
  });
  xrayToolbarGroup.addEventListener("focusout", event => {
    if (!xrayToolbarGroup.contains(event.relatedTarget)) setXrayPanelOpen(false);
  });
  xrayToolbarGroup.addEventListener("keydown", event => {
    if (event.key !== "Escape" || xrayControls.hidden) return;
    xrayToolbarButton.focus();
    setXrayPanelOpen(false);
  });
  document.addEventListener("pointerdown", event => {
    if (!xrayToolbarGroup.contains(event.target)) setXrayPanelOpen(false);
  });
  xrayControls.addEventListener("input", (event) => { if (event.target.id === "xray-opacity") syncXrayControls(); });
  xrayControls.addEventListener("change", (event) => {
    if (!event.target.matches("[data-xray]")) return;
    syncXrayControls();
  });
}
const grid = new THREE.GridHelper(12, 48, 0x50708c, 0x294057);
grid.position.y = -0.005;
scene.add(grid);

function readForm() {
  const number = (id) => Number(byId(id).value);
  return {
    name: byId("name").value.trim().slice(0, 80) || "Корпусний виріб",
    width: number("width"),
    height: number("height"),
    depth: number("depth"),
    thickness: number("thickness"),
    shelves: number("shelves"),
    dividerCount: Math.max(0, Math.min(8, Math.floor(number("divider")))),
    divider: number("divider") > 0,
    back: byId("back").value === "yes",
    color: byId("color").value,
    doors: number("doors"),
    drawers: number("drawers"),
    x: 0,
    z: 0,
  };
}

function validCabinet(p) {
  if (p.constructionOptions?.wallShelf) return validWallShelfParameters(p);
  const dividerCount = Number.isInteger(p.dividerCount) ? p.dividerCount : (p.divider === true || p.divider === "yes" ? 1 : 0);
  return (
    Number.isFinite(p.width) &&
    Number.isFinite(p.height) &&
    Number.isFinite(p.depth) &&
    p.width >= 300 &&
    p.width <= 3000 &&
    p.height >= 300 &&
    p.height <= 3000 &&
    p.depth >= 200 &&
    p.depth <= 1200 &&
    p.thickness >= 10 &&
    p.thickness <= 40 &&
    typeof p.color === "string" && materialCodePattern.test(p.color) &&
    p.width > 3 * p.thickness &&
    p.height > 3 * p.thickness &&
    dividerCount >= 0 && dividerCount <= 8 &&
    (p.width - 2 * p.thickness - dividerCount * p.thickness) / (dividerCount + 1) >= 100 &&
    Number.isInteger(p.shelves) &&
    p.shelves >= 0 &&
    p.shelves <= 12 &&
    Number.isInteger(p.drawers) &&
    p.drawers >= 0 &&
    p.drawers <= 4 &&
    [0, 1, 2].includes(p.doors) &&
    Number.isFinite(p.x) &&
    Number.isFinite(p.z) &&
    (p.layout === undefined || validLayout(p.layout)) &&
    (p.panelIdentity === undefined || validPanelIdentity(p.panelIdentity)) &&
    (p.construction === undefined || validPrecisionConstruction(p)) &&
    (p.hardwareSystem === undefined || validHardwareSelection(p.hardwareSystem)) &&
    (p.constructionOptions?.aventos === undefined || validAventosSetup(p.constructionOptions.aventos)) &&
    (p.hardwareRuleSet === undefined || validateHardwareRules(p.hardwareRuleSet).length === 0)
  );
}

function validCabinetPlacement(product) {
  const y = product.y ?? 0;
  const rotationY = product.rotationY ?? 0;
  return Number.isFinite(product.x) && Math.abs(product.x) <= 100000 &&
    Number.isFinite(product.z) && Math.abs(product.z) <= 100000 &&
    Number.isFinite(y) && Math.abs(y) <= 100000 &&
    [0, 90, 180, 270].includes(rotationY);
}

function cabinetFootprint(product) {
  const quarterTurn = product.rotationY === 90 || product.rotationY === 270;
  return {
    width: quarterTurn ? product.parameters.depth : product.parameters.width,
    depth: quarterTurn ? product.parameters.width : product.parameters.depth,
  };
}

function cabinetModulesOverlap(a, b) {
  const boxFor = (product) => ({
    center: [product.x, (product.y || 0) + product.parameters.height / 2, product.z],
    size: [product.parameters.width, product.parameters.height, product.parameters.depth],
    axes: cabinetWorldAxes(product),
  });
  return orientedBoxesIntersect(boxFor(a), boxFor(b), -2);
}

function boxBelowFloor(box) {
  return boundsOf(box)[1].min < -0.5;
}

function validVoiceParameterLedger(ledger) {
  if (ledger === undefined) return true;
  const allowedFields = [
    "type", "name", "width", "height", "depth", "thickness", "material", "color",
    "shelves", "doors", "drawers", "divider", "back", "hardware", "purpose", "order",
  ];
  return ledger &&
    typeof ledger === "object" &&
    !Array.isArray(ledger) &&
    Object.keys(ledger).length <= allowedFields.length &&
    Object.entries(ledger).every(([field, parameter]) =>
      allowedFields.includes(field) &&
      parameter &&
      typeof parameter === "object" &&
      (parameter.sourceValue === null || typeof parameter.sourceValue === "string" && parameter.sourceValue.length <= 500) &&
      (parameter.recognizedValue === null || typeof parameter.recognizedValue === "string" || Number.isFinite(parameter.recognizedValue)) &&
      (parameter.finalValue === null || typeof parameter.finalValue === "string" || Number.isFinite(parameter.finalValue)) &&
      (parameter.unit === null || typeof parameter.unit === "string" && parameter.unit.length <= 20) &&
      (parameter.sourceUnit === null || typeof parameter.sourceUnit === "string" && parameter.sourceUnit.length <= 80) &&
      ["recognized", "needs-clarification", "confirmed", "modified"].includes(parameter.status));
}

function validVoiceSetInfo(info) {
  if (info === undefined) return true;
  const shortTexts = (list) => Array.isArray(list) && list.length <= 20 &&
    list.every((item) => typeof item === "string" && item.length <= 300);
  const placement = info?.placement;
  return !!info && typeof info === "object" && !Array.isArray(info) &&
    info.schemaVersion === 1 &&
    typeof info.setId === "string" && info.setId.length > 0 && info.setId.length <= 80 &&
    Number.isInteger(info.moduleCount) && info.moduleCount >= 2 && info.moduleCount <= 12 &&
    Number.isInteger(info.moduleIndex) && info.moduleIndex >= 1 && info.moduleIndex <= info.moduleCount &&
    ["left-to-right", "right-to-left", "manual"].includes(info.orderDirection) &&
    typeof info.moduleSourceText === "string" && info.moduleSourceText.length <= 500 &&
    shortTexts(info.notes) && shortTexts(info.assumptions) &&
    !!placement && typeof placement === "object" &&
    ["row", "manual"].includes(placement.mode) &&
    ["x", "y", "z"].every((axis) => Number.isFinite(placement[axis])) &&
    typeof placement.yAssumed === "boolean";
}

function validSourceInfo(sourceInfo) {
  if (sourceInfo === undefined) return true;
  if (!sourceInfo || typeof sourceInfo !== "object") return false;
  if (!["builtin-library", "personal-library", "external-csv", "voice-input"].includes(sourceInfo.kind)) return false;
  if (typeof sourceInfo.name !== "string" || !sourceInfo.name.trim() || sourceInfo.name.length > 160) return false;
  if (sourceInfo.reference !== undefined &&
      (typeof sourceInfo.reference !== "string" || sourceInfo.reference.length > 240)) return false;
  if (sourceInfo.kind === "external-csv" &&
      (!["mm", "cm", "m", "in"].includes(sourceInfo.unit) ||
        typeof sourceInfo.importedAt !== "string" || sourceInfo.importedAt.length > 40)) return false;
  if (sourceInfo.kind === "voice-input") {
    return typeof sourceInfo.transcript === "string" &&
      sourceInfo.transcript.length <= 2000 &&
      typeof sourceInfo.confirmedAt === "string" &&
      sourceInfo.parsedParameters && typeof sourceInfo.parsedParameters === "object" &&
      sourceInfo.confirmedParameters && typeof sourceInfo.confirmedParameters === "object" &&
      Array.isArray(sourceInfo.changedFields) &&
      sourceInfo.changedFields.length <= 20 &&
      sourceInfo.changedFields.every((field) => typeof field === "string" && field.length <= 80) &&
      typeof sourceInfo.recognizedHardware === "string" &&
      sourceInfo.recognizedHardware.length <= 300 &&
      sourceInfo.hardwareModeled === false &&
      (sourceInfo.voiceParameterSchemaVersion === undefined || sourceInfo.voiceParameterSchemaVersion === 1) &&
      validVoiceParameterLedger(sourceInfo.voiceParameters) &&
      validVoiceSetInfo(sourceInfo.voiceSet);
  }
  return true;
}

// Optional override properties beyond name, size and position. A malformed value rejects the file.
function overrideFinish(value) {
  const finish = {};
  if (value.material !== undefined) {
    if (typeof value.material !== "string" || !/^(ЛДСП|ХДФ|[a-z0-9_-]{1,40})$/.test(value.material)) {
      throw new Error("У проєкті є правка деталі з неприпустимим матеріалом.");
    }
    finish.material = value.material;
  }
  if (value.edges !== undefined) {
    if (!Array.isArray(value.edges) || value.edges.length !== 4 || !value.edges.every((on) => typeof on === "boolean")) {
      throw new Error("У проєкті є правка деталі з неприпустимими крайками.");
    }
    finish.edges = [...value.edges];
  }
  return finish;
}

function withRequiredMaterials(materials, catalog) {
  if (materials.some((material) => material.code === "hdf")) return materials;
  return [...materials, ...catalog.filter((material) => material.code === "hdf")];
}

function validPart(part) {
  return part &&
    typeof part === "object" &&
    typeof part.name === "string" &&
    part.name.trim().length > 0 &&
    part.name.length <= 80 &&
    ["length", "width", "thickness", "x", "y", "z"].every((key) => Number.isFinite(part[key])) &&
    part.length > 0 &&
    part.width > 0 &&
    part.thickness > 0;
}

function newCabinet(parameters, x = 0, z = 0) {
  const id = `product-${++serial}`;
  const product = {
    id,
    type: "cabinet",
    name: parameters.name || `Виріб ${serial}`,
    x,
    z,
    y: 0,
    rotationY: 0,
    parameters: { ...parameters, x, z },
    overrides: {},
    customParts: [],
    connections: [],
    hardwareComponents: [],
  };
  // A new product never inherits another product's panel keys.
  delete product.parameters.panelIdentity;
  if (typeof syncHardwareBom === "function") syncHardwareBom(product);
  return product;
}

function newDetailId() {
  return `detail-${globalThis.crypto.randomUUID()}`;
}

// A custom panel keeps its stored id on opening. A repeated id inside one cabinet rejects the file.
function importedDetailId(sourceId, taken) {
  if (typeof sourceId !== "string" || !/^detail-[a-zA-Z0-9_-]{1,64}$/.test(sourceId)) return newDetailId();
  if (taken.has(sourceId)) throw new Error("У проєкті повторюються ідентифікатори користувацьких деталей.");
  return sourceId;
}

function newPanel(parent, values = {}) {
  const cabinet = products.find((item) => item.id === parent);
  if (!cabinet || cabinet.type !== "cabinet") {
    throw new Error("Спочатку виберіть корпусний виріб для додавання деталі.");
  }
  const p = cabinet.parameters;
  const sections = cabinetSections(p);
  const left = sections[0].left;
  const right = p.width - p.thickness;
  return {
    id: newDetailId(),
    name: values.name || "Нова деталь",
    length: values.length ?? right - left,
    width: values.width ?? p.depth - (p.back ? 3 : 0),
    thickness: values.thickness ?? p.thickness,
    x: values.x ?? (left + right) / 2 - p.width / 2,
    y: values.y ?? p.thickness * 2,
    z: values.z ?? (p.back ? 1.5 : 0),
    material: values.material || p.color,
  };
}

function addGeneratedPart(product, list, name, length, width, thickness, x, y, z, material = "ЛДСП", orientation = "horizontal") {
  const identity = product.parameters?.panelIdentity;
  const id = (identity && panelIdForName(identity, name, product.parameters.layout)) || `part-${encodeURIComponent(name)}`;
  const override = product.overrides?.[id];
  const edges = name === "Задняя стенка" ||
    (name.startsWith("Шухляда") && !name.endsWith("перед")) ||
    (name.includes("боковина") && !name.endsWith("левая") && !name.endsWith("правая"))
    ? [false, false, false, false]
    : name.startsWith("Фасад")
      ? [true, true, true, true]
      : name.startsWith("Шухляда")
        ? [true, true, false, false]
        : [true, false, false, false];
  const isDrawerPart = name.startsWith("Шухляда");
  const base = { id, name, length, width, thickness, x, y, z, material, orientation, edges, quantity: 1 };
  if (isDrawerPart) base.edgeBands = edges.map((on, index) =>
    on ? { status: "UNVERIFIED", thickness: null, width: null, article: null, source: "Кромка не підтверджена" } : null);
  list.push(override ? { ...base, ...override } : base);
}

function cabinetDividerCount(p) {
  return Math.max(0, Math.min(8, Math.floor(p.dividerCount ?? (p.divider === true || p.divider === "yes" ? 1 : 0))));
}

function cabinetSections(p) {
  const { width: W, thickness: T } = p;
  const count = cabinetDividerCount(p);
  const interiorLeft = T;
  const interiorRight = W - T;
  const openingWidth = (interiorRight - interiorLeft - count * T) / (count + 1);
  return Array.from({ length: count + 1 }, (_, index) => ({
    left: interiorLeft + index * (openingWidth + T),
    right: interiorLeft + index * (openingWidth + T) + openingWidth,
  }));
}

// Drawers occupy the bottom of one section: the whole interior, or the left section when there is a divider.
// The stack keeps 35 mm above the bottom, 30 mm between drawers and above the last one, and ends below the roof.
// A box is decorative front, structural front wall, sides and rear wall one behind another, none inside another.
// Without doors the decorative front stands 2 mm before the carcass; behind doors it sits 2 mm inside it.
function drawerLayout(p) {
  if (!p.drawers) return null;
  const { height: H, depth: D, thickness: T } = p;
  const sectionIndex = 0;
  const section = cabinetSections(p)[sectionIndex];
  // Boards thicker than 20 mm shorten the sides, so that the rear wall stays inside the cabinet.
  const depth = D - Math.max(65, 3 * T + 4);
  const frontFace = p.doors ? D - 2 : D + T + 2;
  const height = Math.min(160, (H - 2 * T - 35) / p.drawers - 30);
  if (depth <= 0 || height <= 0) return null;
  return {
    sectionIndex,
    section,
    width: section.right - section.left - 6,
    depth,
    height,
    frontFace,
    centers: Array.from({ length: p.drawers }, (_, i) => T + height / 2 + 35 + i * (height + 30)),
    zoneTop: T + 35 + p.drawers * (height + 30),
  };
}

function shelfLevels(p) {
  const { height: H, thickness: T, shelves: S } = p;
  const segments = cabinetSections(p);
  const drawers = drawerLayout(p);
  return Array.from({ length: S }, (_, i) => {
    const sectionIndex = i % segments.length;
    const level = Math.floor(i / segments.length) + 1;
    const amount = Math.ceil((S - sectionIndex) / segments.length);
    const bottom = drawers && drawers.sectionIndex === sectionIndex ? drawers.zoneTop : T;
    return {
      sectionIndex,
      section: segments[sectionIndex],
      y: bottom + (H - T - bottom) * level / (amount + 1),
      spacing: (H - T - bottom) / (amount + 1),
    };
  });
}

function drawerLayoutIssues(product) {
  const p = product.parameters;
  if (p.construction?.id === "3860-1SB") return [`${product.name}: MOVENTO, отвори, пази та чистове розміщення UNVERIFIED. Короби шухляд побудовані за кресленням 1.СБ, положення по висоті схематичне.`];
  if (p.construction?.id === "3860-2SB") return [`${product.name}: MOVENTO, отвори та чистове розміщення UNVERIFIED. Два ящики не генеруються демонстраційними формулами; сім контрольних панелей — окрема область BOM.`];
  if (p.layout) {
    return [
      ...layoutIssues(p).map((issue) => `${product.name}: ${issue}.`),
      ...(p.drawers ? [`${product.name}: у корпусі з прорізами ескізу шухляди поки не будуються — вони з’являться разом із фасадами по прорізах.`] : []),
    ];
  }
  if (!p.drawers) return [];
  const layout = drawerLayout(p);
  if (!layout) return [`${product.name}: шухляди не вміщаються в корпус по висоті або глибині й не побудовані.`];
  const issues = [];
  if (p.divider) {
    issues.push(`${product.name}: секція для шухляд не задана — шухляди поставлені в ліву секцію біля перегородки. Перевірте, чи це потрібна секція.`);
  }
  if (p.doors) {
    issues.push(`${product.name}: двері та шухляди в одному корпусі. Шухляди внутрішні: стоять за дверима й висуваються після їх відкривання. Зазор до петель і відповідних планок перевірте вручну.`);
  }
  if (shelfLevels(p).some((shelf) => shelf.sectionIndex === layout.sectionIndex && shelf.spacing < p.thickness)) {
    issues.push(`${product.name}: полиці над зоною шухляд не вміщаються — відстань між ними менша за товщину плити.`);
  }
  return issues;
}

function generatedParts(product) {
  if (/^3860-[12]SB$/.test(product.parameters?.construction?.id)) return precisionParts(product);
  const p = product.parameters;
  const { width: W, height: H, depth: D, thickness: T, divider: V, back: B } = p;
  const list = [];
  if (p.constructionOptions?.wallShelf) {
    addGeneratedPart(product, list, "Настінна полиця", W, D, T, W / 2, T / 2, D / 2, p.color);
    return list;
  }
  const inside = W - 2 * T;
  addGeneratedPart(product, list, "Боковина левая", H, D, T, T / 2, H / 2, D / 2, "ЛДСП", "vertical");
  addGeneratedPart(product, list, "Боковина правая", H, D, T, W - T / 2, H / 2, D / 2, "ЛДСП", "vertical");
  addGeneratedPart(product, list, "Дно", inside, D, T, W / 2, T / 2, D / 2);
  addGeneratedPart(product, list, "Крыша", inside, D, T, W / 2, H - T / 2, D / 2);
  // A cabinet with a sketch layout takes its shelves and dividers from the opening tree.
  if (p.layout) {
    for (const part of layoutParts(p)) {
      addGeneratedPart(product, list, part.name, part.length, part.width, part.thickness,
        part.x, part.y, part.z, "ЛДСП", part.orientation);
    }
  }
  const dividerCount = cabinetDividerCount(p);
  if (!p.layout) Array.from({ length: dividerCount }, (_, index) => {
    const openingWidth = (W - 2 * T - dividerCount * T) / (dividerCount + 1);
    const x = T + openingWidth * (index + 1) + T * (index + 0.5);
    addGeneratedPart(product, list, `Перегородка ${index + 1}`, H - 2 * T, D, T, x, H / 2, D / 2, "ЛДСП", "vertical");
  });
  if (!p.layout) shelfLevels(p).forEach(({ section, y }, i) => {
    addGeneratedPart(
      product,
      list,
      `Полка ${i + 1}`,
      section.right - section.left,
      D,
      T,
      (section.left + section.right) / 2,
      y,
      D / 2,
    );
  });
  if (B) {
    const back = p.constructionOptions?.backPanel;
    const positive = (value, limit, fallback) => Number.isFinite(value) && value > 0 && value <= limit ? value : fallback;
    const thickness = positive(back?.thickness, 60, 3);
    const offset = positive(back?.offset, 100, 0);
    addGeneratedPart(product, list, "Задняя стенка", positive(back?.width, 3000, W),
      positive(back?.height, 3000, H), thickness, W / 2, H / 2, -thickness / 2 - offset,
      back?.material === "cabinet" ? p.color : "ХДФ", "back");
  }
  if (p.constructionOptions?.aventos) {
    const plan = planAventos(p, p.constructionOptions.aventos);
    for (const [index, front] of plan.fronts.entries()) {
      if (front.height <= 0 || front.width <= 0) continue;
      addGeneratedPart(product, list, `Фасад ${index + 1}`, front.height, front.width, front.thickness,
        front.x, front.y, front.z, "ЛДСП", "front");
      list.at(-1).aventosRole = front.role;
    }
  } else if (p.doors) {
    const gap = 3;
    const frontGap = p.constructionOptions?.hinges?.installation ? hingeFrontGap(p) : 2;
    const doorWidth = (W - (p.doors + 1) * gap) / p.doors;
    for (let i = 0; i < p.doors; i++) {
      addGeneratedPart(product, list, `Фасад ${i + 1}`, H - 2 * gap, doorWidth, T,
        gap + i * (doorWidth + gap) + doorWidth / 2, H / 2, D + T / 2 + frontGap, "ЛДСП", "front");
    }
  }
  const drawers = p.layout ? null : drawerLayout(p);
  if (drawers) {
    const { section, width: drawerWidth, depth: drawerDepth, height: drawerHeight, frontFace } = drawers;
    const sideCenter = frontFace - 2 * T - drawerDepth / 2;
    // The bottom sits in grooves of the two side walls, this deep, and butts against the front and rear walls.
    const bottomGroove = 4;
    const centerX = (section.left + section.right) / 2;
    drawers.centers.forEach((y, i) => {
      addGeneratedPart(product, list, `Шухляда ${i + 1} передня конструктивна стінка`, drawerWidth, drawerHeight, T,
        centerX, y, frontFace - 1.5 * T, "ЛДСП", "drawer");
      addGeneratedPart(product, list, `Шухляда ${i + 1} декоративний фасад`, drawerWidth - 6, drawerHeight,
        T, centerX, y, frontFace - T / 2, "ЛДСП", "front");
      list.at(-1).lengthAcross = true;
      addGeneratedPart(product, list, `Шухляда ${i + 1} зад`, drawerWidth, drawerHeight, T,
        centerX, y, sideCenter - drawerDepth / 2 - T / 2, "ЛДСП", "drawer");
      addGeneratedPart(product, list, `Шухляда ${i + 1} боковина левая`, drawerDepth, drawerHeight, T,
        section.left + 3 + T / 2, y, sideCenter, "ЛДСП", "drawer-side");
      addGeneratedPart(product, list, `Шухляда ${i + 1} боковина правая`, drawerDepth, drawerHeight, T,
        section.right - 3 - T / 2, y, sideCenter, "ЛДСП", "drawer-side");
      addGeneratedPart(product, list, `Шухляда ${i + 1} дно`, drawerDepth, drawerWidth - 2 * T + 2 * bottomGroove,
        T === 18 ? T : 18, centerX, y - drawerHeight / 2 + T / 2 + 9, sideCenter, "ЛДСП", "drawer-bottom");
    });
  }
  return list;
}

function partBox(part, product) {
  return transformCabinetBox(partLocalBox(part, product), product);
}

// A door's length is its height. The length of a drawer's decorative front runs across the cabinet,
// so it is placed like the other upright panels of the drawer; it stays a front for views and layers.
function shapeOrientation(part) {
  return part.lengthAcross ? "drawer" : part.orientation;
}

function partLocalBox(part, product) {
  if (/^3860-[12]SB$/.test(product.parameters?.construction?.id) && part.geometry) return {size: [...part.geometry.size], center: [...part.geometry.center], axes: identityAxes};
  const p = product.parameters;
  let size;
  let center;
  const orientation = shapeOrientation(part);
  if (orientation === "vertical") {
    size = [part.thickness, part.length, part.width];
    center = [part.x - p.width / 2, part.y, part.z - p.depth / 2];
  } else if (orientation === "front") {
    size = [part.width, part.length, part.thickness];
    center = [part.x - p.width / 2, part.y, part.z - p.depth / 2];
  } else if (orientation === "back") {
    size = [part.length, part.width, part.thickness];
    center = [part.x - p.width / 2, part.y, part.z - p.depth / 2];
  } else if (orientation === "drawer") {
    size = [part.length, part.width, part.thickness];
    center = [part.x - p.width / 2, part.y, part.z - p.depth / 2];
  } else if (orientation === "drawer-side") {
    size = [part.thickness, part.width, part.length];
    center = [part.x - p.width / 2, part.y, part.z - p.depth / 2];
  } else if (orientation === "drawer-bottom") {
    // The length of a drawer bottom runs along the cabinet depth.
    size = [part.width, part.thickness, part.length];
    center = [part.x - p.width / 2, part.y, part.z - p.depth / 2];
  } else {
    size = [part.length, part.thickness, part.width];
    center = [part.x - p.width / 2, part.y, part.z - p.depth / 2];
  }
  return { size, center, axes: identityAxes };
}

function panelFrameForPart(part, product) {
  const center = part.orientation ? partLocalBox(part, product).center : [part.x, part.y, part.z];
  return rectangularPanelFrame({ ...part, orientation: shapeOrientation(part) }, center, product.parameters?.construction?.id);
}

function panelBox(part, product) {
  return transformCabinetBox({
    size: [part.length, part.thickness, part.width],
    center: [part.x, part.y, part.z],
  }, product);
}

function snapUnit(value) {
  return Math.abs(value) < 1e-12 ? 0 : value;
}

function cabinetLocalToWorldVector(product, vector) {
  const rotation = (product.rotationY || 0) * Math.PI / 180;
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  return [
    snapUnit(cosine * vector[0] + sine * vector[2]),
    vector[1],
    snapUnit(-sine * vector[0] + cosine * vector[2]),
  ];
}

function cabinetWorldToLocalVector(product, vector) {
  const rotation = -(product.rotationY || 0) * Math.PI / 180;
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  return [
    snapUnit(cosine * vector[0] + sine * vector[2]),
    vector[1],
    snapUnit(-sine * vector[0] + cosine * vector[2]),
  ];
}

function cabinetLocalToWorldPoint(product, point) {
  const vector = cabinetLocalToWorldVector(product, point);
  return [
    product.x + vector[0],
    (product.y || 0) + vector[1],
    product.z + vector[2],
  ];
}

function cabinetWorldToLocalPoint(product, point) {
  return cabinetWorldToLocalVector(product, [
    point[0] - product.x,
    point[1] - (product.y || 0),
    point[2] - product.z,
  ]);
}

function cabinetWorldAxes(product) {
  return [
    cabinetLocalToWorldVector(product, [1, 0, 0]),
    cabinetLocalToWorldVector(product, [0, 1, 0]),
    cabinetLocalToWorldVector(product, [0, 0, 1]),
  ];
}

function transformCabinetBox(box, product) {
  return {
    size: [...box.size],
    center: cabinetLocalToWorldPoint(product, box.center),
    axes: (box.axes || identityAxes).map((axis) => cabinetLocalToWorldVector(product, axis)),
  };
}

function boundsOf(box) {
  const oriented = box.axes ? box : { ...box, axes: identityAxes };
  const bounds = orientedBoxBounds(oriented);
  return bounds.center.map((center, axis) => ({
    min: center - bounds.size[axis] / 2,
    max: center + bounds.size[axis] / 2,
  }));
}

function findPartById(parts, id) {
  const exact = parts.find((part) => part.id === id);
  if (exact || typeof id !== "string" || !id.startsWith("part-")) return exact;
  let name;
  try {
    name = decodeURIComponent(id.slice(5)).normalize("NFC").trim();
  } catch (error) {
    if (!(error instanceof URIError)) throw error;
    return undefined;
  }
  return parts.find((part) => !part.id?.startsWith("p1:") && part.name.normalize("NFC").trim() === name);
}

function findJoint(product, partAId, partBId) {
  const allParts = [...generatedParts(product), ...product.customParts];
  const partA = findPartById(allParts, partAId);
  const partB = findPartById(allParts, partBId);
  if (!partA || !partB) return { error: "У з’єднанні вказана деталь, якої немає у виробі." };
  if (partA.id === partB.id) return { error: "Виберіть дві різні деталі одного виробу." };
  const boxA = partA.orientation ? partLocalBox(partA, product) : {
    size: [partA.length, partA.thickness, partA.width],
    center: [partA.x, partA.y, partA.z],
    axes: identityAxes,
  };
  const boxB = partB.orientation ? partLocalBox(partB, product) : {
    size: [partB.length, partB.thickness, partB.width],
    center: [partB.x, partB.y, partB.z],
    axes: identityAxes,
  };
  const boundsA = boundsOf(boxA);
  const boundsB = boundsOf(boxB);
  const contacts = [];
  for (let axis = 0; axis < 3; axis++) {
    const gapAB = boundsB[axis].min - boundsA[axis].max;
    const gapBA = boundsA[axis].min - boundsB[axis].max;
    if (Math.min(Math.abs(gapAB), Math.abs(gapBA)) > 3) continue;
    const overlaps = [0, 1, 2]
      .filter((other) => other !== axis)
      .map((other) => ({
        axis: other,
        min: Math.max(boundsA[other].min, boundsB[other].min),
        max: Math.min(boundsA[other].max, boundsB[other].max),
      }));
    if (overlaps.every((range) => range.max - range.min > 4)) {
      contacts.push({ axis, gap: Math.min(Math.abs(gapAB), Math.abs(gapBA)), overlaps, gapAB, gapBA });
    }
  }
  if (!contacts.length) {
    return { error: "Деталі не торкаються гранями. Перед конфірматом установіть контакт і перевірте положення." };
  }
  contacts.sort((a, b) => a.gap - b.gap);
  const contact = contacts[0];
  const seam = [...contact.overlaps].sort((a, b) => (b.max - b.min) - (a.max - a.min))[0];
  const cross = contact.overlaps.find((range) => range.axis !== seam.axis);
  const face = contact.gapAB >= -3
    ? (boundsA[contact.axis].max + boundsB[contact.axis].min) / 2
    : (boundsA[contact.axis].min + boundsB[contact.axis].max) / 2;
  const entryIsA = boxA.size[contact.axis] <= boxB.size[contact.axis];
  const sign = entryIsA
    ? Math.sign(boxB.center[contact.axis] - boxA.center[contact.axis]) || 1
    : Math.sign(boxA.center[contact.axis] - boxB.center[contact.axis]) || -1;
  const entryBox = entryIsA ? boundsA : boundsB;
  const start = sign > 0 ? entryBox[contact.axis].min : entryBox[contact.axis].max;
  const values = {
    axis: contact.axis,
    seamAxis: seam.axis,
    face,
    sign,
    start,
    seamStart: seam.min,
    seamEnd: seam.max,
    crossCenter: (cross.min + cross.max) / 2,
  };
  if (seam.max - seam.min < 2 * product.parameters.thickness + 40) {
    return { error: "Мало місця вздовж спільного ребра для кріплення з безпечним відступом від країв." };
  }
  return { partA, partB, ...values };
}

function connectionPositions(product, connection) {
  const joint = findJoint(product, connection.partA, connection.partB);
  if (joint.error) return joint;
  const components = (product.hardwareComponents || [])
    .filter((component) => connection.componentIds?.includes(component.id));
  const count = components.length || Number(connection.count);
  const inset = Number(components[0]?.installationPoint?.edgeInset ?? connection.edgeInset);
  const span = joint.seamEnd - joint.seamStart;
  if (!Number.isInteger(count) || count < 1 || count > 8 || !Number.isFinite(inset) ||
      inset < 20 || 2 * inset >= span) {
    return { error: "Перевірте кількість кріплення (1–8) і відступ від торців (20 мм або більше)." };
  }
  const entries = [];
  for (let index = 0; index < count; index++) {
    const component = components[index];
    const placement = component?.installationPoint;
    const fraction = placement?.distribution?.index !== undefined
      ? placement.distribution.count === 1
        ? 0.5
        : placement.distribution.index / (placement.distribution.count - 1)
      : count === 1 ? 0.5 : index / (count - 1);
    const center = joint.seamStart + inset + (span - 2 * inset) * fraction;
    const point = [0, 0, 0];
    point[joint.axis] = joint.face;
    point[joint.seamAxis] = center;
    point[3 - joint.axis - joint.seamAxis] = joint.crossCenter;
    const localEntry = [...point];
    localEntry[joint.axis] = joint.start;
    const localTip = [...localEntry];
    const length = Number(component?.dimensions?.length ?? 50);
    localTip[joint.axis] += joint.sign * length;
    const localDirection = [0, 0, 0];
    localDirection[joint.axis] = joint.sign;
    const start = cabinetLocalToWorldPoint(product, localEntry);
    const tip = cabinetLocalToWorldPoint(product, localTip);
    entries.push({
      component,
      localStart: localEntry,
      direction: cabinetLocalToWorldVector(product, localDirection),
      start,
      center: start.map((value, axis) => (value + tip[axis]) / 2),
      tip,
    });
  }
  return { ...joint, entries };
}

function toolAccessCorridor(product, layout, entry, settings) {
  const center = [...entry.localStart];
  center[layout.axis] -= layout.sign * settings.toolAccessDepth / 2;
  const size = [settings.toolAccessWidth, settings.toolAccessWidth, settings.toolAccessWidth];
  size[layout.axis] = settings.toolAccessDepth;
  return transformLocalOrientedBox({ center, size, axes: identityAxes }, product);
}

function createConfirmatComponents(product, connection, count, edgeInset) {
  product.hardwareComponents ||= [];
  connection.componentIds = [];
  for (let index = 0; index < count; index++) {
    const id = `hardware-${++serial}`;
    connection.componentIds.push(id);
    product.hardwareComponents.push({
      id,
      category: "case-joint",
      type: "confirmat",
      model: "6.4x50",
      dimensions: { diameter: 6.4, length: 50 },
      installationPoint: {
        kind: "joint-edge",
        partAId: connection.partA,
        partBId: connection.partB,
        edgeInset,
        distribution: { strategy: "evenly-spaced", index, count },
      },
    });
  }
}

function validHardwareComponent(component) {
  const dimensions = component?.dimensions;
  const point = component?.installationPoint;
  const validPoint = point?.kind === "joint-edge"
    ? typeof point.partAId === "string" && typeof point.partBId === "string" &&
      Number.isFinite(point.edgeInset) && point.edgeInset >= 20 &&
      point.distribution?.strategy === "evenly-spaced" &&
      Number.isInteger(point.distribution.index) && point.distribution.index >= 0 &&
      Number.isInteger(point.distribution.count) && point.distribution.count >= 1 &&
      point.distribution.index < point.distribution.count
    : point?.kind === "part-reference" &&
      typeof point.partId === "string" && typeof point.reference === "string";
  return component &&
    typeof component.id === "string" &&
    hardwareCategories.has(component.category) &&
    hardwareTypeLabels[component.type] &&
    typeof component.model === "string" &&
    component.model.trim().length > 0 && component.model.length <= 120 &&
    dimensions && typeof dimensions === "object" &&
    ["length", "diameter", "width", "height"].every((key) =>
      dimensions[key] === null || dimensions[key] === undefined ||
      (Number.isFinite(dimensions[key]) && dimensions[key] > 0)) &&
    validPoint;
}

function overlaps(a, b, tolerance = 2) {
  return orientedBoxesIntersect(a, b, -tolerance);
}

const zoneTypeLabels = {
  appliance: "техніка / перешкода",
  pipe: "труба / комунікація",
  ventilation: "вентиляційний зазор",
  service: "зона обслуговування",
};
const identityAxes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
let highlightedEnvironmentZoneIds = new Set();
let latestCollisionIssues = [];

function boxForPart(part, product) {
  return part.orientation ? partBox(part, product) : panelBox(part, product);
}

function asOrientedBox(box, angle = 0, center = box.center) {
  const axes = box.axes || identityAxes;
  return {
    center,
    size: box.size,
    axes: angle ? axes.map((axis) => rotateWorldVectorY(axis, angle)) : axes,
  };
}

function rotateWorldVectorY(vector, angle) {
  const radians = angle * Math.PI / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  return [
    snapUnit(cosine * vector[0] + sine * vector[2]),
    vector[1],
    snapUnit(-sine * vector[0] + cosine * vector[2]),
  ];
}

function rotateWorldPointAroundY(point, pivot, angle) {
  const rotated = rotateWorldVectorY(point.map((value, axis) => value - pivot[axis]), angle);
  return rotated.map((value, axis) => value + pivot[axis]);
}

function transformLocalOrientedBox(box, product) {
  return {
    size: [...box.size],
    center: cabinetLocalToWorldPoint(product, box.center),
    axes: (box.axes || identityAxes).map((axis) => cabinetLocalToWorldVector(product, axis)),
  };
}

// Half sizes of the axis-aligned box that encloses an oriented box.
function worldHalfExtents(box) {
  const axes = box.axes || identityAxes;
  return [0, 1, 2].map((k) => (Math.abs(axes[0][k]) * box.size[0] +
    Math.abs(axes[1][k]) * box.size[1] + Math.abs(axes[2][k]) * box.size[2]) / 2);
}

// True only when the exact test below cannot report an intersection. With a positive clearance the
// separating-axis test reaches at most √3 clearances beyond a box, so twice the clearance is safe.
function farApart(centerA, halfA, centerB, halfB, clearance) {
  const margin = 2 * Math.max(clearance, 0) + 0.01;
  return Math.abs(centerB[0] - centerA[0]) > halfA[0] + halfB[0] + margin ||
    Math.abs(centerB[1] - centerA[1]) > halfA[1] + halfB[1] + margin ||
    Math.abs(centerB[2] - centerA[2]) > halfA[2] + halfB[2] + margin;
}

function enclosingBounds(boxes) {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const box of boxes) {
    const half = worldHalfExtents(box);
    for (let k = 0; k < 3; k++) {
      low[k] = Math.min(low[k], box.center[k] - half[k]);
      high[k] = Math.max(high[k], box.center[k] + half[k]);
    }
  }
  return { center: low.map((value, k) => (value + high[k]) / 2), half: low.map((value, k) => (high[k] - value) / 2) };
}

function orientedBoxesIntersect(a, b, clearance = 0) {
  if (farApart(a.center, worldHalfExtents(a), b.center, worldHalfExtents(b), clearance)) return false;
  const axesA = a.axes || identityAxes;
  const axesB = b.axes || identityAxes;
  const rotation = axesA.map((axisA) => axesB.map((axisB) =>
    axisA.reduce((sum, value, index) => sum + value * axisB[index], 0)));
  const absoluteRotation = rotation.map((row) => row.map((value) => Math.abs(value) + 1e-8));
  const difference = b.center.map((value, axis) => value - a.center[axis]);
  const translated = axesA.map((axis) => axis.reduce((sum, value, index) => sum + value * difference[index], 0));
  const halfA = a.size.map((value) => value / 2);
  const halfB = b.size.map((value) => value / 2);

  for (let i = 0; i < 3; i++) {
    const radiusA = halfA[i];
    const radiusB = halfB.reduce((sum, value, j) => sum + value * absoluteRotation[i][j], 0);
    if (Math.abs(translated[i]) >= radiusA + radiusB + clearance) return false;
  }
  for (let j = 0; j < 3; j++) {
    const radiusA = halfA.reduce((sum, value, i) => sum + value * absoluteRotation[i][j], 0);
    const radiusB = halfB[j];
    const distance = Math.abs(translated.reduce((sum, value, i) => sum + value * rotation[i][j], 0));
    if (distance >= radiusA + radiusB + clearance) return false;
  }
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      // Edge-cross axes are not normalized: scale the clearance and skip parallel edges.
      const crossLength = Math.sqrt(Math.max(0, 1 - rotation[i][j] ** 2));
      if (crossLength < 1e-6) continue;
      const axisA = (i + 1) % 3;
      const axisANext = (i + 2) % 3;
      const axisB = (j + 1) % 3;
      const axisBNext = (j + 2) % 3;
      const radiusA = halfA[axisA] * absoluteRotation[axisANext][j] +
        halfA[axisANext] * absoluteRotation[axisA][j];
      const radiusB = halfB[axisB] * absoluteRotation[i][axisBNext] +
        halfB[axisBNext] * absoluteRotation[i][axisB];
      const distance = Math.abs(
        translated[axisANext] * rotation[axisA][j] -
        translated[axisA] * rotation[axisANext][j],
      );
      if (distance >= radiusA + radiusB + clearance * crossLength) return false;
    }
  }
  return true;
}

function getMotionAssemblies(product, settings = projectResources.collisionSettings) {
  const parts = getProductParts(product);
  const doors = parts.filter((part) => !part.aventosRole && part.orientation === "front" && /^Фасад \d+$/.test(part.name));
  const motions = doors.map((part, index) => {
    const number = Number(part.name.match(/\d+$/)?.[0]) || index + 1;
    const assigned = product.parameters?.constructionOptions?.hinges?.installation?.pairs
      ?.find((pair) => pair.doorId === part.id)?.side;
    const hingeSide = assigned ?? (doors.length === 1
      ? settings.singleDoorHinge
      : number === 1 ? "left" : "right");
    return {
      id: `${product.id}:door:${number}`,
      name: `${product.name} · ${partLabel(part.name)}`,
      kind: "door",
      product,
      parts: [{ part, box: boxForPart(part, product) }],
      hingeSide,
    };
  });
  const drawers = new Map();
  for (const part of parts) {
    const match = part.name.match(/^Шухляда (\d+) /);
    if (!match || !["drawer", "drawer-side", "drawer-bottom", "front"].includes(part.orientation)) continue;
    const group = drawers.get(match[1]) || [];
    group.push({ part, box: boxForPart(part, product) });
    drawers.set(match[1], group);
  }
  for (const [number, drawerParts] of drawers) {
    motions.push({
      id: `${product.id}:drawer:${number}`,
      name: `${product.name} · Шухляда ${number}`,
      kind: "drawer",
      // Behind doors: it is pulled out only while they are open.
      internal: doors.length > 0,
      product,
      parts: drawerParts,
    });
  }
  return motions;
}

function motionPose(motion, entry, progress, settings) {
  if (motion.kind === "drawer") {
    const center = [...entry.box.center];
    const front = entry.box.axes[2];
    for (let axis = 0; axis < 3; axis++) {
      center[axis] += front[axis] * settings.drawerExtension * progress;
    }
    return asOrientedBox(entry.box, 0, center);
  }
  const widthAxis = entry.box.axes[0];
  const hingeSign = motion.hingeSide === "left" ? -1 : 1;
  const hinge = entry.box.center.map((value, axis) =>
    value + widthAxis[axis] * hingeSign * entry.box.size[0] / 2);
  const signedAngle = settings.doorOpenAngle * progress * (motion.hingeSide === "left" ? -1 : 1);
  const center = rotateWorldPointAroundY(entry.box.center, hinge, signedAngle);
  return asOrientedBox(entry.box, signedAngle, center);
}

function motionSamples(motion, settings) {
  const distance = motion.kind === "door" ? settings.doorOpenAngle : settings.drawerExtension;
  const smallestPartDimension = Math.min(...motion.parts.flatMap(({ box }) => box.size));
  const step = motion.kind === "door"
    ? Math.min(settings.angularStep, 5 * 180 / (Math.PI * Math.max(...motion.parts.map(({ box }) =>
      Math.hypot(box.size[0], box.size[2])))))
    : Math.min(settings.linearStep, Math.max(2, smallestPartDimension / 2));
  const count = Math.max(1, Math.ceil(distance / step));
  return Array.from({ length: count + 1 }, (_, index) => index / count);
}

function orientedBoxBounds(box) {
  const minimum = [Infinity, Infinity, Infinity];
  const maximum = [-Infinity, -Infinity, -Infinity];
  for (let mask = 0; mask < 8; mask++) {
    const point = [...box.center];
    for (let axis = 0; axis < 3; axis++) {
      const sign = mask & (1 << axis) ? 1 : -1;
      for (let component = 0; component < 3; component++) {
        point[component] += (box.axes || identityAxes)[axis][component] * box.size[axis] / 2 * sign;
      }
    }
    for (let axis = 0; axis < 3; axis++) {
      minimum[axis] = Math.min(minimum[axis], point[axis]);
      maximum[axis] = Math.max(maximum[axis], point[axis]);
    }
  }
  return {
    center: minimum.map((value, axis) => (value + maximum[axis]) / 2),
    size: minimum.map((value, axis) => maximum[axis] - value),
  };
}

function collisionSettingsValid(settings) {
  return settings && Number.isFinite(settings.doorOpenAngle) &&
    settings.doorOpenAngle >= 0 && settings.doorOpenAngle <= 180 &&
    ["left", "right"].includes(settings.singleDoorHinge) &&
    Number.isFinite(settings.drawerExtension) && settings.drawerExtension >= 0 &&
    settings.drawerExtension <= 2000 &&
    Number.isFinite(settings.angularStep) && settings.angularStep >= 1 && settings.angularStep <= 15 &&
    Number.isFinite(settings.linearStep) && settings.linearStep >= 5 && settings.linearStep <= 100 &&
    Number.isFinite(settings.clearance) && settings.clearance >= 0 && settings.clearance <= 100 &&
    Number.isFinite(settings.toolAccessDepth) && settings.toolAccessDepth >= 0 &&
    settings.toolAccessDepth <= 1000 &&
    Number.isFinite(settings.toolAccessWidth) && settings.toolAccessWidth >= 0 &&
    settings.toolAccessWidth <= 500 && typeof settings.showSweptEnvelope === "boolean";
}

function validEnvironmentZone(zone) {
  return zone && typeof zone === "object" &&
    typeof zone.id === "string" && zone.id.length > 0 && zone.id.length <= 100 &&
    typeof zone.name === "string" && zone.name.trim().length > 0 && zone.name.length <= 80 &&
    Object.prototype.hasOwnProperty.call(zoneTypeLabels, zone.type) &&
    ["x", "y", "z", "width", "height", "depth"].every((key) =>
      Number.isFinite(zone[key]) && Math.abs(zone[key]) <= 100000) &&
    zone.width > 0 && zone.height > 0 && zone.depth > 0 &&
    zone.width <= 100000 && zone.height <= 100000 && zone.depth <= 100000;
}

const assemblyOperationLabels = {
  install: "Установлення деталі",
  fasten: "Кріплення / монтаж",
  inspect: "Контроль операції",
};
const approachVectors = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  top: [0, 1, 0],
  bottom: [0, -1, 0],
};
const assemblyOperationDefaults = () => ({
  approach: "front",
  travel: 150,
  accessWidth: 100,
  accessHeight: 100,
});

function validAssemblyOperation(operation) {
  return operation && typeof operation === "object" &&
    typeof operation.id === "string" && operation.id.length > 0 && operation.id.length <= 100 &&
    typeof operation.name === "string" && operation.name.trim().length > 0 && operation.name.length <= 100 &&
    ["install", "fasten", "inspect"].includes(operation.kind) &&
    typeof operation.productId === "string" && operation.productId.length > 0 &&
    typeof operation.targetPartId === "string" && operation.targetPartId.length > 0 &&
    Object.prototype.hasOwnProperty.call(approachVectors, operation.approach) &&
    Number.isFinite(operation.travel) && operation.travel >= 0 && operation.travel <= 2000 &&
    Number.isFinite(operation.accessWidth) && operation.accessWidth > 0 && operation.accessWidth <= 1000 &&
    Number.isFinite(operation.accessHeight) && operation.accessHeight > 0 && operation.accessHeight <= 1000 &&
    Array.isArray(operation.dependsOn) && operation.dependsOn.length <= 500 &&
    operation.dependsOn.every((id) => typeof id === "string" && id.length > 0);
}

function validAssemblyPlan(plan) {
  if (!plan || typeof plan !== "object" || !Array.isArray(plan.operations) || plan.operations.length > 500) return false;
  const ids = new Set();
  for (const operation of plan.operations) {
    if (!validAssemblyOperation(operation) || ids.has(operation.id)) return false;
    ids.add(operation.id);
  }
  return plan.operations.every((operation) =>
    new Set(operation.dependsOn).size === operation.dependsOn.length &&
    !operation.dependsOn.includes(operation.id));
}

function operationTarget(operation) {
  const product = products.find((item) => item.id === operation.productId);
  if (!product || product.type !== "cabinet") return null;
  const part = findPartById(getProductParts(product), operation.targetPartId);
  return part ? { product, part, panelFrame: panelFrameForPart(part, product), box: boxForPart(part, product) } : null;
}

function operationZone(operation, target) {
  const localVector = approachVectors[operation.approach];
  const vector = cabinetLocalToWorldVector(target.product, localVector);
  const axis = localVector.findIndex((value) => value !== 0);
  if (operation.kind === "install") {
    const center = [...target.box.center];
    for (let component = 0; component < 3; component++) {
      center[component] += vector[component] * operation.travel / 2;
    }
    const size = [...target.box.size];
    size[axis] += operation.travel;
    return { center, size, axes: target.box.axes };
  }
  const size = axis === 0
    ? [operation.travel, operation.accessHeight, operation.accessWidth]
    : axis === 1
      ? [operation.accessWidth, operation.travel, operation.accessHeight]
      : [operation.accessWidth, operation.accessHeight, operation.travel];
  size[axis] = Math.max(operation.travel, 1);
  const center = [...target.box.center];
  for (let component = 0; component < 3; component++) {
    center[component] += vector[component] * (target.box.size[axis] / 2 + operation.travel / 2);
  }
  return { center, size, axes: target.box.axes };
}

function analyzeAssemblyPlan(plan = projectResources.assemblyPlan) {
  const issues = [];
  const operations = plan.operations;
  if (!operations.length) {
    return { issues: ["Інформація: граф операцій ще не створений."], order: [], ranks: new Map(), zones: [] };
  }
  const byId = new Map(operations.map((operation) => [operation.id, operation]));
  const incoming = new Map(operations.map((operation) => [operation.id, 0]));
  const outgoing = new Map(operations.map((operation) => [operation.id, []]));
  const indexById = new Map(operations.map((operation, index) => [operation.id, index]));

  for (const operation of operations) {
    for (const dependencyId of operation.dependsOn) {
      if (!byId.has(dependencyId)) {
        issues.push(`${operation.name}: не знайдена попередня операція ${dependencyId}.`);
        continue;
      }
      outgoing.get(dependencyId).push(operation.id);
      incoming.set(operation.id, incoming.get(operation.id) + 1);
    }
    if (!operationTarget(operation)) {
      issues.push(`${operation.name}: виріб або цільова деталь відсутні в проєкті.`);
    }
  }

  const ready = operations.filter((operation) => incoming.get(operation.id) === 0);
  const order = [];
  const ranks = new Map(ready.map((operation) => [operation.id, 0]));
  while (ready.length) {
    ready.sort((a, b) => indexById.get(a.id) - indexById.get(b.id));
    const operation = ready.shift();
    order.push(operation);
    for (const nextId of outgoing.get(operation.id)) {
      ranks.set(nextId, Math.max(ranks.get(nextId) || 0, (ranks.get(operation.id) || 0) + 1));
      incoming.set(nextId, incoming.get(nextId) - 1);
      if (incoming.get(nextId) === 0) ready.push(byId.get(nextId));
    }
  }
  if (order.length !== operations.length) {
    const cyclic = operations.filter((operation) => incoming.get(operation.id) > 0);
    issues.push(`Виявлено цикл залежностей: ${cyclic.map((operation) => operation.name).join(", ")}.`);
  }

  const installed = new Map();
  const zones = [];
  const environmentZones = projectResources.environmentZones.map((zone) => ({
    zone,
    box: { center: [zone.x, zone.y, zone.z], size: [zone.width, zone.height, zone.depth] },
  }));
  const sampledOrder = order.length === operations.length
    ? order
    : operations;
  for (const operation of sampledOrder) {
    const target = operationTarget(operation);
    if (!target) continue;
    const targetKey = `${target.product.id}:${target.part.id}`;
    const zone = operationZone(operation, target);
    zones.push({ operation, zone });
    const vector = cabinetLocalToWorldVector(target.product, approachVectors[operation.approach]);
    const dependenciesInstalled = operation.dependsOn.every((id) =>
      sampledOrder.findIndex((item) => item.id === id) < sampledOrder.indexOf(operation));
    if (!dependenciesInstalled) {
      issues.push(`${operation.name}: попередники не можуть бути завершені до цієї операції.`);
    }

    if (operation.kind === "install") {
      if (installed.has(targetKey)) {
        issues.push(`${operation.name}: деталь «${partLabel(target.part.name)}» уже встановлена іншою операцією.`);
        continue;
      }
      const step = Math.max(25, Math.min(50, Math.min(operation.accessWidth, operation.accessHeight) / 2));
      const ignoredFinalTravel = Math.min(operation.travel, Math.max(3, projectResources.collisionSettings.clearance));
      const checkedTravel = Math.max(0, operation.travel - ignoredFinalTravel);
      const count = operation.travel === 0 ? 1 : Math.max(1, Math.ceil(checkedTravel / step));
      for (const other of installed.values()) {
        if (!orientedBoxesIntersect(asOrientedBox(zone), asOrientedBox(other.box))) continue;
        for (let sample = 0; sample <= count; sample++) {
          const progress = count ? sample / count : 1;
          const remaining = checkedTravel * (1 - progress);
          const center = [...target.box.center];
          for (let component = 0; component < 3; component++) {
            center[component] += vector[component] * (ignoredFinalTravel + remaining);
          }
          const moving = asOrientedBox(target.box, 0, center);
          if (orientedBoxesIntersect(moving, asOrientedBox(other.box))) {
            issues.push(`${operation.name}: монтажний шлях перекритий уже встановленою деталлю «${partLabel(other.part.name)}».`);
            break;
          }
        }
      }
      for (const { zone: obstruction, box } of environmentZones) {
        if (obstruction.type === "service") continue;
        if (orientedBoxesIntersect(asOrientedBox(zone), asOrientedBox(box), projectResources.collisionSettings.clearance)) {
          issues.push(`${operation.name}: монтажна зона перетинає «${obstruction.name}» (${zoneTypeLabels[obstruction.type]}).`);
        }
      }
      installed.set(targetKey, target);
      continue;
    }

    if (!installed.has(targetKey)) {
      issues.push(`${operation.name}: цільова деталь «${partLabel(target.part.name)}» має бути встановлена раніше.`);
    }
    const accessBox = operationZone(operation, target);
    for (const [installedKey, other] of installed) {
      if (installedKey !== targetKey &&
          orientedBoxesIntersect(asOrientedBox(accessBox), asOrientedBox(other.box),
            projectResources.collisionSettings.clearance)) {
        issues.push(`${operation.name}: зона доступу до деталі перекрита «${partLabel(other.part.name)}».`);
      }
    }
    for (const { zone: obstruction, box } of environmentZones) {
      if (obstruction.type === "service") continue;
      if (orientedBoxesIntersect(asOrientedBox(accessBox), asOrientedBox(box), projectResources.collisionSettings.clearance)) {
        issues.push(`${operation.name}: монтажна зона перетинає «${obstruction.name}».`);
      }
    }
  }

  const installedByPlan = new Set(operations
    .filter((operation) => operation.kind === "install")
    .map((operation) => {
      const target = operationTarget(operation);
      return target ? `${target.product.id}:${target.part.id}` : null;
    }).filter(Boolean));
  for (const product of products) {
    for (const part of getProductParts(product)) {
      if (!installedByPlan.has(`${product.id}:${part.id}`)) {
        issues.push(`Інформація: деталь «${product.name} · ${partLabel(part.name)}» не включена в граф монтажу.`);
      }
    }
  }
  return { issues: [...new Set(issues)], order, ranks, zones };
}

function issueSet(issues) {
  return new Set(issues.filter((issue) => !issue.startsWith("Інформація:")));
}

function proposeConstructionChanges() {
  const proposals = [];
  const seen = new Set();
  const baselinePlanIssues = latestAssemblyAnalysis.issues;
  const baselineMotionIssues = latestCollisionIssues;
  const addProposal = (proposal, beforeIssues, afterIssues) => {
    const before = issueSet(beforeIssues);
    const after = issueSet(afterIssues);
    const resolved = [...before].filter((issue) => !after.has(issue));
    const introduced = [...after].filter((issue) => !before.has(issue));
    if (!resolved.length || introduced.length) return;
    const key = proposal.key;
    if (seen.has(key)) return;
    seen.add(key);
    proposals.push({
      ...proposal,
      resolved,
      remaining: [...after],
      score: resolved.length,
    });
  };

  const planErrors = [...issueSet(baselinePlanIssues)];
  if (planErrors.length && validAssemblyPlan(projectResources.assemblyPlan)) {
    const affectedOperations = projectResources.assemblyPlan.operations
      .filter((operation) => planErrors.some((issue) => issue.startsWith(`${operation.name}:`)))
      .slice(0, 4);
    for (const operation of affectedOperations) {
      for (const [approach, label] of [
        ["front", "спереду (+Z)"], ["back", "ззаду (-Z)"],
        ["left", "зліва (-X)"], ["right", "справа (+X)"],
        ["top", "зверху (+Y)"], ["bottom", "знизу (-Y)"],
      ]) {
        if (approach === operation.approach) continue;
        const plan = structuredClone(projectResources.assemblyPlan);
        const changed = plan.operations.find((candidate) => candidate.id === operation.id);
        changed.approach = approach;
        const result = analyzeAssemblyPlan(plan);
        addProposal({
          key: `approach:${operation.id}:${approach}`,
          title: `Змінити підхід до операції «${operation.name}»`,
          summary: `Поточний підхід: ${operation.approach}; варіант: ${label}.`,
          consequences: [
            `Монтажна зона та шлях руху будуть побудовані з нової сторони деталі.`,
            "Розміри деталей, матеріал і їхнє положення не зміняться.",
          ],
          plan,
          beforeIssues: baselinePlanIssues,
          afterIssues: result.issues,
        }, baselinePlanIssues, result.issues);
      }

      for (const ratio of [0.75, 0.5]) {
        const newTravel = Math.floor(operation.travel * ratio / 5) * 5;
        if (newTravel >= operation.travel || newTravel < 0) continue;
        const plan = structuredClone(projectResources.assemblyPlan);
        const changed = plan.operations.find((candidate) => candidate.id === operation.id);
        changed.travel = newTravel;
        const result = analyzeAssemblyPlan(plan);
        addProposal({
          key: `travel:${operation.id}:${newTravel}`,
          title: `Скоротити підхід для «${operation.name}»`,
          summary: `Довжина ходу: ${operation.travel} → ${newTravel} мм.`,
          consequences: [
            `Розрахункова монтажна зона зменшиться на ${operation.travel - newTravel} мм за напрямком підходу.`,
            "Перевірте, чи достатньо цього ходу для реального інструмента й установлення деталі.",
          ],
          plan,
          beforeIssues: baselinePlanIssues,
          afterIssues: result.issues,
        }, baselinePlanIssues, result.issues);
      }

      const blockingParts = getProductParts(products.find((item) => item.id === operation.productId) || {})
        .filter((part) => planErrors.some((issue) =>
          issue.startsWith(`${operation.name}: монтажний шлях перекритий уже встановленою деталлю «${partLabel(part.name)}».`)));
      for (const part of blockingParts) {
        const blocker = projectResources.assemblyPlan.operations.find((candidate) =>
          candidate.kind === "install" && candidate.productId === operation.productId &&
          candidate.targetPartId === part.id && candidate.id !== operation.id);
        if (!blocker) continue;
        const plan = structuredClone(projectResources.assemblyPlan);
        const targetOperation = plan.operations.find((candidate) => candidate.id === operation.id);
        const blockerOperation = plan.operations.find((candidate) => candidate.id === blocker.id);
        targetOperation.dependsOn = targetOperation.dependsOn.filter((id) => id !== blocker.id);
        blockerOperation.dependsOn = [...new Set([...blockerOperation.dependsOn, operation.id])];
        if (!validAssemblyPlan(plan)) continue;
        const result = analyzeAssemblyPlan(plan);
        addProposal({
          key: `order:${operation.id}:${blocker.id}`,
          title: `Установити «${operation.name}» раніше деталі «${partLabel(part.name)}»`,
          summary: `Змінити залежність: ${operation.name} → ${blocker.name}.`,
          consequences: [
            `Деталь «${partLabel(part.name)}» установлюватиметься після цільової деталі проблемної операції.`,
            "Габарити та матеріали не зміняться; повторно перевіряється весь порядок залежностей.",
          ],
          plan,
          beforeIssues: baselinePlanIssues,
          afterIssues: result.issues,
        }, baselinePlanIssues, result.issues);
      }
    }
  }

  const motionIssuePattern = /траектория движения|траектория пересекает|конфликт движения/i;
  const hasMotionIssues = baselineMotionIssues.some((issue) => motionIssuePattern.test(issue));
  if (hasMotionIssues) {
    const originalSettings = projectResources.collisionSettings;
    const originalLatestIssues = latestCollisionIssues;
    const originalHighlights = highlightedEnvironmentZoneIds;
    const motionOptions = [
      ...(originalSettings.doorOpenAngle > 30
        ? [{ key: "doorOpenAngle", value: Math.max(30, originalSettings.doorOpenAngle - 15), label: "Зменшити кут відкривання фасаду" }]
        : []),
      ...(originalSettings.drawerExtension > 50
        ? [{ key: "drawerExtension", value: Math.max(50, originalSettings.drawerExtension - 50), label: "Зменшити висування шухляди" }]
        : []),
    ];
    for (const option of motionOptions) {
      projectResources.collisionSettings = { ...originalSettings, [option.key]: option.value };
      const candidateMotionIssues = validateMotionAndZones();
      const candidateAllIssues = [...baselinePlanIssues, ...candidateMotionIssues];
      addProposal({
        key: `motion:${option.key}:${option.value}`,
        title: option.label,
        summary: `${option.key === "doorOpenAngle" ? "Кут відкривання" : "Хід шухляди"}: ${originalSettings[option.key]} → ${option.value}${option.key === "doorOpenAngle" ? "°" : " мм"}.`,
        consequences: [
          option.key === "doorOpenAngle"
            ? `Фасад відкриватиметься на ${originalSettings.doorOpenAngle - option.value}° менше.`
            : `Шухляда висуватиметься на ${originalSettings.drawerExtension - option.value} мм менше.`,
          "Габарити корпуса та специфікація деталей не зміняться; вільний проріз стане меншим.",
        ],
        collisionSettings: { ...projectResources.collisionSettings },
        beforeIssues: [...baselinePlanIssues, ...baselineMotionIssues],
        afterIssues: candidateAllIssues,
      }, [...baselinePlanIssues, ...baselineMotionIssues], candidateAllIssues);
    }
    projectResources.collisionSettings = originalSettings;
    latestCollisionIssues = originalLatestIssues;
    highlightedEnvironmentZoneIds = originalHighlights;
  }

  return proposals.sort((a, b) => b.score - a.score).slice(0, 6);
}

function checkMotionAndZones() {
  const issues = [];
  const settings = projectResources.collisionSettings;
  const zones = projectResources.environmentZones;
  const zoneBoxes = zones.map((zone) => ({
    zone,
    box: { center: [zone.x, zone.y, zone.z], size: [zone.width, zone.height, zone.depth] },
  }));
  const motions = products.flatMap((product) => getMotionAssemblies(product)
    .map((motion) => ({ product, motion })));
  const movingPartKeys = new Set(motions.flatMap(({ product, motion }) =>
    motion.parts.map(({ part }) => `${product.id}:${part.id}`)));
  const fixedParts = products.flatMap((product) => getProductParts(product)
    .filter((part) => !movingPartKeys.has(`${product.id}:${part.id}`))
    .map((part) => ({ product, part, box: boxForPart(part, product) })));
  const motionHits = new Set();
  const fixedBounds = fixedParts.map((fixed) => ({ fixed, half: worldHalfExtents(fixed.box) }));
  const endPoses = motions.map((item) => {
    const endpoints = [0, 1].map((progress) =>
      item.motion.parts.map((entry) => motionPose(item.motion, entry, progress, settings)));
    return { item, boxes: item.motion.parts.flatMap((entry, index) => [
      { productId: item.product.id, kind: item.motion.kind, internal: item.motion.internal, open: false,
        label: `${item.product.name} · ${partLabel(entry.part.name)} (закрито)`, box: endpoints[0][index] },
      { productId: item.product.id, kind: item.motion.kind, internal: item.motion.internal, open: true,
        label: `${item.product.name} · ${partLabel(entry.part.name)} (відкрито)`, box: endpoints[1][index] },
    ]) };
  });
  const highlighted = new Set();

  for (const { product, part, box } of fixedParts) {
    for (const { zone, box: zoneBox } of zoneBoxes) {
      if (!orientedBoxesIntersect(asOrientedBox(box), asOrientedBox(zoneBox), settings.clearance)) continue;
      highlighted.add(zone.id);
      issues.push(`${product.name} · ${partLabel(part.name)}: перетин із зоною «${zone.name}» (${zoneTypeLabels[zone.type]}); зазор ${settings.clearance} мм.`);
    }
  }

  for (const current of motions) {
    const samples = motionSamples(current.motion, settings);
    const poses = samples.map((progress) =>
      current.motion.parts.map((entry) => motionPose(current.motion, entry, progress, settings)));
    // Only objects within reach of the whole movement are tested pose by pose; order is unchanged.
    const swept = enclosingBounds(poses.flat());
    const reachable = (box, half) => !farApart(swept.center, swept.half, box.center, half, settings.clearance);
    const nearFixed = fixedBounds.filter(({ fixed, half }) => reachable(fixed.box, half)).map(({ fixed }) => fixed);
    const otherMovingParts = endPoses
      .filter(({ item }) => item.motion.id !== current.motion.id)
      .flatMap(({ boxes }) => boxes)
      // An internal drawer never moves against its own closed doors, nor do they swing while it is out.
      .filter((other) => !(other.productId === current.product.id && (
        (current.motion.internal && other.kind === "door" && !other.open) ||
        (current.motion.kind === "door" && other.internal && other.open))))
      .filter(({ box }) => reachable(box, worldHalfExtents(box)));
    for (const sample of poses) {
      for (const movingBox of sample) {
        for (const fixed of nearFixed) {
          const pairClearance = fixed.product.id === current.product.id ? 0 : settings.clearance;
          if (!orientedBoxesIntersect(movingBox, asOrientedBox(fixed.box), pairClearance)) continue;
          const key = `${current.motion.id}:${fixed.product.id}:${fixed.part.id}`;
          if (!motionHits.has(key)) {
            motionHits.add(key);
            issues.push(`${current.motion.name}: траєкторія руху перетинає ${fixed.product.name} · ${partLabel(fixed.part.name)} (зазор ${settings.clearance} мм).`);
          }
        }
        for (const { zone, box } of zoneBoxes) {
          if (!orientedBoxesIntersect(movingBox, asOrientedBox(box), settings.clearance)) continue;
          const key = `${current.motion.id}:zone:${zone.id}`;
          if (!motionHits.has(key)) {
            motionHits.add(key);
            highlighted.add(zone.id);
            issues.push(`${current.motion.name}: траєкторія перетинає зону «${zone.name}» (${zoneTypeLabels[zone.type]}).`);
          }
        }
        for (const other of otherMovingParts) {
          // Internal facade gaps are designed into the cabinet; retain clearance between cabinets.
          const pairClearance = other.productId === current.product.id ? 0 : settings.clearance;
          if (!orientedBoxesIntersect(movingBox, other.box, pairClearance)) continue;
          const key = `${current.motion.id}:${other.label}`;
          if (!motionHits.has(key)) {
            motionHits.add(key);
            issues.push(`${current.motion.name}: можливий конфлікт руху з ${other.label}.`);
          }
        }
      }
    }
  }

  if (settings.toolAccessDepth > 0 && settings.toolAccessWidth > 0) {
    let accessChecks = 0;
    for (const product of products) {
      for (const connection of product.connections || []) {
        const layout = connectionPositions(product, connection);
        if (layout.error) continue;
        const targets = new Set([layout.partA.id, layout.partB.id]);
        for (const entry of layout.entries) {
          accessChecks++;
          const corridor = toolAccessCorridor(product, layout, entry, settings);
          for (const fixed of fixedParts) {
            if (fixed.product.id === product.id && targets.has(fixed.part.id)) continue;
            if (orientedBoxesIntersect(asOrientedBox(corridor), asOrientedBox(fixed.box), settings.clearance)) {
              issues.push(`${product.name} · ${connection.name || "кріплення"}: зона доступу інструмента до кріплення може бути перекрита деталлю «${fixed.part.name}».`);
            }
          }
          for (const { zone, box } of zoneBoxes) {
            if (!orientedBoxesIntersect(asOrientedBox(corridor), asOrientedBox(box), settings.clearance)) continue;
            highlighted.add(zone.id);
            issues.push(`${product.name} · ${connection.name || "кріплення"}: зона доступу інструмента перетинається з «${zone.name}».`);
          }
        }
      }
    }
    if (!accessChecks) {
      issues.push("Інформація: немає розрахованих з’єднань для перевірки доступу до кріплення.");
    }
  }

  return { issues: [...new Set(issues)], highlighted };
}

function validateMotionAndZones() {
  const result = checkMotionAndZones();
  highlightedEnvironmentZoneIds = result.highlighted;
  latestCollisionIssues = result.issues;
  return latestCollisionIssues;
}

function validateProject(analysis = latestAssemblyAnalysis, collision = undefined) {
  const issues = [];
  for (const product of products) {
    if (product.type === "cabinet" && !validCabinet(product.parameters)) {
      issues.push(`${product.name}: перевірте розміри та кількість елементів.`);
    }
    if (product.type === "cabinet" && !validCabinetPlacement(product)) {
      issues.push(`${product.name}: неприпустимі координати або поворот корпуса.`);
    }
    if (product.type !== "cabinet") continue;
    const connectedHardware = new Set((product.connections || [])
      .flatMap((connection) => connection.componentIds || []));
    if (((product.rotationY || 0) !== 0 || (product.y || 0) !== 0) &&
        (product.hardwareComponents || []).some((component) =>
          component.installationPoint?.kind === "part-reference" && !connectedHardware.has(component.id))) {
      issues.push(`${product.name}: у частини фурнітури збережено лише текстове місце встановлення; геометрія та орієнтація компонента не задані й не перетворюються.`);
    }
    const p = product.parameters;
    issues.push(...drawerLayoutIssues(product));
    const generated = generatedParts(product).map((part) => ({ part, box: partBox(part, product) }));
    const worldBoxes = [
      ...generated.map(({ box }) => box),
      ...product.customParts.map((part) => panelBox(part, product)),
    ];
    if (worldBoxes.some(boxBelowFloor)) {
      issues.push(`${product.name}: корпус або деталь знаходиться нижче рівня підлоги (Y=0).`);
    }
    for (const detail of product.customParts) {
      if (
        ![detail.length, detail.width, detail.thickness, detail.x, detail.y, detail.z].every(Number.isFinite) ||
        detail.length <= 0 || detail.width <= 0 || detail.thickness <= 0 ||
        detail.length > p.width || detail.width > p.depth || detail.thickness > p.height
      ) {
        issues.push(`${detail.name}: неприпустимий розмір деталі.`);
        continue;
      }
      const box = panelBox(detail, product);
      if (
        Math.abs(detail.x) + detail.length / 2 > p.width / 2 ||
        detail.y - detail.thickness / 2 < 0 ||
        detail.y + detail.thickness / 2 > p.height ||
        Math.abs(detail.z) + detail.width / 2 > p.depth / 2
      ) issues.push(`${detail.name}: деталь виходить за габарити виробу.`);
      if (generated.some(({ box: part }) => overlaps(box, part))) {
        issues.push(`${detail.name}: можливий перетин із базовими деталями (допуск 2 мм).`);
      }
    }
    for (let i = 0; i < product.customParts.length; i++) {
      for (let j = i + 1; j < product.customParts.length; j++) {
        if (overlaps(panelBox(product.customParts[i], product), panelBox(product.customParts[j], product))) {
          issues.push(`${product.customParts[i].name} і ${product.customParts[j].name}: деталі перетинаються.`);
        }
      }
    }
    for (const connection of product.connections || []) {
      const joint = connectionPositions(product, connection);
      if (joint.error) issues.push(`${connection.name || "З’єднання"}: ${joint.error}`);
    }
  }
  const cabinets = products.filter((item) => item.type === "cabinet" && validCabinet(item.parameters));
  for (let i = 0; i < cabinets.length; i++) {
    for (let j = i + 1; j < cabinets.length; j++) {
      const a = cabinets[i], b = cabinets[j];
      if (cabinetModulesOverlap(a, b)) {
        issues.push(`${a.name} і ${b.name}: габарити виробів перетинаються.`);
      }
    }
  }
  issues.push(...projectSheetFitIssues().issues);
  issues.push(...materialThicknessIssues(products.flatMap((product) =>
    getProductParts(product).map((part) => ({ product, part })))));
  const motion = collision ? collision.issues : validateMotionAndZones();
  issues.push(...motion.filter((issue) => !issue.startsWith("Інформація:")));
  issues.push(...analysis.issues.filter((issue) => !issue.startsWith("Інформація:")));
  return [...new Set(issues)];
}

function displayGeometryIssues(issues) {
  const message = byId("assembly-message");
  message.className = issues.length ? "error" : "valid";
  message.textContent = issues.length
    ? `Перевірка виявила ${issues.length} зауважень:\n${issues.slice(0, 5).join("\n")}${issues.length > 5 ? "\n…" : ""}`
    : "Перевірку габаритів і перетинів пройдено. Це попередня геометрична перевірка, а не виробничий допуск.";
  const report = byId("collision-report");
  if (report) {
    const findings = latestCollisionIssues;
    const warnings = findings.filter((item) => !item.startsWith("Інформація:"));
    const information = findings.filter((item) => item.startsWith("Інформація:"));
    report.className = warnings.length ? "error" : "valid";
    report.textContent = warnings.length
      ? `Результат розширеної перевірки: ${warnings.length} зауважень.\n${warnings.slice(0, 30).map((item) => `• ${item}`).join("\n")}${warnings.length > 30 ? "\n… показані перші 30" : ""}\n\nПеревірка ґрунтується на прямокутних об’ємах і дискретних кроках; це не підтвердження виробничої придатності.`
      : `Перешкод на перевірених траєкторіях не виявлено. Результат попередній; перевірте реальні зазори та дані фурнітури.${information.length ? `\n${information.join("\n")}` : ""}`;
  }
}

function disposeGroup(group) {
  const geometries = new Set();
  const materials = new Set();
  while (group.children.length) {
    const object = group.children[0];
    group.remove(object);
    object.traverse((child) => {
      if (child.geometry) geometries.add(child.geometry);
      for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
        if (material) materials.add(material);
      }
    });
  }
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}

function disposeModel() {
  disposeGroup(modelGroup);
}

function addBox(box, color, selection, key, previewOutline = false, shape) {
  const [width, height, depth] = box.size.map(value => value / 1000);
  const geometry = shape === "cup"
    ? new THREE.CylinderGeometry(width / 2, width / 2, depth, 24).rotateX(Math.PI / 2)
    : new THREE.BoxGeometry(width, height, depth);
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.73, transparent: color === 0x9eaaad, opacity: color === 0x9eaaad ? 0.82 : 1 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...box.center.map((value) => value / 1000));
  const axes = box.axes || identityAxes;
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(...axes[0]),
    new THREE.Vector3(...axes[1]),
    new THREE.Vector3(...axes[2]),
  ));
  mesh.userData.selection = selection;
  mesh.userData.key = key;
  mesh.userData.xrayRole = selection.xrayRole || "cabinet";
  modelGroup.add(mesh);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry),
    new THREE.LineBasicMaterial({
      color: previewOutline ? color : 0x26313b, transparent: true,
      opacity: previewOutline ? 0.95 : 0.58, depthTest: !previewOutline,
    }),
  );
  edges.position.copy(mesh.position);
  edges.quaternion.copy(mesh.quaternion);
  edges.userData.xrayRole = selection.xrayRole || "cabinet";
  if (previewOutline) edges.renderOrder = 2;
  modelGroup.add(edges);
}

function getHingeInstallation(product, parts = generatedParts(product)) {
  return calculateHingeInstallation(product, parts, panel => partLocalBox(panel, product).center);
}

function getAventosInstallation(product, parts = generatedParts(product), checkOther = true) {
  const options = product.parameters.constructionOptions;
  if (!options?.aventos) return null;
  const existing = checkOther && options.shelfSupports ? getShelfInstallation(product, parts, []).operations : [];
  return calculateAventosInstallation(product, parts, part => partLocalBox(part, product).center, existing);
}

function aventosParameters(product, setup, doors) {
  const { hinges, hardware, ...options } = product.parameters.constructionOptions || {};
  const { lifts, ...otherHardware } = hardware || {};
  return { ...product.parameters, doors, constructionOptions:{ ...options, hardware:otherHardware, aventos:setup } };
}

function applyAventos(product, setup) {
  const plan = planAventos(product.parameters, setup);
  if (plan.errors.length) throw new Error(plan.errors.join(" "));
  const oldFronts = generatedParts(product).filter(part => part.orientation === "front" && /^Фасад \d+$/.test(part.name));
  editProduct(product.id, target => {
    target.parameters = aventosParameters(target, { ...setup, mode:"derive" }, plan.fronts.length);
    for (const part of oldFronts) delete target.overrides[part.id];
  }, refuseByThrowing);
  selectItem(product.id);
}

function mountAventosPlanner(host) {
  const panel = document.createElement("details");
  panel.className = "aventos-planner";
  const title = document.createElement("summary");
  title.textContent = "Розрахунок фасадів Blum AVENTOS";
  const body = document.createElement("div");
  panel.append(title, body);
  host.append(panel);
  panel.addEventListener("toggle", () => { if (panel.open) renderAventosPlanner(body); });
  const parent = host.closest("details");
  parent?.addEventListener("toggle", event => {
    if (event.target === parent && parent.open && panel.open) renderAventosPlanner(body);
  });
  return panel;
}

function renderAventosPlanner(body, productId = selectedProduct()?.id) {
  body.replaceChildren();
  const cabinets = products.filter(product => panelIdentityEligible(product));
  const product = cabinets.find(item => item.id === productId);
  const cabinet = createSelect("Верхній корпус", "cabinet", product?.id || "", [
    ["","Оберіть корпус або секцію"], ...cabinets.map(item => [item.id,item.name]),
  ]);
  cabinet.addEventListener("change", () => renderAventosPlanner(body, cabinet.firstElementChild.value));
  body.append(cabinet);
  if (!product) return;
  const p = product.parameters;
  const saved = p.constructionOptions?.aventos;
  const dims = document.createElement("p");
  dims.textContent = `Корпус зовні ${p.width} × ${p.height} × ${p.depth} мм. Проріз ${p.width-2*p.thickness} × ${p.height-2*p.thickness} мм. Панелі ${p.thickness} мм. Фасад: ${materialLabel(p.color)}. Маси вводяться вручну.`;
  const form = document.createElement("form");
  form.className = "aventos-fields";
  const fields = [
    ["left","Зазор ліворуч, мм",3], ["right","Зазор праворуч, мм",3], ["top","Зазор зверху, мм",3],
    ["bottom","Зазор знизу, мм",3], ["middle","Між стулками, мм",3], ["faceThickness","Товщина фасаду, мм",p.thickness],
    ["upperHeight","Висота верхньої стулки (порожньо — порівну), мм"], ["upperMass","Маса верхнього або цільного фасаду без ручки, кг",0],
    ["lowerMass","Маса нижньої стулки без ручки, кг",0], ["handleMass","Маса ручки, кг",0],
    ["hingeInset","Відступ осі чашки від бічної крайки за проєктом, мм"],
    ["ceiling","До стелі над корпусом, мм"], ["cornice","Виступ карниза чи кришки, мм"], ["neighbour","До стіни або сусіднього фасаду, мм"],
    ["existingWidth","Наявна ширина фасаду, мм"], ["existingHeight","Наявна висота верхнього або цільного фасаду, мм"],
    ["existingLowerHeight","Наявна висота нижнього фасаду, мм"],
  ];
  const series = createSelect("Серія й покоління", "series", saved?.series || "hkTop",
    Object.entries(aventosSeries).map(([id,item]) => [id, `${item.name} · ${item.generation}`]));
  const mode = createSelect("Режим", "mode", "derive", [["derive","Розрахувати розміри"],["check","Перевірити наявні фасади"]]);
  const mounting = createSelect("Тип монтажу", "mounting", saved?.mounting || "overlay", [["overlay","Накладний"],["inset","Вкладний"]]);
  const frontParts = generatedParts(product).filter(part => part.orientation === "front" && /^Фасад \d+$/.test(part.name));
  const initial = { existingWidth:frontParts[0]?.width, existingHeight:frontParts[0]?.length, existingLowerHeight:frontParts[1]?.length };
  form.append(series, mode, mounting, ...fields.map(([id,label,value]) =>
    createField(label,id,saved?.[id] ?? initial[id] ?? value ?? "",{min:0})));
  const result = document.createElement("div");
  const status = document.createElement("p");
  status.className = "error";
  status.setAttribute("role","alert");
  const redraw = () => {
    result.replaceChildren();
    status.textContent = "";
    const data = new FormData(form);
    const setup = Object.fromEntries(fields.map(([key]) => [key, data.get(key) === "" ? null : Number(data.get(key))]));
    Object.assign(setup, {series:data.get("series"),mode:data.get("mode"),mounting:data.get("mounting")});
    for (const key of ["middle","upperHeight","lowerMass","hingeInset","existingLowerHeight"]) {
      form.elements.namedItem(key).parentElement.hidden = setup.series !== "hfTop" || key === "existingLowerHeight" && setup.mode !== "check";
    }
    for (const key of ["existingWidth","existingHeight"]) form.elements.namedItem(key).parentElement.hidden = setup.mode !== "check";
    const plan = planAventos(product.parameters, setup);
    const section = (name, lines) => {
      const field = document.createElement("fieldset");
      const label = document.createElement("legend");
      label.textContent = name;
      field.append(label);
      for (const line of lines) {
        const row = document.createElement("p");
        row.textContent = line;
        field.append(row);
      }
      result.append(field);
      return field;
    };
    const fmt = number => Number.isFinite(number) ? +number.toFixed(2) : "—";
    const dimensions = section("Розміри фасадів", plan.fronts.map(front =>
      `${front.role}: ${fmt(front.width)} × ${fmt(front.height)} × ${front.thickness} мм · ${front.mass} кг без ручки`));
    if (plan.fronts.length && plan.fronts.every(front => front.width > 0 && front.height > 0)) {
      const elevation = document.createElement("div");
      elevation.className = "aventos-elevation";
      elevation.setAttribute("role","img");
      elevation.setAttribute("aria-label","Попередній вигляд фасадів у закритому положенні");
      elevation.style.aspectRatio = `${p.width} / ${p.height}`;
      for (const front of plan.fronts) {
        const face = document.createElement("span");
        face.title = front.role;
        Object.assign(face.style,{left:`${(front.x-front.width/2)/p.width*100}%`,
          bottom:`${(front.y-front.height/2)/p.height*100}%`,
          width:`${front.width/p.width*100}%`,height:`${front.height/p.height*100}%`});
        elevation.append(face);
      }
      dimensions.append(elevation);
    }
    section("Зазори та відкривання", [
      ...(plan.gaps || []).map(gap => `${gap.label}: проєкт ${gap.value} мм${gap.min == null ? "" : `, мінімум ${gap.min} мм`}`),
      ...(plan.overlay ? [`Накладання від крайок прорізу: ліве ${plan.overlay.left}, праве ${plan.overlay.right}, верхнє ${plan.overlay.top}, нижнє ${plan.overlay.bottom} мм.`] : []),
      ...(plan.movement ? [`Рух не перевірено. Потрібно над корпусом ${fmt(plan.minAbove)} мм. ${plan.movement.join(" ")}`] : []),
    ]);
    const kit = section("Комплект фурнітури", [
      ...(plan.factor == null ? [] : [`LF = ${fmt(plan.factorHeight)} мм × ${fmt(plan.factorMass)} кг = ${fmt(plan.factor)}${plan.match ? ` · діапазон ${plan.match[0]}–${plan.match[1]}` : ""}.`,
        plan.folded ? "Маса обох стулок + одна маса ручки. Для нерівних стулок TKH = 2 × висота верхньої + зазори." : "Маса фасаду + дві маси ручки. Висота — зовнішня KH."]),
      ...plan.kit.map(item => `${item.article} · ${item.label} · ${item.quantity}`),
      ...plan.errors,
    ]);
    const source = document.createElement("a");
    source.href = plan.series.source?.url || plan.series.url;
    source.target = "_blank";
    source.rel = "noopener";
    source.textContent = "Документація Blum ↗";
    kit.append(source);
    const applied = selectedProduct()?.id === product.id && saved && fields.every(([key]) => key.startsWith("existing") || (saved[key] ?? null) === setup[key])
      && saved.series === setup.series && saved.mounting === setup.mounting && setup.mode === "derive";
    const draft = { ...product, overrides:{}, parameters:aventosParameters(product, setup, plan.fronts.length) };
    const drilling = plan.errors.length ? null : getAventosInstallation(applied ? product : draft);
    const title = section("Присадка", []);
    const map = document.createElement("details");
    const mapLabel = document.createElement("summary");
    mapLabel.textContent = "Показати присадку";
    map.append(mapLabel);
    title.append(map);
    for (const op of drilling?.unverified || []) {
      const row = document.createElement("p");
      row.textContent = `${op.article || ""}${op.x == null ? "" : ` X ${fmt(op.x)}, Y ${fmt(op.y)} · `}${op.reason}`;
      map.append(row);
    }
    for (const op of drilling?.operations || []) {
      const name = generatedParts(applied ? product : draft).find(part => part.id === op.partId)?.name || op.partId;
      const button = shelfButton(`${partLabel(name)} · ${op.face} · X ${fmt(op.x)}, Y ${fmt(op.y)} · Ø${op.diameter} × ${op.depth} мм · U/V/N ${op.local.map(fmt).join("/")} · вісь ${op.axis.join("/")}${op.reason ? ` · ${op.reason}` : ""}`, () => {
        enableXray?.();
        focusedDrilling = { productId:product.id, partId:op.partId, id:op.id };
        selectItem(product.id, op.partId);
      });
      button.disabled = !applied;
      map.append(button);
    }
    const apply = shelfButton("Застосувати до фасадів", () => {
      try { applyAventos(product, setup); renderAventosPlanner(body, product.id); }
      catch (error) { status.textContent = error.message; }
    });
    apply.disabled = plan.errors.length > 0;
    result.append(apply);
  };
  form.addEventListener("input", redraw);
  form.addEventListener("submit", event => event.preventDefault());
  body.append(dims, form, result, status);
  redraw();
}

function addAventosPreview(product, parts) {
  const result = getAventosInstallation(product, parts);
  if (!result) return;
  for (const op of result.operations) {
    const [dx,,dz] = op.direction;
    const box = {
      center: op.point.map((value, i) => value + op.direction[i] * op.depth / 2),
      size: [op.diameter,op.diameter,op.depth], axes: [[dz,0,-dx],[0,1,0],op.direction],
    };
    addBox(transformCabinetBox(box, product), op.reason ? 0xff6945 : 0x4fe6b5,
      {productId:product.id, partId:op.partId, xrayRole:"holes"}, `aventos:${op.id}`, false, "cup");
    if (focusedDrilling?.id === op.id && focusedDrilling.productId === product.id && selected.partId === op.partId) {
      addDrillingFocus(transformCabinetBox({ ...box, size:[14,14,op.depth+2] }, product));
    }
  }
}
function getShelfInstallation(product, parts = generatedParts(product), existing) {
  const options = product.parameters.constructionOptions;
  const prior = existing ?? (options?.shelfSupports && options?.hinges?.installation
    ? getHingeInstallation(product, parts).operations : options?.shelfSupports && options?.aventos
      ? getAventosInstallation(product, parts, false).operations : []);
  return calculateShelfInstallation(product, parts, part => partLocalBox(part, product).center, prior);
}

function getWallShelfInstallation(product, parts = generatedParts(product)) {
  const part = parts[0];
  return product.parameters.constructionOptions?.wallShelf && part
    ? calculateWallShelf(product, part, partLocalBox(part, product).center) : null;
}

function addWallShelfPreview(product, parts) {
  const result = getWallShelfInstallation(product, parts);
  if (!result) return;
  const { width, depth, thickness } = product.parameters;
  const concealed = result.setup.kind === "concealed";
  for (const [index, u] of result.holders.entries()) {
    const arm = concealed ? 100 : depth === 300 ? 220 : 180;
    const holder = {
      center: [u - width / 2, concealed ? thickness / 2 : -10, -depth / 2 + arm / 2],
      size: [concealed ? 10 : 30, concealed ? 10 : 20, arm],
    };
    addBox(transformCabinetBox(holder, product), 0x9ca5ac,
      { productId: product.id, partId: parts[0].id, xrayRole: "hardware" }, `wall-holder:${product.id}:${index}`, false);
    if (!concealed) {
      const vertical = depth === 300 ? 180 : 220;
      addBox(transformCabinetBox({ center: [u - width / 2, -vertical / 2, -depth / 2 + 10],
        size: [30, vertical, 20] }, product), 0x9ca5ac,
      { productId: product.id, partId: parts[0].id, xrayRole: "hardware" }, `wall-bracket:${product.id}:${index}`, false);
    }
  }
  for (const op of result.operations) {
    const routing = op.type === "routing";
    const box = {
      center: op.point.map((value, i) => value + op.direction[i] * op.depth / 2),
      size: [op.diameter || op.length, op.diameter || op.height, op.depth],
      axes: [[1, 0, 0], op.direction[1] ? [0, 0, -1] : [0, 1, 0], op.direction],
    };
    addBox(transformCabinetBox(box, product), 0x4fe6b5,
      { productId: product.id, partId: op.partId, xrayRole: "holes" }, `wall-operation:${op.id}`, false, routing ? undefined : "cup");
    if (focusedDrilling?.productId === product.id && selected.partId === op.partId && focusedDrilling.id === op.id) {
      addDrillingFocus(transformCabinetBox({ ...box, size: [14, 14, op.depth + 2] }, product));
    }
  }
}
function addShelfHardwarePreview(product, parts) {
  if (!product.parameters.constructionOptions?.shelfSupports) return;
  const { operations, reused } = getShelfInstallation(product, parts);
  for (const op of [...operations, ...reused]) {
    const [sign] = op.direction;
    const selectedHole = focusedDrilling?.productId === product.id && selected.partId === op.partId && focusedDrilling.id === op.id;
    const box = {
      center: [op.point[0] + sign * op.depth / 2, op.point[1], op.point[2]],
      size: [op.diameter, op.diameter, op.depth],
      axes: [[0, 0, -sign], [0, 1, 0], op.direction],
    };
    if (!op.reused) addBox(transformCabinetBox(box, product), op.reason ? 0xff6945 : 0x4fe6b5,
      { productId: product.id, partId: op.partId, xrayRole: "holes" }, `shelf-hole:${op.id}`, false, "cup");
    if (!op.reason) {
      const holder = {
        center: [op.point[0] - sign * shelfSupport.seatReach / 2, op.point[1] + shelfSupport.seatAboveAxis - 0.5, op.point[2]],
        size: [shelfSupport.seatReach, 1, 9],
      };
      addBox(transformCabinetBox(holder, product), 0xc3ccd4,
        { productId: product.id, partId: op.partId, xrayRole: "hardware" }, `shelf-holder:${op.id}`, false);
    }
    if (selectedHole) addDrillingFocus(transformCabinetBox({ ...box, size: [14, 14, op.depth + 2] }, product));
  }
}

function referenceHingeParameters(product) {
  const hinges = assignReferenceHinges(product, (parameters) => generatedParts({ ...product, parameters }),
    (panel) => partLocalBox(panel, product).center);
  const parameters = { ...product.parameters, constructionOptions: { ...product.parameters.constructionOptions, hinges } };
  const result = getHingeInstallation({ ...product, parameters });
  if (result.reason) throw new Error(result.reason);
  return parameters;
}

// Drawn over everything else, so that a hole behind a closed door or inside the carcass stays visible.
function addDrillingFocus(box) {
  const geometry = new THREE.CylinderGeometry(box.size[0] / 2000, box.size[0] / 2000, box.size[2] / 1000, 32).rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0xff4d2e, transparent: true, opacity: 0.9, depthTest: false }));
  mesh.position.set(...box.center.map((value) => value / 1000));
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(...box.axes.map((axis) => new THREE.Vector3(...axis))));
  mesh.renderOrder = 10;
  mesh.userData = { selection: {}, key: "drilling-focus", xrayRole: "drillingFocus" };
  modelGroup.add(mesh);
  // A pilot hole is a few pixels at most: a mark of constant screen size shows where it is.
  const mark = new THREE.Points(new THREE.BufferGeometry().setFromPoints([mesh.position.clone()]),
    // Opacity below 1 keeps it in the transparent pass, so X-Ray walls are not blended over it.
    new THREE.PointsMaterial({ color: 0xff4d2e, size: 14, sizeAttenuation: false, depthTest: false, transparent: true, opacity: 0.97 }));
  mark.renderOrder = 11;
  mark.raycast = () => {};
  mark.userData = { selection: {}, key: "drilling-focus-mark", xrayRole: "drillingFocus" };
  modelGroup.add(mark);
}

function addFacadeHardwarePreview(product, parts) {
  const options = product.parameters.constructionOptions;
  if (options?.aventos) return;
  if (!options?.hinges && !options?.hardware?.lifts) return;
  const doors = parts.filter(part => part.orientation === "front" && /^Фасад \d+$/.test(part.name));
  const targets = doors.map((part, index) => ({
    ...partLocalBox(part, product),
    id: part.id,
    hingeSide: doors.length === 1 ? projectResources.collisionSettings.singleDoorHinge : index === 0 ? "left" : "right",
  }));
  const installation = getHingeInstallation(product, parts);
  const previews = facadeHardwarePreview(targets, {
    // Assigned hinges are drawn from the calculation only: a refused facade gets no stand-in hinges.
    hinges: options.hinges?.installation ? undefined : options.hinges, lifts: options.hardware?.lifts,
  }, product.parameters);
  for (const instance of installation.instances) {
    const door = parts.find(part => part.id === instance.doorId);
    previews.push({ key: instance.id, kind: "hinges", partId: instance.doorId, detailed: true,
      boxes: detailedHinge({ ...partLocalBox(door, product), hingeSide: instance.hingeSide },
        product.parameters, instance.cup[1], instance) });
  }
  for (const { key, kind, partId, boxes, detailed } of previews) {
    const color = detailed ? (kind === "hinges" ? 0xc3ccd4 : 0x9ca5ac) : (kind === "hinges" ? 0xffc15d : 0x53e0ca);
    for (const [index, box] of boxes.entries()) {
      addBox(transformCabinetBox(box, product), color, { productId: product.id, partId, xrayRole: "hardware" },
        `${product.id}:hardware-preview:${key}:${index}`, selected.productId === product.id, box.shape);
    }
  }
  for (const [index, op] of installation.operations.entries()) {
    const [dx, , dz] = op.direction;
    const box = {
      center: op.point.map((value, axis) => value + op.direction[axis] * op.depth / 2),
      size: [op.diameter, op.diameter, op.depth],
      axes: [[dz, 0, -dx], [0, 1, 0], op.direction],
    };
    addBox(transformCabinetBox(box, product), 0x4fe6b5,
      { productId: product.id, partId: op.partId, xrayRole: "holes" },
      `${product.id}:hinge-drilling:${index}`, false, "cup");
  }
  if (typeof focusedDrilling !== "undefined" && focusedDrilling?.productId === product.id &&
      selected.productId === product.id && selected.partId === focusedDrilling.partId) {
    const op = installation.operations.find(item => item.id === focusedDrilling.id);
    if (op) addDrillingFocus(transformCabinetBox({
      center: op.point.map((value, axis) => value + op.direction[axis] * op.depth / 2),
      size: [Math.max(op.diameter, 14), Math.max(op.diameter, 14), op.depth + 2],
      axes: [[op.direction[2], 0, -op.direction[0]], [0, 1, 0], op.direction],
    }, product));
  }
}

// The only writes that follow an edit: panel keys and the derived hardware list.
function normalizeProject() {
  if (typeof syncPanelIdentities === "function") syncPanelIdentities();
  if (typeof syncHardwareBom === "function") {
    for (const product of products) if (product.type === "cabinet") syncHardwareBom(product);
  }
}

// The engineering rules the dependency graph is built from.
function dependencyRules() {
  const cache = new Map();
  return {
    openings: (product) => product.parameters.layout
      ? resolveLayout(product.parameters.layout, cabinetInterior(product.parameters), product.parameters.thickness).openings
      : cabinetSections(product.parameters),
    scope: (product) => validCabinet(product.parameters) ? null : "Параметри корпуса поза областю правил побудови.",
    panels: (product) => {
      if (!cache.has(product.id)) cache.set(product.id, generatedParts(product));
      return cache.get(product.id);
    },
    findPanel: findPartById,
    jointError: (product, connection) => connectionPositions(product, connection).error ?? null,
    hardwareBom: (product) => product.hardwareBom,
  };
}

function computeDependencies() {
  const graph = buildProjectGraph({ products, operations: projectResources.assemblyPlan?.operations || [] }, dependencyRules());
  const { order, errors } = evaluateGraph(graph);
  return { order, errors };
}

// Calculates one engineering snapshot of the current inputs. It changes neither the project nor the screen.
function computeSnapshot() {
  const analysis = analyzeAssemblyPlan();
  const collision = checkMotionAndZones();
  return {
    analysis,
    collision,
    dependencies: computeDependencies(),
    issues: validateProject(analysis, collision),
    parts: new Map(products.filter((product) => product.type === "cabinet")
      .map((product) => [product.id, generatedParts(product)])),
  };
}

function publishSnapshot(snapshot) {
  latestAssemblyAnalysis = snapshot.analysis;
  latestCollisionIssues = snapshot.collision.issues;
  highlightedEnvironmentZoneIds = snapshot.collision.highlighted;
  latestProjectIssues = snapshot.issues;
  latestDependencies = snapshot.dependencies;
}

function countertopCabinets(items) {
  return items.filter(product => product.type === "cabinet" && !product.parameters.constructionOptions?.wallShelf)
    .map(product => {
      const { panelIdentity, layout } = product.parameters;
      const roofId = (panelIdentity && panelIdForName(panelIdentity, "Крыша", layout)) || `part-${encodeURIComponent("Крыша")}`;
      const roof = generatedParts(product).find(part => part.id === roofId || /^part-3860-[12]sb-[12]\.5$/.test(part.id));
      const top = roof ? boundsOf(partBox(roof, product))[1].max : null;
      // Countertop fitting must use the live model footprint, not nominal
      // values or generated panel sizes.
      return { id: product.id, name: product.name, top, x: product.x, z: product.z,
        rotationY: product.rotationY || 0, parameters: {
          width: product.parameters.width, depth: product.parameters.depth,
        } };
    });
}

function updateCountertopElevation(part, items) {
  if (part?.installation?.mode === "supports" && !countertopError(part)) {
    part.elevation = countertopPlacement(part, countertopCabinets(items)).elevation;
  }
}

function drawCountertop(part, group) {
  const shape = new THREE.Shape();
  part.vertices.forEach(([x, z], index) => {
    if (index === 0) shape.moveTo(x / 1000, -z / 1000);
    else shape.lineTo(x / 1000, -z / 1000);
  });
  shape.closePath();
  for (const cutout of part.cutouts || []) {
    const hole = new THREE.Path();
    for (const [index, [x, z]] of countertopCutoutVertices(cutout).entries()) {
      if (index === 0) hole.moveTo(x / 1000, -z / 1000);
      else hole.lineTo(x / 1000, -z / 1000);
    }
    hole.closePath();
    shape.holes.push(hole);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: part.thickness / 1000, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  const color = /^#[0-9a-f]{6}$/i.test(part.material?.color) ? part.material.color : 0x7bbab2;
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.75 }));
  mesh.name = "Стільниця";
  mesh.position.y = part.elevation / 1000;
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: 0x234d4b })));
  group.add(mesh);
}

function updateCountertopPreview() {
  const part = countertopPanel.is3d ? countertopPanel.preview().part : null;
  if (countertopPanel.is3d && !part) countertopPanel.setView('top');
  const signature = part ? JSON.stringify(part) : null;
  if (signature === countertopPreviewSignature) return;
  countertopPreviewSignature = signature;
  disposeGroup(countertopGroup);
  if (!part) return;

  drawCountertop(part, countertopGroup);
  const sphere = new THREE.Box3().setFromObject(countertopGroup).getBoundingSphere(new THREE.Sphere());
  const halfFov = THREE.MathUtils.degToRad(countertopCamera.fov / 2);
  const halfAngle = Math.atan(Math.tan(halfFov) * Math.min(1, countertopCamera.aspect));
  const distance = Math.max(sphere.radius, 0.01) * 1.15 / Math.sin(halfAngle);
  countertopControls.target.copy(sphere.center);
  countertopCamera.position.set(1, 0.85, 1.1).setLength(distance).add(sphere.center);
  countertopCamera.far = Math.max(100, distance * 10);
  countertopCamera.updateProjectionMatrix();
  countertopControls.update();
}

// Draws the 3D view and the panels from calculated results. Checks that were skipped keep their last values.
function drawModel(parts = new Map()) {
  disposeModel();
  const issues = latestProjectIssues;
  renderAssemblyPlan();
  for (const product of products) {
    if (product.type !== "cabinet") continue;
    const cabinetColor = materialDisplayColor(product.parameters.color);
    const generated = parts.get(product.id) ?? generatedParts(product);
    for (const part of generated) {
      const box = partBox(part, product);
      const isSelected = selected.productId === product.id && selected.partId === part.id;
      const baseColor = part.material === "ХДФ" ? materialDisplayColor("hdf") : cabinetColor;
      const productColor = selected.productId === product.id
        ? new THREE.Color(baseColor).lerp(new THREE.Color(0x35c9ff), 0.22).getHex()
        : baseColor;
      addBox(box, isSelected ? 0x35c9ff : productColor,
        { productId: product.id, partId: part.id, xrayRole: part.orientation === "front" ? "facades" : part.orientation === "back" ? "back" : /полк|перегород|шухляда/i.test(part.name) ? "interior" : "cabinet" }, `${product.id}:${part.id}`, isSelected);
    }
    addFacadeHardwarePreview(product, generated);
    addAventosPreview(product, generated);
    addShelfHardwarePreview(product, generated);
    addWallShelfPreview(product, generated);
    for (const part of product.customParts) {
      const isSelected = selected.productId === product.id && selected.partId === part.id;
      const baseColor = materialDisplayColor(part.material, cabinetColor);
      const productColor = selected.productId === product.id
        ? new THREE.Color(baseColor).lerp(new THREE.Color(0x35c9ff), 0.22).getHex()
        : baseColor;
      addBox(panelBox(part, product), isSelected ? 0x35c9ff : productColor,
        { productId: product.id, partId: part.id, xrayRole: /фасад/i.test(part.name) ? "facades" : /задн/i.test(part.name) ? "back" : "interior" }, `${product.id}:${part.id}`, isSelected);
    }
    for (const connection of product.connections || []) {
      const layout = connectionPositions(product, connection);
      if (layout.error) continue;
      for (const [index, entry] of layout.entries.entries()) {
        addFastener(entry, entry.component?.dimensions?.length || 50, product.id, connection.id, index,
          selected.productId === product.id && selected.connectionId === connection.id);
      }
    }
  }
  if (projectResources.countertop) drawCountertop(projectResources.countertop, modelGroup);
  for (const zone of projectResources.environmentZones) {
    const color = highlightedEnvironmentZoneIds.has(zone.id) ? 0xff625d :
      zone.type === "ventilation" ? 0xffbd59 :
        zone.type === "service" ? 0xb68bff :
          zone.type === "pipe" ? 0x5de0c2 : 0x58a9ff;
    addOverlayBox(
      { center: [zone.x, zone.y, zone.z], size: [zone.width, zone.height, zone.depth] },
      color,
      0.18,
    );
  }
  if (byId("assembly-plan").open && projectResources.collisionSettings.showSweptEnvelope) {
    for (const { operation, zone } of latestAssemblyAnalysis.zones) {
      const hasIssue = latestAssemblyAnalysis.issues.some((issue) =>
        !issue.startsWith("Інформація:") && issue.startsWith(`${operation.name}:`));
      addOverlayBox(zone, hasIssue ? 0xff625d : 0x65d6a5, 0.11);
    }
  }
  if (projectResources.collisionSettings.showSweptEnvelope) {
    for (const product of products) {
      for (const motion of getMotionAssemblies(product)) {
        const samples = motionSamples(motion, projectResources.collisionSettings);
        const points = samples.flatMap((progress) =>
          motion.parts.map((entry) => orientedBoxBounds(
            motionPose(motion, entry, progress, projectResources.collisionSettings),
          )));
        if (!points.length) continue;
        const minimum = [0, 1, 2].map((axis) => Math.min(...points.map((box) => box.center[axis] - box.size[axis] / 2)));
        const maximum = [0, 1, 2].map((axis) => Math.max(...points.map((box) => box.center[axis] + box.size[axis] / 2)));
        addOverlayBox({
          center: minimum.map((value, axis) => (value + maximum[axis]) / 2),
          size: minimum.map((value, axis) => maximum[axis] - value),
        }, 0xffcc66, 0.1);
      }
    }
  }
  for (const box of voiceSetPreviewBoxes) addOverlayBox(box, 0x7ad8ff, 0.16);
  if (typeof applyXrayState === "function" && typeof xrayState !== "undefined") applyXrayState(modelGroup, xrayState);
  updateProjectSpecification();
  if (typeof interfaceBomPanel !== "undefined") interfaceBomPanel.refreshInterfaceBom();
  if (typeof referenceCatalogPanel !== "undefined") referenceCatalogPanel.refresh();
  syncConstructionOptionsUi();
  renderFacadeSketch();
  const supportWarning = projectResources.countertop?.installation?.mode === "supports"
    ? countertopPlacement(projectResources.countertop, countertopCabinets(products)).warning : "";
  displayGeometryIssues(supportWarning ? [`Стільниця: ${supportWarning}`, ...issues] : issues);
  renderFurnitureSetPanel(issues);
}

// `checks: false` redraws the geometry only, without recalculating the project checks.
function renderModel({ checks = true } = {}) {
  if (typeof wizardSession !== "undefined" && wizardSession) closeWizard();
  normalizeProject();
  reconcileSelection();
  let parts;
  if (checks) {
    const snapshot = computeSnapshot();
    publishSnapshot(snapshot);
    parts = snapshot.parts;
  }
  drawModel(parts);
  if (typeof countertopPanel !== "undefined") {
    countertopPanel.refresh();
    updateCountertopPreview();
  }
  renderUndoControls();
  sketchMode?.refresh();
  if (typeof precisionPanel !== "undefined") precisionPanel.refreshPrecision();
  if (typeof hardwareBomPanel !== "undefined") hardwareBomPanel.refreshHardware();
  if (typeof refreshTechTemplates === "function") refreshTechTemplates();
  if (typeof refreshManufacturingUi === "function") refreshManufacturingUi();
}

// Keeps the selection on objects the project still has. A missing cabinet hands the selection to the
// one now standing at `position`; a missing detail, joint or component leaves its cabinet selected.
function reconcileSelection(position = 0) {
  const product = products.find((item) => item.id === selected.productId);
  if (!product) {
    const next = products[Math.max(0, Math.min(position, products.length - 1))];
    selected = { productId: next?.id ?? null, partId: null, connectionId: null, hardwareComponentId: null };
    return;
  }
  const missing = (id, list) => !!id && !list().some((item) => item.id === id);
  if (missing(selected.partId, () => getProductParts(product))) selected = { ...selected, partId: null };
  if (missing(selected.connectionId, () => product.connections || [])) selected = { ...selected, connectionId: null };
  if (missing(selected.hardwareComponentId, () => product.hardwareComponents || [])) {
    selected = { ...selected, hardwareComponentId: null };
  }
}

// Undo covers the products (cabinets, parts, connections, hardware, sketch layouts);
// catalog and cut settings have their own revisions in «Раскрой, материалы и версии проекта».
const undoHistory = createUndoHistory({
  serialize: () => JSON.stringify(projectInputs()),
  restore: (text) => writeProjectInputs(JSON.parse(text)),
});

function renderUndoControls() {
  const undoButton = byId("undo");
  const redoButton = byId("redo");
  if (!undoButton || !redoButton) return;
  undoButton.disabled = !undoHistory.undoCount;
  redoButton.disabled = !undoHistory.redoCount;
  undoButton.title = `Скасувати (Ctrl+Z) · кроків: ${undoHistory.undoCount}`;
  redoButton.title = `Повторити (Ctrl+Y) · кроків: ${undoHistory.redoCount}`;
}

function stepUndoHistory(direction) {
  const position = products.findIndex((item) => item.id === selected.productId);
  const changed = direction < 0 ? undoHistory.undo() : undoHistory.redo();
  if (!changed) return false;
  reconcileSelection(position);
  if (selectedProduct()) syncInputs(selectedProduct());
  renderResourceControls();
  refreshMaterialSelects();
  liftControls.refreshStorage();
  renderTree();
  buildEditor();
  renderModel();
  return true;
}

function addOverlayBox(box, color, opacity) {
  const geometry = new THREE.BoxGeometry(...box.size.map((value) => Math.max(value, 1) / 1000));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
  }));
  mesh.position.set(...box.center.map((value) => value / 1000));
  const axes = box.axes || identityAxes;
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(...axes[0]),
    new THREE.Vector3(...axes[1]),
    new THREE.Vector3(...axes[2]),
  ));
  modelGroup.add(mesh);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: Math.min(0.9, opacity * 4) }),
  );
  edges.position.copy(mesh.position);
  edges.quaternion.copy(mesh.quaternion);
  modelGroup.add(edges);
}

function addFastener(entry, length, productId, connectionId, index, isSelected) {
  const direction = new THREE.Vector3(...entry.direction).normalize();
  const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0032, 0.0032, length / 1000, 12),
    new THREE.MeshStandardMaterial({ color: isSelected ? 0x35c9ff : 0xc3cbd2, metalness: 0.7, roughness: 0.3 }),
  );
  const positions = [...entry.center];
  positions[1] += 0;
  shaft.position.set(positions[0] / 1000, positions[1] / 1000, positions[2] / 1000);
  shaft.quaternion.copy(rotation);
  shaft.userData.selection = { productId, connectionId };
shaft.userData.xrayRole = "hardware";
  shaft.userData.fastenerIndex = index;
  modelGroup.add(shaft);

  const head = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.002, 16),
    new THREE.MeshStandardMaterial({ color: isSelected ? 0x35c9ff : 0xffc15a, metalness: 0.35, roughness: 0.45 }),
  );
  const headPosition = [...entry.start];
  for (let axis = 0; axis < 3; axis++) headPosition[axis] -= entry.direction[axis] * 2;
  head.position.set(...headPosition.map((value) => value / 1000));
  head.quaternion.copy(rotation);
  head.userData.selection = { productId, connectionId };
head.userData.xrayRole = "hardware";
  modelGroup.add(head);

  for (const marker of [
    { point: entry.start, color: 0xffc15a },
    { point: entry.tip, color: 0x55ccff },
  ]) {
    const dot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0045, 0.0045, 0.001, 16),
      new THREE.MeshBasicMaterial({ color: marker.color }),
    );
    dot.position.set(...marker.point.map((value) => value / 1000));
    dot.quaternion.copy(rotation);
    dot.userData.selection = { productId, connectionId };
dot.userData.xrayRole = "hardware";
    modelGroup.add(dot);
  }
}

function hasHingeAssignment(product) {
  return Boolean(product.parameters.constructionOptions?.hinges?.installation);
}

function updateProjectSpecification() {
  const product = selectedProduct();
  if (!product || product.type !== "cabinet") {
    byId("specification-product").textContent = "Корпус не вибрано.";
    byId("parts").innerHTML = "";
    for (const id of ["count", "area", "edge", "dims"]) byId(id).textContent = "—";
    return;
  }
  const preview = typeof wizardSession !== "undefined" && wizardSession ? " · попередній перегляд, зміну ще не застосовано" : "";
  byId("specification-product").textContent =
    `Корпус: ${product.name} · ID ${product.id}${preview}`;
  const items = [...generatedParts(product), ...product.customParts];
  const groups = new Map();
  for (const part of items) {
    const key = [part.name.replace(/ \d+$/, ""), part.length, part.width, part.thickness].join("|");
    const row = groups.get(key) || { name: part.name.replace(/ \d+$/, ""), size: `${part.length}×${part.width}`, quantity: 0 };
    row.quantity++;
    groups.set(key, row);
  }
  for (const component of product.hardwareComponents || []) {
    const name = `${hardwareCategoryLabels[component.category] || component.category}: ${component.type} ${component.model}`;
    const key = `${component.category}|${component.type}|${component.model}`;
    const row = groups.get(key) || {
      name,
      size: component.dimensions.length ? `${component.dimensions.length} мм` : "—",
      quantity: 0,
    };
    row.quantity++;
    groups.set(key, row);
  }
  if (hasHingeAssignment(product)) {
    const names = { "71B3550": "Петля Blum 71B3550", "173H7100": "Планка Blum 173H7100", "70.1503.BP": "Заглушка Blum 70.1503.BP" };
    for (const component of getHingeInstallation(product).components) {
      const row = groups.get(component.article) || { name: names[component.article] || component.article, size: "—", quantity: 0 };
      row.quantity += component.quantity;
      groups.set(component.article, row);
    }
  }
  if (product.parameters.constructionOptions?.shelfSupports) {
    const shelves = getShelfInstallation(product);
    for (const item of shelves.components) groups.set(item.article, { name: item.name, size: "—", quantity: item.quantity });
    const pending = shelves.entries.filter(entry => entry.article && entry.reasons.length).length;
    if (pending) groups.set("planned-shelf-supports", {
      name: `Полицетримач ${shelfSupport.manufacturer} ${shelfSupport.article} (потребує перевірки)`,
      size: "—", quantity: pending * shelfSupport.quantity,
    });
  }
  const wallShelf = getWallShelfInstallation(product, items);
  if (wallShelf?.holders.length) groups.set(wallShelf.rule.article, {
    name: `${wallShelf.rule.name} ${wallShelf.rule.article} (кріплення до стіни потребує перевірки)`,
    size: "—", quantity: wallShelf.holders.length,
  });
  const aventos = getAventosInstallation(product, items);
  if (aventos && !aventos.errors.length) for (const item of aventos.kit) {
    groups.set(item.article, { name:`Blum ${item.article} · ${item.label}`, size:"—", quantity:item.quantity });
  }
  const stage7Resources = typeof projectResources === "undefined" ? {} : projectResources;
  for (const item of (stage7Resources.drawerSelections || []).filter(selection => selection.productId === product.id)) {
    for (const article of item.articles || []) {
      const row = groups.get(article.article) || {name: article.name || article.article, size: `${item.nominalLengthMm || "—"} мм`, quantity: 0};
      row.quantity += article.quantity || 1;
      groups.set(article.article, row);
    }
  }
  for (const item of (stage7Resources.liftSpecificationItems || []).filter(spec => spec.productId === product.id)) {
    const row = groups.get(item.article || item.modelName) || {name: `${item.systemName} / ${item.modelName}`, size: "—", quantity: 0};
    row.quantity += item.quantity || 1;
    groups.set(item.article || item.modelName, row);
  }
  byId("parts").innerHTML = [...groups.values()]
    .map((row) => `<tr><td>${escapeHtmlText(partLabel(row.name))}</td><td>${row.size}</td><td>${row.quantity}</td></tr>`)
    .join("");
  const p = product.parameters;
  const area = items.filter((part) => part.material !== "ХДФ")
    .reduce((sum, part) => sum + part.length * part.width / 1e6, 0);
  const edges = items.reduce((sum, part) => {
    if (!part.edges) return sum;
    return sum + part.edges.reduce((total, on, edge) => total + (on ? (edge < 2 ? part.length : part.width) : 0), 0);
  }, 0) / 1000;
  byId("count").textContent = items.length + (product.hardwareComponents || []).length;
  byId("area").textContent = `${area.toFixed(2)} м²`;
  byId("edge").textContent = `${edges.toFixed(1)} м`;
  byId("dims").textContent = `${p.width} × ${p.height} × ${p.depth}`;
}

function escapeHtmlText(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

// What a supplier package is made from. `notes` with the scope "drilling" and `extras` do not stop a
// cutting-only package; it reports them instead.
function manufacturingSource() {
  const cabinets = products.filter((product) => product.type === "cabinet");
  // The same calculation as the hardware BOM and the specification; copies keep the project untouched.
  const bom = projectHardwareBom(cabinets.map((product) => ({ ...product })), undefined, getHingeInstallation, getShelfInstallation);
  const hardware = [];
  const addHardware = (productId, item, name, key) => {
    const row = hardware.find((entry) => entry.productId === productId && entry.key === key);
    if (row) row.count += item.quantity;
    else hardware.push({ productId, key, name, article: item.article ?? null, measure: item.unit ?? null, count: item.quantity });
  };
  const hardwareNames = { "71B3550": "Петля Blum 71B3550", "173H7100": "Планка Blum 173H7100", "70.1503.BP": "Заглушка Blum 70.1503.BP" };
  for (const installation of bom.installations) {
    for (const item of installation.components) {
      addHardware(installation.productId, item, item.name || hardwareNames[item.article] || `${item.manufacturer || "Фурнітура"} ${item.article}`,
        JSON.stringify([item.manufacturer || "", item.article, item.variant || "", item.hand || "none"]));
    }
  }
  const drillingGaps = [], extras = [], operations = [];
  const sources = products.map((product) => {
    const notes = [];
    const note = (reason, action, scope = "all", target = "") => notes.push({ reason, action, scope, target });
    const parts = getProductParts(product);
    // A hinge selection the BOM cannot count would silently leave the hardware list.
    for (const issue of bom.issues) {
      if (issue.productId === product.id && issue.message.startsWith("Для експорту петель")) note(issue.message, "Доповніть вибір петель у «Фурнітура».", "all", "Петлі");
    }
    if (product.type !== "cabinet") note("тип виробу ще не підтримується", "Виключіть виріб із пакета.");
    const construction = product.parameters?.constructionOptions;
    const aventos = getAventosInstallation(product, parts);
    if (aventos) {
      const action = "Перевірте «Фасади → Розрахунок фасадів Blum AVENTOS» та монтажну карту виробника.";
      operations.push(...aventos.operations.filter(op => op.status !== verification.CONFLICT));
      if (!aventos.errors.length) for (const item of aventos.kit) {
        addHardware(product.id, { ...item, unit:"pcs" }, `Blum ${item.article} · ${item.label}`, JSON.stringify(["Blum",item.article]));
      }
      for (const reason of aventos.errors) note(reason, action, "drilling", "AVENTOS");
      for (const op of [...aventos.unverified, ...aventos.operations.filter(op => op.status === verification.CONFLICT)]) {
        drillingGaps.push({productId:product.id, partId:op.partId, operation:`AVENTOS ${op.article || ""}`,
          reason:op.reason, x:op.x,y:op.y,status:op.status || verification.UNVERIFIED, action});
      }
      if (aventos.movement?.length) note(`Рух не перевірено. ${aventos.movement.join(" ")}`, action, "drilling", "AVENTOS");
    }
    const wallShelf = getWallShelfInstallation(product, parts);
    if (wallShelf) {
      const action = "Перевірте «Полиці → На стіні» та узгодьте обробку з постачальником.";
      for (const issue of wallShelf.errors) note(issue, action, "drilling", "Настінна полиця");
      for (const op of wallShelf.operations) {
        if (op.type === "drilling" && op.status === verification.VALIDATED) operations.push(op);
        else drillingGaps.push({ productId: product.id, partId: op.partId, operation: op.kind,
          reason: op.type === "routing" ? "Профіль не підтверджує вибірку з задньої крайки." : "Конфлікт з іншою обробкою.",
          action, x: op.x, y: op.y, depth: op.depth, status: op.status === verification.CONFLICT ? op.status : verification.UNVERIFIED,
          geometry: { type: op.type, article: op.article, side: op.side, local: op.local, axis: op.axis,
            diameter: op.diameter, length: op.length, height: op.height, radius: op.radius, source: op.source } });
      }
    }
    const installed = Boolean(construction?.hinges?.installation);
    const installation = installed ? getHingeInstallation(product) : null;
    if (installation) {
      operations.push(...installation.operations);
      const nameOf = (id) => partLabel(findPartById(parts, id)?.name || id);
      if (!installation.pairs.length) note(installation.reason, "Призначте петлі заново у «Фурнітура → Петлі».", "drilling", "Петлі");
      for (const pair of installation.pairs) {
        const gap = (partId, operation, reason, op = {}) => drillingGaps.push({ productId: product.id, partId, operation, reason,
          x: op.x, y: op.y, diameter: op.diameter, depth: op.depth, status: "UNVERIFIED",
          action: "Виправте параметри у «Фурнітура → Петлі» або виконайте цю присадку окремим завданням." });
        if (pair.reason) gap(pair.doorId, "присадка петель не розрахована", pair.reason);
        for (const text of pair.missing) gap(pair.doorId, "відсутні операції", text);
        for (const op of pair.rejected) gap(op.partId, `${op.kind}: операцію відхилено`, op.reason, op);
      }
    }
    if (construction?.shelfSupports) {
      const shelves = getShelfInstallation(product, undefined, installation?.operations || aventos?.operations || []);
      operations.push(...shelves.operations.filter(op => !op.reason));
      const reported = new Set();
      for (const entry of shelves.entries) for (const reason of entry.reasons) {
        const rejected = entry.operations.filter(op => op.reason === reason);
        const action = "Перевірте параметри у «Полиці → Полицетримачі».";
        if (!rejected.length) note(reason, action, "drilling", partLabel(entry.shelf.name));
        for (const op of rejected) {
          if (reported.has(op.id)) continue;
          reported.add(op.id);
          drillingGaps.push({
            productId: product.id, partId: op.partId, operation: op.kind, reason, action,
            x: op.x, y: op.y, diameter: op.diameter, depth: op.depth, status: op.status,
          });
        }
      }
    }
    for (const part of parts.filter(part => isDoorPanel(part) && !part.aventosRole)) {
      if (installation?.pairs.some((pair) => pair.doorId === part.id)) continue;
      note("фасад без призначених петель: присадка для нього не розрахована", "Призначте петлі у «Фурнітура → Петлі».", "drilling", partLabel(part.name));
    }
    if (construction?.backPanel?.fixing && product.parameters.back) {
      note("для кріплення задньої стінки немає перевіреного правила присадки", "Передайте кріплення задньої стінки окремим завданням.", "drilling", "Задня стінка");
    }
    if (construction?.hinges?.article && !installed) {
      note("петлі вибрані з каталогу, але не призначені на фасади", "Призначте петлі у «Фурнітура → Петлі».", "drilling", "Петлі");
    }
    if (Object.values(construction?.hardware || {}).some((choice) => choice?.article || choice?.model)) {
      note("для вибраної фурнітури монтажні операції не розраховуються", "Узгодьте монтаж із виробництвом.", "drilling", "Фурнітура");
    }
    for (const connection of product.connections || []) {
      extras.push({ productId: product.id, target: "З’єднання", operation: connection.name || "з’єднувальний вузол",
        reason: "присадка з’єднання не має перевіреної карти свердління", action: "Передайте присадку з’єднання окремим завданням." });
    }
    for (const operation of projectResources.assemblyPlan?.operations || []) {
      if (operation.productId !== product.id) continue;
      extras.push({ productId: product.id, target: "План складання", operation: `операція ${operation.name || operation.id}`,
        reason: "операція не має підтвердженого зіставлення з форматом постачальника", action: "Виконайте операцію окремим завданням або приберіть її з плану." });
    }
    if (product.parameters?.construction?.id) note("спеціальний профіль: повнота виробничих операцій не перевірена", "Звірте операції з технічним джерелом.", "drilling", "Профіль");
    if (product.sliding_system || product.slidingSystem || product.parameters?.slidingSystem) note("експорт розсувних систем не підтримується", "Виключіть виріб із пакета.");
    for (const selection of (projectResources.drawerSelections || []).filter(item => item.productId === product.id)) {
      note("GIFF PRIME Clip 3D: карта присадки не завантажена", "Передайте отвори окремим завданням після звірки монтажного креслення.", "drilling", "Шухляда");
    }
    for (const item of (projectResources.liftSpecificationItems || []).filter(spec => spec.productId === product.id)) {
      if (item.system === "hafele-free-space") {
        note("Häfele Free Space 1.11: повна карта присадки не завантажена", "Передайте монтажні отвори окремим завданням або завантажте перевірене креслення.", "drilling", item.modelName);
      }
    }
    for (const item of product.hardwareComponents || []) {
      addHardware(product.id, item, item.name || item.model || item.type, JSON.stringify([product.id, item.id ?? item.name]));
    }
    if (product.type === "cabinet") {
      const drawers = bom.results.find((result) => result.productId === product.id);
      if (drawers && drawers.status !== "PASS") {
        for (const issue of drawers.issues) note(`фурнітура шухляд не визначена: ${issue}`, "Виберіть систему шухляд у «Специфікація фурнітури».", "all", "Шухляди");
      }
      for (const issue of drawerLayoutIssues(product)) {
        note(issue.replace(`${product.name}: `, ""), "Перевірте компонування шухляд.", "all", "Шухляди");
      }
      for (const groove of drawerBottomGrooves(parts)) {
        extras.push({ productId: product.id, partId: groove.partId, operation: "паз під дно шухляди", depth: groove.depth,
          reason: `паз не передається у формат постачальника: ${describeGroove(groove)}`, action: "Передайте паз окремим завданням на пазування." });
      }
    }
    return {
      id: product.id, name: product.name, notes,
      parts: parts.map((part) => ({
        ...part, panelFrame: panelFrameForPart(part, product),
        facade: part.facade ?? (part.orientation === "front" ? true : null),
        materialCode: projectMaterialCode(product, part),
      })),
    };
  });
  for (const item of projectResources.liftSpecificationItems || []) {
    addHardware(item.productId || null, item, `${item.systemName} / ${item.modelName}`, JSON.stringify(["lift", item.id ?? item.article]));
  }
  for (const selection of projectResources.drawerSelections || []) {
    for (const article of selection.articles || []) {
      addHardware(selection.productId, {article: article.article, quantity: article.quantity || 1, unit: article.unit || "компл."},
        article.name || `${selection.seriesName} · ${article.article}`,
        JSON.stringify(["drawer", selection.series, article.article]));
    }
  }
  const liveIds = new Set(products.map((product) => product.id));
  const issues = (projectResources.assemblyPlan?.operations || [])
    .filter((operation) => !operation.productId || !liveIds.has(operation.productId))
    .map((operation) => `Операція ${operation.name || operation.id}: потрібна прив’язка до виробу.`);
  for (const error of computeDependencies().errors) {
    if (error.code === "CYCLE" || error.code === "RULE_FAILED") {
      issues.push(`${error.code}: ${error.nodeId}${error.reason ? ` · ${error.reason}` : ""}`);
    }
  }
  for (const product of products) {
    for (const connection of product.connections || []) {
      const error = connectionPositions(product, connection).error;
      if (error) issues.push(`BROKEN_JOINT: ${product.name}, ${connection.name || connection.id}: ${error}`);
    }
  }
  for (const item of projectResources.diagnostics || []) {
    const operation = projectResources.assemblyPlan?.operations.find((entry) => entry.id === item.operationId);
    if (operation?.dependsOn.includes(item.reference)) {
      issues.push(`EXTERNAL_DEPENDENCY: операція ${operation.name || operation.id} залежить від ${item.reference} поза копією.`);
    }
  }
  for (const operation of projectResources.assemblyPlan?.operations || []) {
    const product = products.find((item) => item.id === operation.productId);
    if (product && (/^(p1:|detail-)/.test(operation.targetPartId) || product.parameters.panelIdentity) &&
        !getProductParts(product).some((part) => part.id === operation.targetPartId)) {
      issues.push(`ORPHANED_REFERENCE: ${product.name}, операція ${operation.name || operation.id}, втрачена ціль ${operation.targetPartId}.`);
    }
  }
  return {
    project: { id: projectResources.id }, products: sources, materials: projectResources.materials,
    edgeThickness: Number(byId("edgeThickness").value), hardware, issues, operations, drillingGaps, extras,
  };
}

function getProductParts(product) {
  return product.type === "cabinet" ? [...generatedParts(product), ...product.customParts] : [];
}

function materialLabel(material) {
  return projectResources.materials.find((item) => item.code === material)?.name ||
    ({ oak: "Дуб натуральний", white: "Білий", graphite: "Графіт", "ЛДСП": "ЛДСП", "ХДФ": "ХДФ" })[material] || material || "Не вказано";
}

function materialDisplayColor(code, fallback = colors.oak, materials = projectResources.materials) {
  const hex = materials.find((item) => item.code === code)?.color;
  return hex && materialColorPattern.test(hex) ? parseInt(hex.slice(1), 16) : colors[code] ?? fallback;
}

// Case materials offered for a cabinet: every catalog material except the back-panel HDF,
// plus the current code when it is missing from the catalog, so the select keeps its value.
function caseMaterialOptions(current) {
  const options = projectResources.materials.filter((item) => item.code !== "hdf")
    .map((item) => [item.code, item.name]);
  if (current && !options.some(([code]) => code === current)) options.push([current, `${current} — немає в каталозі`]);
  return options;
}

function refreshMaterialSelects(value = byId("color")?.value) {
  const select = byId("color");
  if (!select) return;
  select.replaceChildren(...caseMaterialOptions(value).map(([code, name]) => {
    const option = document.createElement("option");
    option.value = code;
    option.textContent = name;
    return option;
  }));
  select.value = value;
}

function materialThicknessIssues(entries, materials = projectResources.materials) {
  const issues = [];
  for (const { product, part } of entries) {
    const material = materials.find((item) => item.code === projectMaterialCode(product, part));
    if (material?.thickness > 0 && Math.abs(part.thickness - material.thickness) > 0.001) {
      issues.push(`${product.name} · ${partLabel(part.name)}: товщина деталі ${part.thickness} мм не збігається з товщиною матеріалу «${material.name}» ${material.thickness} мм.`);
    }
  }
  return issues;
}

function partEdgeLabel(part) {
  return ["L1", "L2", "W1", "W2"]
    .map((label, index) => `${label}:${part.edges?.[index] ? "так" : "ні"}`)
    .join(", ");
}

function componentReference(product, component) {
  const point = component.installationPoint;
  const parts = getProductParts(product);
  const nameOf = (id) => findPartById(parts, id)?.name || id || "не вказана";
  if (point.kind === "joint-edge") {
    return `Спільне ребро: ${nameOf(point.partAId)} / ${nameOf(point.partBId)}; відступ ${point.edgeInset} мм; позиція ${(point.distribution?.index ?? 0) + 1}/${point.distribution?.count ?? 1}`;
  }
  return `${nameOf(point.partId)}; ${point.reference}`;
}

function storeLiftCalculation(record) {
  const candidate = structuredClone(record.candidate);
  const saved = {
    ...structuredClone(record),
    id: `lift-calculation-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    candidate,
  };
  editResources((resources) => {
    resources.liftCalculations = [...(resources.liftCalculations || []), saved].slice(-500);
  });
}

function addLiftSpecificationItem(record, calculationId = null) {
  const candidate = record.candidate || record.candidates?.[0];
  if (!candidate || !record.eligible || !Number.isInteger(candidate.quantity) || candidate.quantity < 1) return;
  const product = selectedProduct();
  const item = {
    id: `lift-item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    productId: product?.id || null,
    facadeId: record.inputs?.frontPartId || record.inputs?.doorId || null,
    calculationId,
    system: record.system,
    systemName: record.systemName,
    modelName: candidate.modelName,
    article: candidate.article ?? null,
    summary: record.summary,
    quantity: candidate.quantity,
    unit: candidate.unit || (record.system === "giff" ? "шт." : "позиція"),
    addedAt: new Date().toISOString(),
  };
  editResources((resources) => {
    resources.liftSpecificationItems = [...(resources.liftSpecificationItems || []), item].slice(-1000);
  });
}

function removeLiftCalculation(id) {
  editResources((resources) => {
    resources.liftCalculations = resources.liftCalculations.filter((item) => item.id !== id);
  });
}
function removeLiftSpecificationItem(id) {
  editResources((resources) => {
    resources.liftSpecificationItems = resources.liftSpecificationItems.filter((item) => item.id !== id);
  });
}

function removeIncompatibleLiftSelection(system) {
  const product = selectedProduct();
  if (!product) return;
  editResources((resources) => {
    resources.liftSpecificationItems = (resources.liftSpecificationItems || []).filter(item =>
      !(item.productId === product.id && item.system === system));
  });
  updateProjectSpecification();
  renderModel();
}

function applyStage7DrawerSelection(product, result) {
  const selection = createStage7DrawerSelection(product, result);
  editResources((resources) => {
    resources.drawerSelections = [
      ...(resources.drawerSelections || []).filter(item => item.productId !== product.id),
      selection,
    ];
  });
  updateProjectSpecification();
  renderModel();
}

function removeStage7DrawerSelection(product) {
  editResources((resources) => {
    resources.drawerSelections = (resources.drawerSelections || []).filter(item => item.productId !== product.id);
  });
  updateProjectSpecification();
  renderModel();
}

function specificationRows() {
  const rows = [[
    "Тип запису", "Виріб_ID", "Виріб", "Елемент_ID", "Найменування", "Матеріал",
    "Довжина_X_мм", "Ширина_Z_мм", "Товщина_Y_мм", "Діаметр_мм", "Ширина_мм", "Висота_мм",
    "Крайки_L1_L2_W1_W2", "Кількість", "Група", "Тип", "Модель_артикул",
    "Посилання_на_елементи", "Операції", "Одиниця", "Валюта", "Постачальник", "Ціна", "Технічні_властивості",
    "Канал_даних", "Джерело_даних", "Статус_ціни", "Джерело_ціни", "Дата_ціни", "Ціна_діє_до",
  ]];
  for (const product of products) {
    if (/^3860-[12]SB$/.test(product.parameters?.construction?.id)) {
      const bom = buildPrecisionBom([product], getProductParts, projectResources.materials, precisionPanel.getMountingSource(product));
      for (const [type, entries] of [["panel",bom.panels],["profile",bom.profiles],["hardware",bom.hardware],["hardware",bom.drawerHardware],["service",bom.services],["operation",bom.operations]]) {
        for (const entry of entries) {
          const row = Array(30).fill("");
          row[0]=type;row[1]=product.id;row[2]=product.name;row[3]=entry.id;row[4]=entry.name || entry.type;
          row[5]=entry.material || "";row[6]=entry.length ?? "";row[7]=entry.width ?? "";row[8]=entry.thickness ?? "";
          row[9]=entry.diameter_mm ?? "";row[12]=JSON.stringify(entry.edgeBands || []);row[13]=entry.quantity ?? 1;
          row[14]=entry.assemblyId || product.parameters.construction.id;row[15]=entry.status || "UNVERIFIED";row[16]=entry.article || "";
          row[17]=entry.partId || entry.position || "";row[18]=type==="operation"?JSON.stringify(entry):"UNVERIFIED";
          row[19]=entry.unit || "";row[23]=JSON.stringify(entry);row[24]="Контрольний профіль";row[25]=`${product.parameters.construction.id} / джерельні карти`;
          rows.push(row);
        }
      }
      continue;
    }
    const parts = getProductParts(product);
    const sourceLabel = product.sourceInfo?.kind === "external-csv"
      ? "Зовнішній CSV"
      : product.sourceInfo?.kind === "personal-library"
        ? "Особиста бібліотека"
        : product.sourceInfo?.kind === "builtin-library"
          ? "Бібліотека FURNIX"
          : "Проєкт FURNIX";
    const sourceName = product.sourceInfo?.reference
      ? `${product.sourceInfo.reference} (${product.sourceInfo.name})`
      : product.sourceInfo?.name || "";
    for (const part of parts) {
      const materialCode = projectMaterialCode(product, part);
      const materialData = projectResources.materials.find((item) => item.code === materialCode);
      rows.push([
        "Деталь", product.id, product.name, part.id, partLabel(part.name), materialData?.name || materialLabel(part.material || product.parameters.color),
        part.length, part.width, part.thickness, "", "", "", partEdgeLabel(part), 1,
        "", "", "", "", "Не задані в моделі", materialData?.unit || "", materialData?.currency || "",
        materialData?.supplier || "", materialData?.price ?? "", materialData?.technology || "",
        sourceLabel, sourceName, materialData?.priceStatus || "needs-review",
        materialData?.priceSource || "", materialData?.priceDate || "", materialData?.priceValidUntil || "",
      ]);
    }
    for (const component of product.hardwareComponents || []) {
      rows.push([
        "Фурнітура", product.id, product.name, component.id, `${hardwareTypeLabels[component.type] || component.type}: ${component.model}`,
        "Метал", component.dimensions.length ?? "", "", "", component.dimensions.diameter ?? "",
        component.dimensions.width ?? "", component.dimensions.height ?? "", "", 1,
        hardwareCategoryLabels[component.category] || component.category, component.type, component.model,
        componentReference(product, component), "Отвори та операції не задані", "", "", "", "", "",
        sourceLabel, sourceName, "", "", "", "",
      ]);
    }
  }
  for (const item of projectResources.liftSpecificationItems || []) {
    rows.push([
      "Підйомник", "lift", item.systemName, item.id, item.modelName, "",
      "", "", "", "", "", "", "", item.quantity,
      "Підйомники", item.system, item.article || "", item.summary,
      "Виробничі операції не задані", item.unit, "", "Häfele / GIFF", "",
      JSON.stringify({ system: item.system, summary: item.summary, calculationId: item.calculationId }),
      "FURNIX", "Збережений розрахунок підйомника", "needs-review", "", "", "",
    ]);
  }
  return rows;
}

function csvText(rows) {
  return `\ufeff${rows.map((row) => row.map((value) =>
    `"${String(value ?? "").replaceAll('"', '""')}"`).join(";")).join("\r\n")}`;
}

function resourceForm() {
  const form = byId("resource-form");
  if (!form) return;
  const settings = projectResources.cutSettings;
  for (const [key, value] of Object.entries(settings)) form.elements.namedItem(key).value = value;
  form.elements.namedItem("remnants").value = projectResources.remnants
    .map((item) => `${item.material},${item.thickness},${item.width},${item.length}`).join("\n");
  form.elements.namedItem("revision").replaceChildren(...projectResources.history.map((item) => {
    const option = document.createElement("option");
    option.value = item.revision;
    option.textContent = `Редакція ${item.revision} · ${item.savedAt}`;
    return option;
  }));
  const catalog = byId("material-catalog");
  catalog.innerHTML = `<p>Ціна та її джерело вводяться вручну або підставляються з прайс-листа нижче. Для включення в розрахунок матеріалів використовуйте ціну за лист; непідтверджені ціни не вважаються підтвердженим кошторисом.</p>
    <div id="material-add">
      <strong>Новий матеріал</strong>
      <label>Код<input id="material-new-code" maxlength="40" placeholder="egger-w1000"></label>
      <label>Назва<input id="material-new-name" maxlength="120" placeholder="ЛДСП Egger W1000 білий"></label>
      <label>Товщина, мм<input id="material-new-thickness" type="number" min="0" max="100" step="0.1"></label>
      <label>Лист X, мм<input id="material-new-sheet-width" type="number" min="0" max="10000" step="1"></label>
      <label>Лист Y, мм<input id="material-new-sheet-length" type="number" min="0" max="10000" step="1"></label>
      <label>Текстура<select id="material-new-grain"><option value="directional">Спрямована</option><option value="none">Не враховувати</option></select></label>
      <label>Колір у 3D<input id="material-new-color" type="color" value="#c8c8c8"></label>
      <button type="button" id="material-add-button">Додати матеріал</button>
      <p class="note">Код — латиниця, цифри, «-» і «_», до 40 символів; після додавання не змінюється. Товщина 0 або порожньо — не задана. Порожній формат листа — використовується формат з основних налаштувань.</p>
    </div>
    <table><thead><tr><th>Матеріал</th><th>Товщина, мм</th><th>Колір 3D</th><th>Од.</th><th>Валюта</th><th>Постачальник</th><th>Ціна</th><th>Статус ціни</th><th>Джерело</th><th>Дата ціни</th><th>Діє до</th><th>Текстура</th><th>Лист X</th><th>Лист Y</th><th>Тех. властивості</th></tr></thead>
    <tbody>${projectResources.materials.map(materialRowHtml).join("")}</tbody></table>`;
  for (const material of projectResources.materials) {
    const row = catalog.querySelector(`tr[data-material="${CSS.escape(material.code)}"]`);
    setMaterialRowSelects(row, material);
  }
  refreshMaterialSelects();
  renderSupplierProfile();
  renderEstimateHistory();
}

function setMaterialRowSelects(row, material) {
  const grain = row?.querySelector('[data-field="grain"]');
  if (grain) grain.value = material.grain || "directional";
  const priceStatus = row?.querySelector('[data-field="priceStatus"]');
  if (priceStatus) priceStatus.value = material.priceStatus || "needs-review";
}

function materialRowHtml(material) {
  const color = materialColorPattern.test(material.color || "")
    ? material.color
    : `#${materialDisplayColor(material.code, colors.oak, []).toString(16).padStart(6, "0")}`;
  return `<tr data-material="${escapeHtmlText(material.code)}">
      <td><input data-field="name" maxlength="120" value="${escapeHtmlText(material.name)}" aria-label="Назва матеріалу ${escapeHtmlText(material.code)}"><br><small>${escapeHtmlText(material.code)}</small>
        ${material.code === "hdf" ? "<br><small>задні стінки</small>" : `<br><button type="button" data-material-remove="${escapeHtmlText(material.code)}">Видалити</button>`}</td>
      <td><input data-field="thickness" type="number" min="0" max="100" step="0.1" value="${escapeHtmlText(material.thickness || "")}" aria-label="Товщина ${escapeHtmlText(material.name)}"></td>
      <td><input data-field="color" type="color" value="${escapeHtmlText(color)}" aria-label="Колір у 3D ${escapeHtmlText(material.name)}"></td>
      <td><input data-field="unit" value="${escapeHtmlText(material.unit)}" aria-label="Одиниця ${escapeHtmlText(material.name)}"></td>
      <td><input data-field="currency" value="${escapeHtmlText(material.currency)}" aria-label="Валюта ${escapeHtmlText(material.name)}"></td>
      <td><input data-field="supplier" value="${escapeHtmlText(material.supplier)}" aria-label="Постачальник ${escapeHtmlText(material.name)}"></td>
      <td><input data-field="price" type="number" min="0" step="any" value="${escapeHtmlText(material.price)}" aria-label="Ціна ${escapeHtmlText(material.name)}"></td>
      <td><select data-field="priceStatus" aria-label="Статус ціни ${escapeHtmlText(material.name)}">
        <option value="needs-review">Потребує перевірки</option><option value="confirmed">Підтверджена вручну</option>
        <option value="expired">Застаріла</option></select></td>
      <td><input data-field="priceSource" maxlength="500" value="${escapeHtmlText(material.priceSource || "")}" aria-label="Джерело ціни ${escapeHtmlText(material.name)}"></td>
      <td><input data-field="priceDate" type="date" value="${escapeHtmlText(material.priceDate || "")}" aria-label="Дата ціни ${escapeHtmlText(material.name)}"></td>
      <td><input data-field="priceValidUntil" type="date" value="${escapeHtmlText(material.priceValidUntil || "")}" aria-label="Термін дії ціни ${escapeHtmlText(material.name)}"></td>
      <td><select data-field="grain" aria-label="Текстура ${escapeHtmlText(material.name)}"><option value="directional">Спрямована</option><option value="none">Не враховувати</option></select></td>
      <td><input data-field="sheetWidth" type="number" min="0" max="10000" step="1" value="${escapeHtmlText(material.sheetWidth || "")}" aria-label="Лист X ${escapeHtmlText(material.name)}"></td>
      <td><input data-field="sheetLength" type="number" min="0" max="10000" step="1" value="${escapeHtmlText(material.sheetLength || "")}" aria-label="Лист Y ${escapeHtmlText(material.name)}"></td>
      <td><input data-field="technology" value="${escapeHtmlText(material.technology || "")}" aria-label="Технологічні властивості ${escapeHtmlText(material.name)}"></td>
    </tr>`;
}

function newCatalogMaterial(values, existingCodes) {
  const code = values.code.trim();
  const name = values.name.trim();
  const thickness = values.thickness === "" ? 0 : Number(values.thickness);
  const sheetWidth = values.sheetWidth === "" ? 0 : Number(values.sheetWidth);
  const sheetLength = values.sheetLength === "" ? 0 : Number(values.sheetLength);
  if (!materialCodePattern.test(code)) {
    throw new Error("Код матеріалу: латиниця в нижньому регістрі, цифри, «-» і «_», до 40 символів.");
  }
  if (existingCodes.includes(code)) throw new Error(`Матеріал із кодом «${code}» уже є в каталозі.`);
  if (!name || name.length > 120) throw new Error("Укажіть назву матеріалу (до 120 символів).");
  if (!Number.isFinite(thickness) || thickness < 0 || thickness > 100) throw new Error("Товщина матеріалу — від 0 до 100 мм.");
  if (![sheetWidth, sheetLength].every((value) => Number.isFinite(value) && value >= 0 && value <= 10000)) {
    throw new Error("Формат листа — від 0 до 10000 мм.");
  }
  if (!["directional", "none"].includes(values.grain)) throw new Error("Виберіть текстуру матеріалу.");
  if (!materialColorPattern.test(values.color)) throw new Error("Колір у 3D задається у вигляді #rrggbb.");
  return {
    code, name, thickness, color: values.color.toLowerCase(),
    unit: "лист", currency: "", supplier: "", price: "", priceSource: "", priceDate: "", priceValidUntil: "",
    priceStatus: "needs-review", grain: values.grain, sheetWidth, sheetLength, technology: "",
  };
}

let priceListIndex = null;
const priceListCache = new Map();
let pendingImportedPrice = null;
let priceListSearchTimer = null;

function validPriceListIndex(index) {
  return !!index && index.schemaVersion === 1 && Array.isArray(index.lists) &&
    index.lists.every((entry) => entry && typeof entry.path === "string" &&
      /^[a-z0-9_-]+\/\d{2}\.json$/.test(entry.path) &&
      typeof entry.category === "string" && typeof entry.supplier === "string" &&
      typeof entry.currency === "string" && typeof entry.fileDate === "string" &&
      entry.stats && Number.isInteger(entry.stats.items));
}

function validPriceList(list) {
  return !!list && list.schemaVersion === 1 && Array.isArray(list.items) &&
    list.items.every((item) => item && typeof item.article === "string" && typeof item.name === "string" &&
      (item.price === null || Number.isFinite(item.price)) &&
      (item.unit === null || typeof item.unit === "string"));
}

function normalizedPriceSearchText(value) {
  // Price names mix Latin "x", Cyrillic "х" and "×" in sizes such as 2800x2070x18.
  return String(value).toLocaleLowerCase().replace(/[х×*]/g, "x").replace(/ё/g, "е");
}

function searchPriceItems(items, query, limit = 50) {
  const tokens = normalizedPriceSearchText(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return { total: 0, items: [] };
  const found = items.filter((item) => {
    const text = normalizedPriceSearchText(`${item.article} ${item.name} ${item.group || ""}`);
    return tokens.every((token) => text.includes(token));
  });
  return { total: found.length, items: found.slice(0, limit) };
}

function priceItemAssignable(item) {
  return item.attributes?.kind === "board" && item.unit === "лист" && Number.isFinite(item.price) && item.price > 0;
}

function priceItemMaterialFields(item, list) {
  return {
    unit: "лист",
    currency: list.currency,
    supplier: list.supplier,
    price: item.price,
    priceStatus: "needs-review",
    priceSource: `${list.supplier}, арт. ${item.article} «${item.name}»; файл «${list.sourceFile}»; ${list.sourceUrl}`.slice(0, 500),
    priceDate: list.fileDate,
    priceValidUntil: "",
    sheetWidth: item.attributes.sheetWidth,
    sheetLength: item.attributes.sheetLength,
  };
}

async function loadPriceListIndex() {
  const sources = byId("price-list-sources");
  try {
    const response = await fetch("prices/index.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const index = await response.json();
    if (!validPriceListIndex(index)) throw new Error("формат індексу не розпізнано");
    priceListIndex = index;
    const select = byId("price-list-select");
    addSelectOptions(select, index.lists.map((entry, position) => [String(position),
      `${entry.category} · ${entry.supplier} · ${entry.stats.items} поз. · файл від ${entry.fileDate}`]), select.value);
    sources.textContent = index.lists.length
      ? `Установлено прайс-листів: ${index.lists.length}, позицій: ${index.lists.reduce((sum, entry) => sum + entry.stats.items, 0)}. Валюта: ${[...new Set(index.lists.map((entry) => entry.currency))].join(", ")}. Без одиниці виміру: ${index.lists.reduce((sum, entry) => sum + (entry.stats.withoutUnit || 0), 0)} поз., без ціни: ${index.lists.reduce((sum, entry) => sum + (entry.stats.withoutPrice || 0), 0)} поз. — такі позиції не використовуються в розрахунках, доки не будуть уточнені.`
      : "Прайс-листи не встановлені.";
  } catch (error) {
    priceListIndex = null;
    sources.textContent = `Прайс-листи не завантажені (${error.message}). Відкрийте FURNIX через локальний сервер і перевірте папку prices/.`;
  }
  try {
    const entries = priceListIndex?.lists.filter(entry => entry.category === "Мебельная фурнитура") || [];
    if (!entries.length) throw new Error("Прайс меблевої фурнітури недоступний.");
    const lists = await Promise.all(entries.map(loadPriceList));
    constructionCatalogs.set("KRONAS", {items: lists.flatMap(list => list.items)});
  } catch (error) {
    constructionCatalogs.set("KRONAS", {error: error.message});
  }
  syncConstructionOptionsUi();
}

async function loadAdditionalHardwareCatalogs() {
  await Promise.all(Object.entries(hardwareCatalogSources).filter(([, source]) => source.path)
    .map(async ([id, source]) => {
      try {
        const response = await fetch(source.path);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (data.supplier !== id || !Array.isArray(data.items)) throw new Error("невідомий формат");
        constructionCatalogs.set(id, {items: data.items.map(item => ({...item, manufacturer: data.supplier}))});
      } catch (error) {
        constructionCatalogs.set(id, {error: `Каталог ${id} не завантажений (${error.message}).`});
      }
    }));
  syncConstructionOptionsUi();
}

async function loadPriceList(entry) {
  if (!priceListCache.has(entry.path)) {
    const response = await fetch(`prices/${entry.path}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`прайс «${entry.category}» не завантажений (HTTP ${response.status})`);
    const list = await response.json();
    if (!validPriceList(list)) throw new Error(`прайс «${entry.category}» має невідомий формат`);
    priceListCache.set(entry.path, list);
  }
  return priceListCache.get(entry.path);
}

async function selectedPriceList() {
  const entry = priceListIndex?.lists[Number(byId("price-list-select").value)];
  return entry ? loadPriceList(entry) : null;
}

async function renderPriceListResults() {
  const results = byId("price-list-results");
  const status = byId("price-list-status");
  try {
    const list = await selectedPriceList();
    if (!list) {
      results.replaceChildren();
      return;
    }
    const query = byId("price-list-search").value;
    const found = searchPriceItems(list.items, query);
    if (!query.trim()) {
      results.replaceChildren();
      status.textContent = `Постачальник: ${list.supplier}. Дата прайса: ${list.fileDate}. Валюта: ${list.currency}. Категорія: ${list.category}. Позицій: ${list.items.length}. Введіть артикул або слова з назви.`;
      return;
    }
    const materialOptions = projectResources.materials
      .map((material) => `<option value="${escapeHtmlText(material.code)}">${escapeHtmlText(material.name)}</option>`).join("");
    results.innerHTML = found.items.length
      ? `<table><thead><tr><th>Артикул</th><th>Назва</th><th>Група</th><th>Ціна, ${escapeHtmlText(list.currency)}</th><th>Од.</th><th>У FURNIX</th></tr></thead><tbody>${found.items.map((item) => `<tr>
        <td>${escapeHtmlText(item.article)}</td>
        <td>${escapeHtmlText(item.name)}</td>
        <td>${escapeHtmlText(item.group || "")}</td>
        <td>${item.price === null ? "немає ціни" : escapeHtmlText(item.price)}</td>
        <td>${item.unit === null ? "не вказана" : escapeHtmlText(item.unit)}</td>
        <td>${priceItemAssignable(item)
          ? `<select data-price-material aria-label="Матеріал для артикула ${escapeHtmlText(item.article)}">${materialOptions}</select><button type="button" data-price-assign="${escapeHtmlText(item.article)}">Призначити матеріалу</button>`
          : "—"}</td>
      </tr>`).join("")}</tbody></table>`
      : "<p>Нічого не знайдено.</p>";
    status.textContent = `Постачальник: ${list.supplier}. Дата прайса: ${list.fileDate}. Валюта: ${list.currency}. Позицій без ціни: ${list.items.filter(item => item.price === null).length}. Знайдено: ${found.total}${found.total > found.items.length ? `, показані перші ${found.items.length}` : ""}.`;
  } catch (error) {
    results.replaceChildren();
    status.textContent = `Помилка прайс-листа: ${error.message}.`;
  }
}

byId("price-import-file").addEventListener("change", () => {
  pendingImportedPrice = null;
  byId("price-import-accept").disabled = true;
  byId("price-import-preview-result").replaceChildren();
  byId("price-import-status").textContent = "Файл вибрано. Натисніть «Попередній перегляд імпорту».";
});
byId("price-import-preview").addEventListener("click", async () => {
  try {
    const file = byId("price-import-file").files?.[0];
    if (!file) throw new Error("Виберіть CSV-файл прайса.");
    const mapping = Object.fromEntries([
      ["article", byId("price-import-article-column").value.trim()],
      ["name", byId("price-import-name-column").value.trim()],
      ["price", byId("price-import-price-column").value.trim()],
      ["unit", byId("price-import-unit-column").value.trim()],
      ["category", byId("price-import-category-column").value.trim()],
    ].filter(([, value]) => value));
    const result = previewPriceCsv(await file.text(), mapping);
    const host = byId("price-import-preview-result");
    host.replaceChildren();
    for (const row of result.preview.slice(0, 100)) {
      const line = document.createElement("p");
      line.textContent = `Рядок ${row.line}: ${row.errors.length ? `Помилки — ${row.errors.join("; ")}` : `${row.item.article} · ${row.item.name} · ${row.item.price} · ${row.item.unit}`}`;
      line.className = row.errors.length ? "error" : "note";
      host.append(line);
    }
    pendingImportedPrice = result.accepted ? {
      text: await file.text(),
      mapping,
      supplier: byId("price-import-supplier").value.trim() || "Не вказаний постачальник",
      currency: byId("price-import-currency").value.trim() || "UAH",
      date: byId("price-import-date").value || new Date().toISOString().slice(0, 10),
    } : null;
    byId("price-import-accept").disabled = !pendingImportedPrice;
    byId("price-import-status").textContent = result.accepted
      ? `Перегляд пройдено: прийме ${result.preview.length} рядків. Попередній прайс змінюється лише після натискання «Прийняти прайс».`
      : `Імпорт відхилено. Кількість проблемних рядків: ${result.errors.length}. Діючий прайс не змінено.`;
  } catch (error) {
    pendingImportedPrice = null;
    byId("price-import-accept").disabled = true;
    byId("price-import-status").textContent = `Не вдалося підготувати прайс: ${error.message}`;
  }
});
byId("price-import-accept").addEventListener("click", () => {
  try {
    if (!pendingImportedPrice) throw new Error("Спочатку підтвердьте валідний попередній перегляд.");
    const price = importPriceCsv(pendingImportedPrice.text, pendingImportedPrice.mapping,
      pendingImportedPrice.supplier, pendingImportedPrice.currency, pendingImportedPrice.date);
    projectResources.importedPrices = {
      ...(projectResources.importedPrices || {}),
      [price.supplier]: price,
    };
    editResources(resources => { resources.importedPrices = structuredClone(projectResources.importedPrices); });
    localStorage.setItem(PRICES_STORAGE_KEY, JSON.stringify(projectResources.importedPrices));
    pendingImportedPrice = null;
    byId("price-import-accept").disabled = true;
    byId("price-import-status").textContent =
      `Прайс постачальника «${price.supplier}» прийнято: ${price.items.length} позицій, ${price.currency}, дата ${price.fileDate}.`;
  } catch (error) {
    byId("price-import-status").textContent = `Прайс не прийнято: ${error.message}. Діючий прайс збережено.`;
  }
});

function loadImportedStage4State() {
  try {
    const suppliers = JSON.parse(localStorage.getItem(SUPPLIERS_STORAGE_KEY) || "[]");
    if (Array.isArray(suppliers)) projectResources.supplierProfiles = [
      ...(projectResources.supplierProfiles || []).filter(item => !suppliers.some(saved => saved.id === item.id)),
      ...suppliers,
    ];
  } catch (_) {}
  try {
    const prices = JSON.parse(localStorage.getItem(PRICES_STORAGE_KEY) || "{}");
    if (prices && typeof prices === "object") projectResources.importedPrices = {
      ...(projectResources.importedPrices || {}),
      ...prices,
    };
  } catch (_) {}
  try {
    const templates = JSON.parse(localStorage.getItem(HARDWARE_TEMPLATE_STORAGE_KEY) || "[]");
    if (Array.isArray(templates)) projectResources.hardwareTemplates = [
      ...(projectResources.hardwareTemplates || []).filter(item => !templates.some(saved => saved.id === item.id)),
      ...templates,
    ];
  } catch (_) {}
  renderHardwareTemplates();
}
loadImportedStage4State();

// Priced lines of one product. The drilling quantity is the number of calculated hinge holes.
function comparisonSpecification(product) {
  if (!product) return [];
  const installed = product.parameters?.constructionOptions?.hinges?.installation;
  const holes = installed ? getHingeInstallation(product).operations.length : 0;
  return [
    ...getProductParts(product).map(part => ({
      article: part.article || part.name,
      name: part.name,
      category: "Плити",
      quantity: part.count || 1,
    })),
    ...calculateHardwareBom(product).components.map(item => ({
      article: item.article || item.model || item.name,
      name: item.name || item.article || item.model,
      category: "Фурнітура",
      quantity: item.quantity || 1,
    })),
    ...(holes ? [{
      article: "Послуга свердління",
      name: "Свердління отворів під петлі та планки",
      category: "Свердління",
      quantity: holes,
    }] : []),
  ];
}

byId("compare-suppliers").addEventListener("click", () => {
  const specification = comparisonSpecification(selectedProduct());
  const suppliers = Object.keys(projectResources.importedPrices || {}).map(id => ({
    id,
    name: id,
  }));
  const comparison = compareSupplierCosts({
    specification,
    suppliers,
    prices: projectResources.importedPrices || {},
  });
  byId("supplier-comparison").innerHTML = comparison.map(row => `
    ${projectResources.importedPrices?.[row.supplierId]
      ? `<p class="note">Тестові дані постачальника: прайс «${escapeHtmlText(row.supplierId)}», дата ${escapeHtmlText(projectResources.importedPrices[row.supplierId].fileDate)}, валюта ${escapeHtmlText(projectResources.importedPrices[row.supplierId].currency)}.</p>`
      : ""}
    <p><strong>${escapeHtmlText(row.supplierName)}</strong>: ${row.status === "complete" ? "повна сума" : "часткова сума"}
    ${row.status === "partial" ? `Відомо ${row.knownAmount} ${row.currency}; пропусків: ${row.missing.length}.`
      : `${row.total} ${row.currency}.`}</p>
    ${row.missing.map(item => `<p class="error">Пропуск: ${escapeHtmlText(item.article)} · ${escapeHtmlText(item.name)} · ${escapeHtmlText(item.reason)}</p>`).join("")}
  `).join("");
});

async function assignPriceItemToMaterial(article, materialCode) {
  const list = await selectedPriceList();
  const item = list?.items.find((candidate) => candidate.article === article);
  const status = byId("price-list-status");
  const row = byId("material-catalog").querySelector(`tr[data-material="${CSS.escape(materialCode)}"]`);
  if (!item || !priceItemAssignable(item) || !row) {
    status.textContent = "Позицію не можна призначити матеріалу: потрібна плита з ціною за лист і форматом у назві.";
    return;
  }
  const fields = priceItemMaterialFields(item, list);
  for (const [field, value] of Object.entries(fields)) {
    const input = row.querySelector(`[data-field="${field}"]`);
    if (input) input.value = String(value);
  }
  const material = projectResources.materials.find((candidate) => candidate.code === materialCode);
  const usedThicknesses = [...new Set(products.flatMap((product) => getProductParts(product)
    .filter((part) => projectMaterialCode(product, part) === materialCode)
    .map((part) => part.thickness)))];
  const thicknessNote = usedThicknesses.length && !usedThicknesses.includes(item.attributes.thickness)
    ? `\nУвага: у прайсі товщина ${item.attributes.thickness} мм, а деталі проєкту з цього матеріалу мають товщину ${usedThicknesses.join(", ")} мм. Перевірте, чи ту позицію вибрано.`
    : "";
  status.textContent = `Матеріал «${material?.name || materialCode}»: підставлені ціна ${item.price} ${list.currency} за лист, формат ${item.attributes.sheetWidth}×${item.attributes.sheetLength} мм, постачальник ${list.supplier}, джерело — арт. ${item.article}, дата файлу ${list.fileDate}. Статус ціни — «Потребує перевірки». Натисніть «Зберегти ресурси та налаштування», щоб записати зміни в проєкт.${thicknessNote}`;
}

byId("price-list-select").addEventListener("change", renderPriceListResults);
byId("price-list-search").addEventListener("input", () => {
  clearTimeout(priceListSearchTimer);
  priceListSearchTimer = setTimeout(renderPriceListResults, 200);
});
byId("price-list-search").addEventListener("keydown", (event) => {
  if (event.key === "Enter") event.preventDefault();
});
byId("price-list-results").addEventListener("click", (event) => {
  const button = event.target.closest("[data-price-assign]");
  if (!button) return;
  const materialCode = button.parentElement.querySelector("[data-price-material]").value;
  assignPriceItemToMaterial(button.dataset.priceAssign, materialCode);
});
loadPriceListIndex();
loadAdditionalHardwareCatalogs();
referenceCatalogPanel.load().then(() => {
  interfaceBomPanel.refreshInterfaceBom();
  countertopPanel.refresh();
});

function readResourceForm() {
  const form = byId("resource-form");
  const number = (name) => Number(form.elements.namedItem(name).value);
  const cutSettings = {
    trim: number("trim"),
    minRemnant: number("minRemnant"),
    machineLength: number("machineLength"),
    machineWidth: number("machineWidth"),
  };
  if (!Object.values(cutSettings).every(Number.isFinite) ||
      cutSettings.trim < 0 || cutSettings.trim > 100 ||
      cutSettings.minRemnant < 0 || cutSettings.minRemnant > 3000 ||
      cutSettings.machineLength < 0 || cutSettings.machineLength > 10000 ||
      cutSettings.machineWidth < 0 || cutSettings.machineWidth > 10000) {
    throw new Error("Перевірте припуск, мінімальний залишок та обмеження верстата.");
  }
  const materials = [...byId("material-catalog").querySelectorAll("tbody tr")].map((row) => {
    const values = Object.fromEntries([...row.querySelectorAll("[data-field]")].map((input) =>
      [input.dataset.field, input.value.trim()]));
    const price = values.price === "" ? "" : Number(values.price);
    const sheetWidth = values.sheetWidth === "" ? 0 : Number(values.sheetWidth);
    const sheetLength = values.sheetLength === "" ? 0 : Number(values.sheetLength);
    const thickness = values.thickness === "" ? 0 : Number(values.thickness);
    if (!values.name || values.name.length > 120 ||
        !Number.isFinite(thickness) || thickness < 0 || thickness > 100 ||
        !materialColorPattern.test(values.color)) {
      throw new Error(`Матеріал «${row.dataset.material}»: перевірте назву, товщину (0–100 мм) і колір.`);
    }
    if (!values.unit || values.unit.length > 20 || values.currency.length > 8 ||
        values.supplier.length > 120 || values.technology.length > 200 ||
        values.priceSource.length > 500 ||
        (values.priceDate && !/^\d{4}-\d{2}-\d{2}$/.test(values.priceDate)) ||
        (values.priceValidUntil && !/^\d{4}-\d{2}-\d{2}$/.test(values.priceValidUntil)) ||
        !["needs-review", "confirmed", "expired"].includes(values.priceStatus) ||
        (price !== "" && (!Number.isFinite(price) || price < 0)) ||
        !Number.isFinite(sheetWidth) || !Number.isFinite(sheetLength) ||
        sheetWidth < 0 || sheetWidth > 10000 || sheetLength < 0 || sheetLength > 10000 ||
        !["directional", "none"].includes(values.grain)) {
      throw new Error("Перевірте одиниці, валюту, постачальника, ціну та технічні властивості матеріалу.");
    }
    const source = projectResources.materials.find((item) => item.code === row.dataset.material);
    return {
      ...source,
      code: row.dataset.material,
      name: values.name,
      thickness,
      color: values.color.toLowerCase(),
      unit: values.unit,
      currency: values.currency,
      supplier: values.supplier,
      price,
      priceSource: values.priceSource,
      priceDate: values.priceDate,
      priceValidUntil: values.priceValidUntil,
      priceStatus: values.priceStatus,
      grain: values.grain,
      sheetWidth,
      sheetLength,
      technology: values.technology,
    };
  });
  const codes = materials.map((material) => material.code);
  if (!codes.includes("hdf")) throw new Error("Матеріал hdf потрібен для задніх стінок і не може бути видалений.");
  const used = [...new Set(products.flatMap((product) =>
    getProductParts(product).map((part) => projectMaterialCode(product, part))))];
  const missing = used.filter((code) => !codes.includes(code) &&
    projectResources.materials.some((material) => material.code === code));
  if (missing.length) {
    throw new Error(`Матеріал ${missing.map((code) => `«${code}»`).join(", ")} використовується в проєкті й не може бути видалений. Спочатку змініть матеріал корпусів і деталей.`);
  }
  const remnants =form.elements.namedItem("remnants").value.split(/\r?\n/)
    .map((line) => line.trim()).filter(Boolean).map((line, index) => {
      const [material, thicknessText, widthText, lengthText] = line.split(",").map((value) => value.trim());
      const thickness = Number(thicknessText), width = Number(widthText), length = Number(lengthText);
      if (!materials.some((item) => item.code === material) ||
          ![thickness, width, length].every(Number.isFinite) ||
          thickness <= 0 || thickness > 100 || width <= 0 || width > 10000 ||
          length <= 0 || length > 10000) {
        throw new Error(`Некоректний залишок «${line}». Формат: код,товщина,ширина,довжина.`);
      }
      return { id: `remnant-${index + 1}-${material}-${thickness}-${width}-${length}`, material, thickness, width, length };
    });
  if (remnants.some((item) =>
    (cutSettings.machineWidth && item.width > cutSettings.machineWidth) ||
    (cutSettings.machineLength && item.length > cutSettings.machineLength))) {
    throw new Error("Розмір уведеного залишку перевищує задані обмеження верстата.");
  }
  return { cutSettings, materials, remnants };
}

function saveSupplierProfile() {
  // The profile fields sit inside the resource form: the browser drops a nested <form>, so the
  // button's own form is the one that holds them.
  const form = byId("supplier-profile-form") ?? byId("supplier-profile-save")?.form;
  if (!form) return;
  const parseList = (value) => value.split(",").map((item) => item.trim()).filter(Boolean);
  const profile = {
    ...(projectResources.supplierProfile || defaultSupplierProfile()),
    id: String(form.elements.namedItem("supplier-id").value || "custom-supplier").trim() || "custom-supplier",
    name: String(form.elements.namedItem("supplier-name").value || "").trim() || "Новий підрядник",
    country: String(form.elements.namedItem("supplier-country").value || "").trim() || "Не вказано",
    orderChannel: String(form.elements.namedItem("supplier-order").value || "").trim() || "Не вказано",
    status: String(form.elements.namedItem("supplier-status").value || "needs-confirmation").trim(),
    services: parseList(form.elements.namedItem("supplier-services").value),
    acceptedFormats: parseList(form.elements.namedItem("supplier-formats").value),
    lastVerifiedAt: String(form.elements.namedItem("supplier-last-verified").value || "").trim(),
    sources: parseList(form.elements.namedItem("supplier-sources").value).map((item) => {
      const normalized = /^https?:\/\//i.test(item) ? item : `https://${item}`;
      return normalized;
    }),
  };
  if (!validSupplierProfile(profile)) {
    throw new Error("Перевірте поля профілю: id, назва, країна, канал, послуги та посилання мають бути коректними.");
  }
  editResources((resources) => { resources.supplierProfile = profile; });
  renderSupplierProfile();
  renderEstimateHistory();
  byId("resource-status").textContent = `Профіль підрядника ${profile.name} збережений. Він не вважається виробничо підтвердженим без перевірки актуальної документації та тарифів.`;
  byId("resource-status").className = "note";
}

function renderSupplierProfile() {
  const profile = projectResources.supplierProfile || defaultSupplierProfile();
  byId("supplier-profile").innerHTML = `
    <h3>Профіль підрядника</h3>
    <form id="supplier-profile-form">
      <label>Ідентифікатор профілю
        <input name="supplier-id" value="${escapeHtmlText(profile.id)}" maxlength="80">
      </label>
      <label>Назва підрядника
        <input name="supplier-name" value="${escapeHtmlText(profile.name)}" maxlength="120">
      </label>
      <label>Країна
        <input name="supplier-country" value="${escapeHtmlText(profile.country)}" maxlength="80">
      </label>
      <label>Канал замовлення
        <input name="supplier-order" value="${escapeHtmlText(profile.orderChannel)}" maxlength="120">
      </label>
      <label>Статус
        <select name="supplier-status">
          <option value="needs-confirmation" ${profile.status === "needs-confirmation" ? "selected" : ""}>Потрібно підтвердити</option>
          <option value="verified" ${profile.status === "verified" ? "selected" : ""}>Підтверджений</option>
          <option value="ready-for-test" ${profile.status === "ready-for-test" ? "selected" : ""}>Готовий до пілота</option>
          <option value="inactive" ${profile.status === "inactive" ? "selected" : ""}>Неактивний</option>
        </select>
      </label>
      <label>Послуги (через кому)
        <input name="supplier-services" value="${escapeHtmlText(profile.services.join(", "))}" maxlength="500">
      </label>
      <label>Підтримувані формати (через кому)
        <input name="supplier-formats" value="${escapeHtmlText(profile.acceptedFormats.join(", "))}" maxlength="500">
      </label>
      <label>Дата останньої перевірки
        <input name="supplier-last-verified" type="date" value="${escapeHtmlText(profile.lastVerifiedAt || "")}">
      </label>
      <label>Посилання довідки (через кому)
        <input name="supplier-sources" value="${escapeHtmlText(profile.sources.join(", "))}" maxlength="1200">
      </label>
      <button type="button" id="supplier-profile-save">Зберегти профіль</button>
    </form>
    <p class="unverified">Чернетка · дані фірми вважаються підтвердженими лише після звірки з реальним профілем підрядника та актуальними документами.</p>
    <p>Публічно заявлені послуги: ${profile.services.map(escapeHtmlText).join(", ")}. Канал: ${escapeHtmlText(profile.orderChannel)}.</p>
    <p>У довідці опублікований CSV-формат списку деталей; перед виробничим замовленням звірте імпорт і правила в кабінеті підрядника. FURNIX не надсилає замовлення автоматично.</p>
    <p>Джерела довідки: ${profile.sources.map((url, index) =>
    `<a href="${escapeHtmlText(url)}" target="_blank" rel="noopener noreferrer">Джерело ${index + 1}</a>`).join(" · ")}</p>`;
  byId("supplier-profile-save")?.addEventListener("click", saveSupplierProfile);
}
const selectedEstimateIds = new Set();

function renderEstimateHistory() {
  const root = byId("estimate-history");
  if (!root) return;
  const storedIds = new Set(projectResources.estimates.map((estimate) => estimate.id));
  for (const id of selectedEstimateIds) if (!storedIds.has(id)) selectedEstimateIds.delete(id);
  const archiveButton = byId("estimate-archive-selected");
  if (archiveButton) {
    archiveButton.textContent = `Архівувати вибрані (${selectedEstimateIds.size})`;
    archiveButton.disabled = !selectedEstimateIds.size;
  }
  root.replaceChildren(...projectResources.estimates.slice().reverse().map((estimate) => {
    const row = document.createElement("article");
    row.className = "estimate-row";
    const totals = estimate.totals.length
      ? estimate.totals.map(({ currency, amount }) => `${amount.toFixed(2)} ${currency}`).join(" · ")
      : "Немає розрахованої вартості";
    row.innerHTML = `<strong>Кошторис v${estimate.revision} · ${escapeHtmlText(new Date(estimate.createdAt).toLocaleString())}</strong>
      <span>${estimate.status === "materials-priced"
    ? "Листові матеріали оцінені; кошторис не повний"
    : "Чернетка з прогалинами"} · ${escapeHtmlText(totals)}</span>
      <label><input type="checkbox" data-select-estimate="${escapeHtmlText(estimate.id)}"${selectedEstimateIds.has(estimate.id) ? " checked" : ""}> вибрати</label>
      <button type="button" data-export-estimate="${escapeHtmlText(estimate.id)}">Скачати JSON</button>
      <button type="button" data-archive-estimate="${escapeHtmlText(estimate.id)}">В архів</button>`;
    return row;
  }));
}

// One archive file per project: the chosen versions of its estimate history, oldest first.
function estimateArchiveFile(estimates, now = new Date()) {
  const ordered = estimates.slice().sort((a, b) => a.revision - b.revision);
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const versions = ordered.length === 1 ? `v${ordered[0].revision}` : `v${ordered[0].revision}-v${ordered.at(-1).revision}`;
  return {
    name: `furnix-estimates-archive-${versions}-${date}.json`,
    data: JSON.stringify({
      format: "furnix.estimate-archive",
      version: 1,
      archivedAt: now.toISOString(),
      project: {
        products: products.map((product) => product.name),
        revisions: ordered.map((estimate) => estimate.revision),
      },
      estimates: ordered,
    }, null, 2),
  };
}

function estimateArchiveMessage(estimates, fileName, remove) {
  const versions = estimates.slice().sort((a, b) => a.revision - b.revision)
    .map((estimate) => `v${estimate.revision} від ${new Date(estimate.createdAt).toLocaleString()}`);
  return `Архівувати ${estimates.length === 1 ? "кошторис" : `кошториси проєкту (${estimates.length} шт.)`} у файл ${fileName}?\n\n${versions.join("\n")}\n\n${remove
    ? "Після скачування ці кошториси будуть видалені з проєкту."
    : "Кошториси залишаться в проєкті."}`;
}

// Asks before every archive; returns a status line, or "" when the user declined.
function archiveEstimates(ids, remove) {
  const chosen = projectResources.estimates.filter((estimate) => ids.includes(estimate.id));
  if (!chosen.length) throw new Error("Виберіть хоча б один кошторис для архіву.");
  const file = estimateArchiveFile(chosen);
  if (!confirm(estimateArchiveMessage(chosen, file.name, remove))) return "";
  downloadFile(file.name, file.data, "application/json");
  const versions = chosen.map((estimate) => `v${estimate.revision}`).join(", ");
  if (remove) {
    editResources((resources) => {
      resources.estimates = resources.estimates.filter((estimate) => !ids.includes(estimate.id));
    });
  }
  for (const id of ids) selectedEstimateIds.delete(id);
  return `В архів ${file.name}: ${versions}.${remove
    ? " Кошториси видалені з проєкту; збережіть проєкт JSON, щоб записати зміну на диск."
    : " Кошториси залишилися в проєкті."}`;
}

function sheetPriceUnit(unit) {
  return ["лист", "аркуші", "аркушів", "sheet", "sheets"].includes(unit.trim().toLowerCase());
}

const estimateLimit = 50;

// Versions that adding one more estimate pushes out of the stored history.
function estimatesRemovedOnAdd(estimates, limit = estimateLimit) {
  return estimates.slice(0, Math.max(0, estimates.length + 1 - limit));
}

function estimateRemovalMessage(removed) {
  const oldest = removed[0];
  return `У проєкті зберігається не більше ${estimateLimit} кошторисів. Найстаріший кошторис від ${new Date(oldest.createdAt).toLocaleString()} (v${oldest.revision}) буде видалений.${removed.length > 1 ? ` Усього видаляється кошторисів: ${removed.length}.` : ""}\n\nСпочатку скачати старі кошториси файлом?\nOK — скачати та продовжити, Скасувати — продовжити без скачування.`;
}

function estimateFile(estimate) {
  return {
    name: `furnix-estimate-v${estimate.revision}.json`,
    data: JSON.stringify({ format: "furnix.estimate", version: 1, estimate }, null, 2),
  };
}

// beforeRemove(removed) is called only when the new version pushes old ones out of the history.
function makeEstimate(beforeRemove = () => {}) {
  if (cutPlanSignature !== currentCutSignature() || !cutPlanResult.length) {
    throw new Error("Кошторис за матеріалами можна зафіксувати лише після актуального розрахунку розкрою.");
  }
  const { materials, cutSettings } = readResourceForm();
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const sheetCounts = new Map();
  for (const sheet of cutPlanResult) {
    if (sheet.kind !== "board") continue;
    const key = `${sheet.material}|${sheet.thickness}|${sheet.width}|${sheet.length}`;
    sheetCounts.set(key, (sheetCounts.get(key) || 0) + 1);
  }
  const lines = [...sheetCounts].map(([key, quantity]) => {
    const [materialCode, thickness, width, length] = key.split("|");
    const material = materials.find((item) => item.code === materialCode);
    if (!material) throw new Error(`Матеріал «${materialCode}» відсутній у каталозі.`);
    const expiredByDate = material.priceValidUntil && material.priceValidUntil < today;
    const priceStatus = expiredByDate ? "expired" : (material.priceStatus || "needs-review");
    const unitPrice = material.price !== "" && sheetPriceUnit(material.unit) ? material.price : null;
    const currency = material.currency.trim();
    const priced = unitPrice !== null && currency.length > 0 && priceStatus !== "expired";
    return {
      materialCode,
      name: material.name,
      thicknessMm: Number(thickness),
      sheetSizeMm: [Number(width), Number(length)],
      quantity,
      unit: material.unit,
      unitPrice,
      currency,
      amount: priced ? Math.round(quantity * unitPrice * 100) / 100 : null,
      priceStatus,
      supplier: material.supplier,
      priceSource: material.priceSource || "",
      priceDate: material.priceDate || "",
      priceValidUntil: material.priceValidUntil || "",
      excludedReason: priced ? "" : (priceStatus === "expired"
        ? "Ціна прострочена; вона збережена у знімку, але виключена з поточної суми."
        : unitPrice === null
          ? "Потрібна ціна за лист; інша одиниця не перераховується автоматично."
          : "Не вказана валюта."),
    };
  });
  const currencies = [...new Set(lines.filter((line) => line.amount !== null).map((line) => line.currency))];
  const totals = currencies.map((currency) => ({
    currency,
    amount: Math.round(lines.filter((line) => line.currency === currency)
      .reduce((sum, line) => sum + (line.amount || 0), 0) * 100) / 100,
  }));
  const allPriced = lines.length > 0 && lines.every((line) =>
    line.amount !== null && line.priceStatus === "confirmed" && line.priceSource && line.priceDate);
  const revision = (projectResources.estimates.at(-1)?.revision || 0) + 1;
  const estimate = {
    id: `estimate-${Date.now()}-${revision}`,
    revision,
    createdAt: new Date().toISOString(),
    status: allPriced ? "materials-priced" : "incomplete",
    supplierProfile: structuredClone(projectResources.supplierProfile || defaultSupplierProfile()),
    project: {
      products: structuredClone(products),
      settings: {
        sheet: byId("sheet").value,
        kerf: Number(byId("kerf").value),
        edgeThickness: Number(byId("edgeThickness").value),
      },
      cutSettings: structuredClone(cutSettings),
      cutPlan: structuredClone(cutPlanResult),
      materialPrices: structuredClone(materials),
    },
    lines,
    totals,
    exclusions: [
      "Крайка та послуги розкрою, присадки, фрезерування не оцінені.",
      "Не включені фурнітура, доставка, податки та знижки.",
      "Профіль ВІЯР не підтверджує формат імпорту, ціни чи умови конкретної філії.",
    ],
  };
  const removed = estimatesRemovedOnAdd(projectResources.estimates);
  if (removed.length) beforeRemove(removed);
  editResources((resources) => {
    resources.estimates = [...(resources.estimates || []), estimate].slice(-estimateLimit);
  });
  return estimate;
}

function projectSnapshot() {
  return {
    products: structuredClone(products),
    ...(projectResources.countertop ? { countertop: structuredClone(projectResources.countertop) } : {}),
    resources: structuredClone({
      cutSettings: projectResources.cutSettings,
      collisionSettings: projectResources.collisionSettings,
      environmentZones: projectResources.environmentZones,
      assemblyPlan: projectResources.assemblyPlan,
      materials: projectResources.materials,
      remnants: projectResources.remnants,
      supplierProfile: projectResources.supplierProfile,
      liftCalculations: projectResources.liftCalculations,
      liftSpecificationItems: projectResources.liftSpecificationItems,
      drawerSelections: projectResources.drawerSelections,
      supplierProfiles: projectResources.supplierProfiles,
      importedPrices: projectResources.importedPrices,
      hardwareTemplates: projectResources.hardwareTemplates,
    }),
    settings: {
      sheet: byId("sheet").value,
      kerf: Number(byId("kerf").value),
      edgeThickness: Number(byId("edgeThickness").value),
    },
  };
}

function validSupplierProfile(profile) {
  return profile && typeof profile.id === "string" && profile.id.length > 0 && profile.id.length <= 120 &&
    typeof profile.name === "string" && profile.name.length > 0 && profile.name.length <= 120 &&
    typeof profile.country === "string" && profile.country.length > 0 && profile.country.length <= 80 &&
    typeof profile.orderChannel === "string" && profile.orderChannel.length > 0 && profile.orderChannel.length <= 120 &&
    ["needs-confirmation", "verified", "ready-for-test", "inactive"].includes(profile.status || "needs-confirmation") &&
    Array.isArray(profile.services) && profile.services.length > 0 && profile.services.length <= 20 &&
    profile.services.every((service) => typeof service === "string" && service.length > 0 && service.length <= 100) &&
    Array.isArray(profile.acceptedFormats) && profile.acceptedFormats.length > 0 && profile.acceptedFormats.length <= 30 &&
    profile.acceptedFormats.every((format) => typeof format === "string" && format.length > 0 && format.length <= 200) &&
    typeof profile.lastVerifiedAt === "string" &&
    Array.isArray(profile.sources) && profile.sources.length > 0 && profile.sources.length <= 20 &&
    profile.sources.every((source) => typeof source === "string" && /^https?:\/\/[^\s]+$/.test(source));
}
function validEstimate(estimate) {
  return estimate && typeof estimate.id === "string" && estimate.id.length <= 100 &&
    Number.isInteger(estimate.revision) && estimate.revision > 0 &&
    typeof estimate.createdAt === "string" && !Number.isNaN(Date.parse(estimate.createdAt)) &&
    ["materials-priced", "incomplete"].includes(estimate.status) &&
    validSupplierProfile(estimate.supplierProfile) &&
    estimate.project && Array.isArray(estimate.project.products) &&
    estimate.project.products.length > 0 && estimate.project.products.length <= 100 &&
    estimate.project.products.every((product) => product?.type === "cabinet" &&
      typeof product.id === "string" && validCabinet(product.parameters)) &&
    estimate.project.settings &&
    ["2800x2070", "2750x1830", "2440x1220"].includes(estimate.project.settings.sheet) &&
    Number.isFinite(estimate.project.settings.kerf) &&
    [0.4, 2].includes(estimate.project.settings.edgeThickness) &&
    Array.isArray(estimate.project.cutPlan) && estimate.project.cutPlan.length <= 500 &&
    Array.isArray(estimate.project.materialPrices) && estimate.project.materialPrices.length <= 100 &&
    Array.isArray(estimate.lines) && estimate.lines.length <= 1000 &&
    estimate.lines.every((line) => line && typeof line.materialCode === "string" &&
      typeof line.name === "string" && Number.isFinite(line.quantity) && line.quantity >= 0 &&
      typeof line.unit === "string" && (line.unitPrice === null ||
        (Number.isFinite(line.unitPrice) && line.unitPrice >= 0)) &&
      (line.amount === null || (Number.isFinite(line.amount) && line.amount >= 0)) &&
      typeof line.currency === "string" && ["needs-review", "confirmed", "expired"].includes(line.priceStatus) &&
      (line.priceValidUntil === undefined || typeof line.priceValidUntil === "string")) &&
    Array.isArray(estimate.totals) && estimate.totals.length <= 10 &&
    estimate.totals.every((total) => typeof total.currency === "string" &&
      Number.isFinite(total.amount) && total.amount >= 0) &&
    Array.isArray(estimate.exclusions) && estimate.exclusions.length <= 30 &&
    estimate.exclusions.every((item) => typeof item === "string" && item.length <= 500);
}

function validLiftCandidate(candidate) {
  return candidate && typeof candidate.modelName === "string" && candidate.modelName.length <= 160 &&
    (candidate.article === null || typeof candidate.article === "string") &&
    (candidate.quantity === null || (Number.isInteger(candidate.quantity) && candidate.quantity > 0 && candidate.quantity <= 100)) &&
    (candidate.unit === undefined || typeof candidate.unit === "string") &&
    (candidate.range === undefined || typeof candidate.range === "string");
}
function validLiftCalculation(item) {
  return item && typeof item.id === "string" && item.id.length > 0 && item.id.length <= 120 &&
    typeof item.createdAt === "string" && !Number.isNaN(Date.parse(item.createdAt)) &&
    typeof item.system === "string" && item.system.length <= 80 &&
    typeof item.systemName === "string" && item.systemName.length <= 120 &&
    typeof item.title === "string" && item.title.length <= 200 &&
    typeof item.status === "string" && item.status.length <= 60 &&
    typeof item.summary === "string" && item.summary.length <= 1000 &&
    item.inputs && typeof item.inputs === "object" && !Array.isArray(item.inputs) &&
    Array.isArray(item.candidates) && item.candidates.length > 0 && item.candidates.length <= 100 &&
    item.candidates.every(validLiftCandidate) && validLiftCandidate(item.candidate);
}
function validLiftSpecificationItem(item) {
  return item && typeof item.id === "string" && item.id.length > 0 && item.id.length <= 120 &&
    (item.calculationId === null || typeof item.calculationId === "string") &&
    typeof item.system === "string" && item.system.length <= 80 &&
    typeof item.systemName === "string" && item.systemName.length <= 120 &&
    typeof item.modelName === "string" && item.modelName.length <= 160 &&
    (item.article === null || typeof item.article === "string") &&
    typeof item.summary === "string" && item.summary.length <= 1000 &&
    Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 100 &&
    typeof item.unit === "string" && item.unit.length <= 40 &&
    typeof item.addedAt === "string" && !Number.isNaN(Date.parse(item.addedAt));
}

function validResourceBundle(resources) {
  if (!resources || typeof resources !== "object" || !Array.isArray(resources.materials) ||
      !Array.isArray(resources.remnants) || resources.remnants.length > 2000) return false;
  if ((resources.supplierProfile !== undefined && !validSupplierProfile(resources.supplierProfile)) ||
      (resources.estimates !== undefined &&
        (!Array.isArray(resources.estimates) || resources.estimates.length > estimateLimit ||
          !resources.estimates.every(validEstimate)))) return false;
  if ((resources.liftCalculations !== undefined &&
      (!Array.isArray(resources.liftCalculations) || resources.liftCalculations.length > 500 ||
        !resources.liftCalculations.every(validLiftCalculation))) ||
      (resources.liftSpecificationItems !== undefined &&
        (!Array.isArray(resources.liftSpecificationItems) || resources.liftSpecificationItems.length > 1000 ||
          !resources.liftSpecificationItems.every(validLiftSpecificationItem)))) return false;
  if ((resources.collisionSettings !== undefined && !collisionSettingsValid(resources.collisionSettings)) ||
      (resources.environmentZones !== undefined &&
        (!Array.isArray(resources.environmentZones) || resources.environmentZones.length > 200 ||
          !resources.environmentZones.every(validEnvironmentZone))) ||
      (resources.assemblyPlan !== undefined && !validAssemblyPlan(resources.assemblyPlan))) return false;
  const settings = resources.cutSettings;
  if (!settings || !["trim", "minRemnant", "machineLength", "machineWidth"].every((key) =>
    Number.isFinite(settings[key]))) return false;
  if (settings.trim < 0 || settings.trim > 100 || settings.minRemnant < 0 || settings.minRemnant > 3000 ||
      settings.machineLength < 0 || settings.machineLength > 10000 ||
      settings.machineWidth < 0 || settings.machineWidth > 10000) return false;
  const codes = new Set();
  for (const material of resources.materials) {
    if (!material || typeof material.code !== "string" || !material.code ||
        !materialCodePattern.test(material.code) ||
        typeof material.name !== "string" || !material.name || material.name.length > 120 ||
        (material.thickness !== undefined &&
          (!Number.isFinite(material.thickness) || material.thickness < 0 || material.thickness > 100)) ||
        (material.color !== undefined && material.color !== "" &&
          (typeof material.color !== "string" || !materialColorPattern.test(material.color))) ||
        typeof material.unit !== "string" || !material.unit ||
        typeof material.currency !== "string" || typeof material.supplier !== "string" ||
        (material.priceSource !== undefined &&
          (typeof material.priceSource !== "string" || material.priceSource.length > 500)) ||
        (material.priceDate !== undefined &&
          (typeof material.priceDate !== "string" || (material.priceDate &&
            !/^\d{4}-\d{2}-\d{2}$/.test(material.priceDate)))) ||
          (material.priceValidUntil !== undefined &&
            (typeof material.priceValidUntil !== "string" || (material.priceValidUntil &&
              !/^\d{4}-\d{2}-\d{2}$/.test(material.priceValidUntil)))) ||
        (material.priceStatus !== undefined &&
          !["needs-review", "confirmed", "expired"].includes(material.priceStatus)) ||
        !["directional", "none"].includes(material.grain) ||
        (material.price !== "" && (!Number.isFinite(material.price) || material.price < 0)) ||
        !Number.isFinite(material.sheetWidth ?? 0) || (material.sheetWidth ?? 0) < 0 ||
        (material.sheetWidth ?? 0) > 10000 ||
        !Number.isFinite(material.sheetLength ?? 0) || (material.sheetLength ?? 0) < 0 ||
        (material.sheetLength ?? 0) > 10000 ||
        (material.technology !== undefined && typeof material.technology !== "string") ||
        codes.has(material.code)) return false;
    codes.add(material.code);
  }
  return resources.materials.length > 0 && resources.remnants.every((remnant) =>
    remnant && codes.has(remnant.material) && Number.isFinite(remnant.thickness) && remnant.thickness > 0 &&
    remnant.thickness <= 100 && Number.isFinite(remnant.width) && remnant.width > 0 &&
    remnant.width <= 10000 && Number.isFinite(remnant.length) && remnant.length > 0 && remnant.length <= 10000);
}

function validVersionSnapshot(snapshot) {
  return snapshot && Array.isArray(snapshot.products) &&
    (snapshot.countertop === undefined || !countertopError(snapshot.countertop)) &&
    snapshot.products.length <= 100 && validResourceBundle(snapshot.resources) &&
    snapshot.settings && ["2800x2070", "2750x1830", "2440x1220"].includes(snapshot.settings.sheet) &&
    Number.isFinite(snapshot.settings.kerf) && snapshot.settings.kerf >= 0 && snapshot.settings.kerf <= 12 &&
    [0.4, 2].includes(snapshot.settings.edgeThickness) &&
    snapshot.products.every((product) =>
      product?.type === "cabinet" && typeof product.id === "string" &&
      validCabinet(product.parameters) && validSourceInfo(product.sourceInfo) &&
      validCabinetPlacement(product) &&
      Array.isArray(product.customParts) &&
      product.customParts.every(validPart) && Array.isArray(product.hardwareComponents) &&
      product.hardwareComponents.every(validHardwareComponent) && Array.isArray(product.connections) &&
      product.overrides && typeof product.overrides === "object" && !Array.isArray(product.overrides) &&
      Object.entries(product.overrides).every(([partId, part]) => /^(part-|p1:)/.test(partId) && validPart(part)) &&
      product.connections.every((connection) => connection?.type === "confirmat-joint" &&
        typeof connection.id === "string" && typeof connection.partA === "string" &&
        typeof connection.partB === "string" && Number.isFinite(connection.edgeInset) &&
        Array.isArray(connection.componentIds)));
}

function runSelfChecks() {
  const results = [];
  const fallbackProduct = {
    id: "self-check-product",
    type: "cabinet",
    name: "Self check",
    parameters: {
      name: "Self check",
      width: 800,
      height: 720,
      depth: 600,
      thickness: 18,
      shelves: 2,
      divider: "yes",
      back: "yes",
      color: "white",
      doors: 2,
      drawers: 0,
    },
    x: 0,
    z: 0,
    customParts: [],
    connections: [],
    hardwareComponents: [],
    overrides: {},
  };
  const product = products[0] || fallbackProduct;
  const firstPartId = getProductParts(product)[0]?.id || "self-check-part";
  const samplePlan = {
    operations: [{
      id: "op-check-1",
      name: "Перевірка корпуса",
      kind: "install",
      productId: product.id,
      targetPartId: firstPartId,
      approach: "front",
      travel: 150,
      accessWidth: 100,
      accessHeight: 100,
      dependsOn: [],
    }],
  };
  const sampleMaterials = [{
    code: "oak",
    name: "Дуб натуральний ЛДСП",
    unit: "лист",
    currency: "UAH",
    supplier: "Тест",
    price: 1200,
    priceSource: "manual",
    priceDate: "2026-11-03",
    priceValidUntil: "2026-12-03",
    priceStatus: "confirmed",
    grain: "directional",
    sheetWidth: 2800,
    sheetLength: 2070,
    technology: "ЛДСП",
  }];
  const sampleBundle = {
    materials: sampleMaterials,
    remnants: [{ material: "oak", thickness: 18, width: 800, length: 1200 }],
    cutSettings: { trim: 5, minRemnant: 300, machineLength: 2800, machineWidth: 2070 },
    collisionSettings: defaultCollisionSettings(),
    environmentZones: [],
    assemblyPlan: samplePlan,
    supplierProfile: defaultSupplierProfile({ id: "pilot-supplier", name: "Тестовый поставщик", country: "Польша", orderChannel: "CSV" }),
    estimates: [],
  };
  const rotatedProduct = { ...fallbackProduct, x: 10, y: 5, z: 20, rotationY: 90 };
  const rotatedBox = transformCabinetBox({
    size: [100, 18, 200],
    center: [100, 30, 200],
  }, rotatedProduct);
  const customPanel = { length: 100, width: 50, thickness: 18, x: 20, y: 30, z: 40 };
  const expectedCustomPanels = new Map([
    [0, { center: [30, 35, 60], lengthAxis: [1, 0, 0], widthAxis: [0, 0, 1], bounds: [100, 18, 50] }],
    [90, { center: [50, 35, 0], lengthAxis: [0, 0, -1], widthAxis: [1, 0, 0], bounds: [50, 18, 100] }],
    [180, { center: [-10, 35, -20], lengthAxis: [-1, 0, 0], widthAxis: [0, 0, -1], bounds: [100, 18, 50] }],
    [270, { center: [-30, 35, 40], lengthAxis: [0, 0, 1], widthAxis: [-1, 0, 0], bounds: [50, 18, 100] }],
  ]);
  const customPanelChecks = [...expectedCustomPanels].every(([angle, expected]) => {
    const item = { ...fallbackProduct, x: 10, y: 5, z: 20, rotationY: angle };
    const box = panelBox(customPanel, item);
    const bounds = boundsOf(box);
    const localCenter = cabinetWorldToLocalPoint(item, box.center);
    return box.center.every((value, axis) => Math.abs(value - expected.center[axis]) < 0.001) &&
      box.axes[0].every((value, axis) => Math.abs(value - expected.lengthAxis[axis]) < 0.001) &&
      box.axes[2].every((value, axis) => Math.abs(value - expected.widthAxis[axis]) < 0.001) &&
      bounds.every((range, axis) => Math.abs(range.max - range.min - expected.bounds[axis]) < 0.001) &&
      localCenter.every((value, axis) => Math.abs(value - [20, 30, 40][axis]) < 0.001);
  });
  const expectedTransforms = new Map([
    [0, { point: [110, 35, 220], front: [0, 0, 1] }],
    [90, { point: [210, 35, -80], front: [1, 0, 0] }],
    [180, { point: [-90, 35, -180], front: [0, 0, -1] }],
    [270, { point: [-190, 35, 120], front: [-1, 0, 0] }],
  ]);
  const transformChecks = [...expectedTransforms].every(([angle, expected]) => {
    const item = { ...fallbackProduct, x: 10, y: 5, z: 20, rotationY: angle };
    const worldPoint = cabinetLocalToWorldPoint(item, [100, 30, 200]);
    const worldFront = cabinetLocalToWorldVector(item, [0, 0, 1]);
    const localPoint = cabinetWorldToLocalPoint(item, worldPoint);
    const localFront = cabinetWorldToLocalVector(item, worldFront);
    return worldPoint.every((value, axis) => Math.abs(value - expected.point[axis]) < 0.001) &&
      worldFront.every((value, axis) => Math.abs(value - expected.front[axis]) < 0.001) &&
      localPoint.every((value, axis) => Math.abs(value - [100, 30, 200][axis]) < 0.001) &&
      localFront.every((value, axis) => Math.abs(value - [0, 0, 1][axis]) < 0.001);
  });
  const movingProduct = {
    ...fallbackProduct,
    x: 10,
    y: 0,
    z: 20,
    rotationY: 90,
    parameters: { ...fallbackProduct.parameters, doors: 1, drawers: 1 },
  };
  const movingParts = generatedParts(movingProduct);
  const nearlyEqual = (a, b) => a.every((value, axis) => Math.abs(value - b[axis]) < 0.001);
  // Expected project directions of the cabinet's local +X (width) and +Z (front) axes.
  const quarterTurnAxes = new Map([
    [0, { width: [1, 0, 0], front: [0, 0, 1], leftSide: [-381, 360, 20] }],
    [90, { width: [0, 0, -1], front: [1, 0, 0], leftSide: [10, 360, 411] }],
    [180, { width: [-1, 0, 0], front: [0, 0, -1], leftSide: [401, 360, 20] }],
    [270, { width: [0, 0, 1], front: [-1, 0, 0], leftSide: [10, 360, -371] }],
  ]);
  const confirmatConnection = {
    partA: `part-${encodeURIComponent("Боковина левая")}`,
    partB: `part-${encodeURIComponent("Дно")}`,
    count: 2,
    edgeInset: 50,
  };
  const accessSettings = { ...defaultCollisionSettings(), toolAccessDepth: 100, toolAccessWidth: 40 };
  const unrotatedLayout = connectionPositions({ ...movingProduct, rotationY: 0 }, confirmatConnection);
  const quarterTurnResults = [...quarterTurnAxes].map(([angle, expected]) => {
    const item = { ...movingProduct, rotationY: angle };
    const parts = generatedParts(item);
    const leftSide = partBox(parts.find((part) => part.name === "Боковина левая"), item);
    const motions = getMotionAssemblies(item, defaultCollisionSettings());
    const door = motions.find((motion) => motion.kind === "door");
    const doorEntry = door?.parts[0];
    const doorOpen = doorEntry && motionPose(door, doorEntry, 1, { ...defaultCollisionSettings(), doorOpenAngle: 90 });
    const hingeSign = door?.hingeSide === "left" ? -1 : 1;
    const hingeEdge = (box) => box.center.map((value, axis) =>
      value + box.axes[0][axis] * hingeSign * box.size[0] / 2);
    const doorShift = doorOpen && doorOpen.center.map((value, axis) => value - doorEntry.box.center[axis]);
    const drawer = motions.find((motion) => motion.kind === "drawer");
    const drawerEntry = drawer?.parts.find((entry) => entry.part.name === "Шухляда 1 передня конструктивна стінка");
    const drawerOpen = drawerEntry && motionPose(drawer, drawerEntry, 1, { ...defaultCollisionSettings(), drawerExtension: 150 });
    const drawerShift = drawerOpen && drawerOpen.center.map((value, axis) => value - drawerEntry.box.center[axis]);
    const cabinetSides = ["Боковина левая", "Боковина правая"]
      .map((name) => partBox(parts.find((part) => part.name === name), item));
    const drawerSides = (drawer?.parts || []).filter((entry) => entry.part.orientation === "drawer-side");
    const layout = connectionPositions(item, confirmatConnection);
    const entries = layout.entries || [];
    return {
      side: nearlyEqual(leftSide.center, expected.leftSide) && nearlyEqual(leftSide.axes[0], expected.width),
      door: !!doorOpen &&
        cabinetWorldToLocalPoint(item, doorOpen.center)[2] > cabinetWorldToLocalPoint(item, doorEntry.box.center)[2] &&
        doorShift.reduce((sum, value, axis) => sum + value * expected.front[axis], 0) > 0 &&
        nearlyEqual(hingeEdge(doorOpen), hingeEdge(doorEntry.box)),
      drawer: !!drawerOpen && nearlyEqual(drawerShift, expected.front.map((value) => value * 150)) &&
        nearlyEqual(drawerOpen.axes[2], expected.front) && nearlyEqual(drawerOpen.size, drawerEntry.box.size),
      drawerSides: drawerSides.length === 2 && drawerSides.every((entry) => {
        const local = boundsOf(partLocalBox(entry.part, item));
        return entry.box.size[2] === entry.part.length && nearlyEqual(entry.box.axes[2], expected.front) &&
          local[0].min >= -400 + 18 && local[0].max <= 400 - 18 &&
          [0, 1].every((progress) => cabinetSides.every((side) =>
            !orientedBoxesIntersect(motionPose(drawer, entry, progress, { ...defaultCollisionSettings(), drawerExtension: 150 }), side)));
      }),
      hardware: entries.length === 2 && entries.every((entry, index) =>
        nearlyEqual(entry.direction, expected.width) &&
        nearlyEqual(entry.localStart, unrotatedLayout.entries[index].localStart) &&
        nearlyEqual(cabinetWorldToLocalPoint(item, entry.start), entry.localStart) &&
        Math.abs(entry.localStart[0] + 400) < 0.001),
      access: entries.length === 2 && entries.every((entry) => {
        const corridor = toolAccessCorridor(item, layout, entry, accessSettings);
        const localCenter = cabinetWorldToLocalPoint(item, corridor.center);
        return Math.abs(localCenter[0] + 450) < 0.001 && nearlyEqual(corridor.axes[0], expected.width) &&
          corridor.size[0] === 100;
      }),
    };
  });
  // Drawers with a divider and shelves: they stay in one section, below its shelves, also when extended.
  const drawerCabinet = {
    ...fallbackProduct,
    x: 10,
    y: 0,
    z: 20,
    parameters: { ...fallbackProduct.parameters, divider: true, shelves: 3, doors: 0, drawers: 2 },
  };
  const drawerExtensionSettings = { ...defaultCollisionSettings(), drawerExtension: 150 };
  const drawerPoses = (item) => getMotionAssemblies(item, defaultCollisionSettings())
    .filter((motion) => motion.kind === "drawer")
    .flatMap((motion) => motion.parts.flatMap((entry) =>
      [0, 1].map((progress) => motionPose(motion, entry, progress, drawerExtensionSettings))));
  const drawerLayoutResults = [0, 90, 180, 270].map((angle) => {
    const item = { ...drawerCabinet, rotationY: angle };
    const p = item.parameters;
    const parts = generatedParts(item);
    const boxOf = (name) => partBox(parts.find((part) => part.name === name), item);
    const drawerParts = parts.filter((part) => part.name.startsWith("Шухляда "));
    const poses = drawerPoses(item);
    const shelves = parts.filter((part) => part.name.startsWith("Полка ")).map((part) => partBox(part, item));
    const tallStack = { ...item, parameters: { ...p, divider: false, shelves: 0, drawers: 4 } };
    const withDoors = { ...item, parameters: { ...p, doors: 2 } };
    const doorParts = generatedParts(withDoors);
    const doorFront = cabinetWorldToLocalPoint(withDoors,
      partBox(doorParts.find((part) => part.name === "Фасад 1"), withDoors).center)[2];
    const drawerFront = cabinetWorldToLocalPoint(withDoors,
      partBox(doorParts.find((part) => part.name === "Шухляда 1 передня конструктивна стінка"), withDoors).center)[2];
    const hasIssue = (product, text) => drawerLayoutIssues(product).some((issue) => issue.includes(text));
    return {
      section: drawerParts.length === 12 && drawerParts.every((part) => {
        const local = boundsOf(partLocalBox(part, item));
        return local[0].min >= -p.width / 2 + p.thickness && local[0].max <= -p.thickness / 2;
      }) && poses.length === 24 && poses.every((pose) => !orientedBoxesIntersect(pose, boxOf("Перегородка 1"))) &&
        hasIssue(item, "секція для шухляд не задана") &&
        !hasIssue({ ...item, parameters: { ...p, divider: false } }, "секція для шухляд не задана"),
      shelves: shelves.length === 3 && poses.every((pose) => !shelves.some((box) => orientedBoxesIntersect(pose, box))) &&
        drawerPoses(tallStack).length === 48 &&
        drawerPoses(tallStack).every((pose) => !orientedBoxesIntersect(pose, partBox(generatedParts(tallStack)
          .find((part) => part.name === "Крыша"), tallStack))) &&
        drawerLayoutIssues(item).every((issue) => !issue.includes("полиці над зоною")),
      doors: doorFront > drawerFront && hasIssue(withDoors, "двері та шухляди в одному корпусі") &&
        !hasIssue(item, "двері та шухляди в одному корпусі"),
    };
  });
  // Menu bar on the live page: one open menu, switching, second click, outside click, Escape, command, nested menu.
  const menuChecks = (() => {
    const menus = topMenus();
    const [file, edit] = menus;
    const openNames = () => menus.filter((menu) => menu.open).map((menu) => menuSummary(menu).textContent);
    const ariaMatches = () => menus.every((menu) => menuSummary(menu).getAttribute("aria-expanded") === String(menu.open));
    const results = [];
    closeMenus();
    menuSummary(file).click();
    results.push(openNames().join() === "Файл" && ariaMatches());
    menuSummary(edit).click();
    results.push(openNames().join() === "Редагування" && ariaMatches());
    menuSummary(edit).click();
    results.push(openNames().length === 0 && ariaMatches());
    menuSummary(file).click();
    menuSummary(edit).dispatchEvent(new PointerEvent("pointerenter"));
    results.push(openNames().join() === "Редагування");
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    results.push(openNames().length === 0 && ariaMatches());
    menuSummary(file).click();
    menuSummary(file).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    results.push(openNames().length === 0 && ariaMatches());
    menuSummary(edit).dispatchEvent(new PointerEvent("pointerenter"));
    results.push(openNames().length === 0);
    const help = menus.find((menu) => menuSummary(menu).textContent === "Довідка");
    menuSummary(help).click();
    help.querySelector("[data-info]").click();
    results.push(openNames().length === 0 && ariaMatches());
    // A temporary nested submenu closes together with its parent.
    const nested = document.createElement("details");
    nested.className = "window-menu";
    nested.innerHTML = "<summary>Подменю</summary><div class=\"menu-items\"></div>";
    file.querySelector(".menu-items").append(nested);
    menuSummary(nested).addEventListener("click", (event) => { event.preventDefault(); setMenuOpen(nested, !nested.open); });
    menuSummary(file).click();
    menuSummary(nested).click();
    const nestedOpen = file.open && nested.open;
    menuSummary(edit).click();
    results.push(nestedOpen && !file.open && !nested.open && edit.open);
    nested.remove();
    closeMenus();
    return results.every(Boolean) && openNames().length === 0;
  })();
  // Fixed views: a 0.8×0.72×0.56 m box; which project direction ends up right/up on screen, and the box fits.
  const viewChecks = (() => {
    const center = [1, 0.36, 2];
    const size = [0.8, 0.72, 0.56];
    const expected = {
      front: { right: [1, 0, 0], up: [0, 1, 0] },
      top: { right: [1, 0, 0], up: [0, 0, -1] },
      left: { right: [0, 0, 1], up: [0, 1, 0] },
    };
    return Object.entries(expected).every(([name, axes]) => {
      const probe = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
      const aspect = 1.6;
      const { halfWidth, halfHeight } = viewFrustum(name, size, aspect);
      Object.assign(probe, { left: -halfWidth, right: halfWidth, top: halfHeight, bottom: -halfHeight });
      probe.position.fromArray(viewCameraPosition(name, center, size));
      probe.up.fromArray(viewPresets[name].up);
      probe.lookAt(...center);
      probe.updateProjectionMatrix();
      probe.updateMatrixWorld();
      const screen = (offset) => new THREE.Vector3(...center.map((value, axis) => value + offset[axis] * 0.1)).project(probe);
      const corners = [-1, 1].flatMap((sx) => [-1, 1].flatMap((sy) => [-1, 1].map((sz) =>
        new THREE.Vector3(center[0] + sx * size[0] / 2, center[1] + sy * size[1] / 2, center[2] + sz * size[2] / 2).project(probe))));
      return screen(axes.right).x > 0.01 && Math.abs(screen(axes.right).y) < 1e-6 &&
        screen(axes.up).y > 0.01 && Math.abs(screen(axes.up).x) < 1e-6 &&
        corners.every((point) => Math.abs(point.x) < 1 && Math.abs(point.y) < 1) &&
        Math.abs(halfWidth / halfHeight - aspect) < 1e-9;
    });
  })();
  const historyChecks = (() => {
    let state = { width: 600 };
    const history = createUndoHistory({
      serialize: () => JSON.stringify(state),
      restore: (text) => { state = JSON.parse(text); },
      limit: 3,
    });
    history.observe();
    const firstStepEmpty = history.undoCount === 0;
    state = { width: 800 };
    history.observe();
    state = { width: 900 };
    history.observe();
    const unchanged = !history.observe();
    history.undo();
    const undone = state.width === 800 && history.redoCount === 1;
    history.redo();
    const redone = state.width === 900 && history.redoCount === 0;
    history.undo();
    state = { width: 1000 };
    history.observe();
    const branchClearsRedo = history.redoCount === 0 && !history.redo();
    for (const width of [1100, 1200, 1300, 1400]) {
      state = { width };
      history.observe();
    }
    const limited = history.undoCount === 3;
    history.reset();
    return firstStepEmpty && unchanged && undone && redone && branchClearsRedo && limited &&
      history.undoCount === 0 && history.redoCount === 0 && !history.undo() && state.width === 1400;
  })();
  // Sketch layout: a 300 mm left opening, the right one split into three equal openings by two shelves.
  const sketchLayout = (() => {
    const divided = splitOpening(newLayout(), "n1", "x", 2);
    const sized = setOpeningSize(divided, divided.root.children[0].node.id, 300);
    return splitOpening(sized, sized.root.children[1].node.id, "y", 3);
  })();
  const sketchCabinet = (angle) => ({
    ...fallbackProduct, id: "sketch-cabinet", x: 10, y: 0, z: 20, rotationY: angle,
    parameters: { ...fallbackProduct.parameters, width: 800, height: 720, depth: 560, thickness: 18,
      shelves: 0, divider: false, doors: 0, drawers: 0, x: 10, z: 20, layout: sketchLayout },
  });
  const sketchResults = [0, 90, 180, 270].map((angle) => {
    const item = sketchCabinet(angle);
    const parts = generatedParts(item);
    const byName = (name) => parts.find((part) => part.name === name);
    const divider = byName("Перегородка 1");
    const shelves = [byName("Полка 1"), byName("Полка 2")];
    const boxes = parts.filter((part) => part.orientation !== "back").map((part) => partBox(part, item));
    // Touching faces are allowed: orientedBoxesIntersect counts exact contact as an intersection.
    const noOverlap = boxes.every((box, i) => boxes.every((other, j) => j <= i || !orientedBoxesIntersect(box, other, -0.01)));
    // Interior 764×684: divider at 18+300…+18, right opening 446 wide, three openings of (684−36)/3 = 216.
    return !!divider && shelves.every(Boolean) && parts.filter((part) => /^Полка|^Перегородка/.test(part.name)).length === 3 &&
      Math.abs(divider.x - 327) < 0.001 && Math.abs(divider.length - 684) < 0.001 &&
      shelves.every((shelf) => Math.abs(shelf.length - 446) < 0.001 && Math.abs(shelf.x - 559) < 0.001) &&
      Math.abs(shelves[0].y - 243) < 0.001 && Math.abs(shelves[1].y - 477) < 0.001 &&
      noOverlap && layoutIssues(item.parameters).length === 0;
  });
  // Drawing: snaps, panel insertion and the rule that untouched openings keep their size.
  const drawingChecks = (() => {
    const base = { width: 800, height: 720, depth: 560, thickness: 18 };
    const at = (layout) => ({ ...base, layout });
    let p = at(newLayout());
    const root = openingAt(p, { x: 400, y: 300 });
    const middle = snapPanelCenter(p, root, "x", 402, 10);
    const free = snapPanelCenter(p, root, "x", 300.4, 5);
    let step = insertPanel(p, root.id, "x", middle.center);
    p = at(step.layout);
    const divider = layoutParts(p).find((part) => part.name === "Перегородка 1");
    const right = openingAt(p, { x: 600, y: 300 });
    step = insertPanel(p, right.id, "y", 243);
    p = at(step.layout);
    const left = openingAt(p, { x: 200, y: 300 });
    // 242: «Полка 1» (243) is nearer than the 1/3 division of this opening (249).
    const aligned = snapPanelCenter(p, left, "y", 242, 10);
    // Three equal rubber openings; a shelf in the middle one must not move the outer ones.
    const equal = at(splitOpening(newLayout(), "n1", "y", 3));
    const sizes = (layout) => resolveLayout(layout, cabinetInterior(base), base.thickness).openings
      .map(({ box }) => Math.round((box.y1 - box.y0) * 1000) / 1000);
    const before = sizes(equal.layout);
    const middleOpening = openingAt(equal, { x: 400, y: 360 });
    const nested = insertPanel(equal, middleOpening.id, "y", 330).layout;
    const after = sizes(nested);
    // A fixed bottom opening and a single rubber one: the new shelf joins the same split.
    const fixedBottom = setOpeningSize(splitOpening(newLayout(), "n1", "y", 2), "n1", 300);
    const flat = insertPanel(at(fixedBottom), openingAt(at(fixedBottom), { x: 400, y: 600 }).id, "y", 500).layout;
    let edgeRejected = false;
    try {
      insertPanel(at(newLayout()), "n1", "x", 18);
    } catch {
      edgeRejected = true;
    }
    return root.id === "n1" && middle.label === "середина" && Math.abs(middle.center - 400) < 1e-9 &&
      middle.before === 373 && middle.after === 373 && free.label === null && free.center === 300 &&
      !!divider && Math.abs(divider.x - 400) < 1e-9 && step.name === "Полка 1" &&
      aligned.label === "як Полиця 1" && aligned.center === 243 &&
      before[0] === after[0] && before[2] === after[after.length - 1] && after.length === 4 &&
      flat.root.children.length === 3 && flat.root.panels.length === 2 && validLayout(flat) && edgeRejected;
  })();
  // Editing: moving a panel changes only its two neighbours («резиновая нить»), removing merges openings.
  const editingChecks = (() => {
    const base = { width: 800, height: 720, depth: 560, thickness: 18 };
    const at = (layout, extra = {}) => ({ ...base, ...extra, layout });
    const sizes = (p) => resolveLayout(p.layout, cabinetInterior(p), p.thickness).openings
      .map(({ box }) => Math.round((p.layout.root.axis === "x" ? box.x1 - box.x0 : box.y1 - box.y0) * 1000) / 1000);
    const shelfY = (p, name) => layoutParts(p).find((part) => part.name === name)?.y;
    const equal = at(splitOpening(newLayout(), "n1", "y", 3));
    const region = panelRegion(equal, "Полка 1");
    const moved = at(movePanel(equal, "Полка 1", 300));
    const taller = { ...moved, height: 820 };
    const throws = (action) => { try { action(); return false; } catch { return true; } };
    const removed = at(removePanel(equal, "Полка 1"));
    const lastRemoved = removePanel(at(removePanel(equal, "Полка 1")), "Полка 2");
    // Both sides of «Перегородка 1» subdivided → refused; one side subdivided → it stretches to the whole width.
    const columns = splitOpening(newLayout(), "n1", "x", 2);
    const bothSplit = at(splitOpening(splitOpening(columns, columns.root.children[0].node.id, "y", 2),
      columns.root.children[1].node.id, "y", 2));
    const oneSplit = at(splitOpening(columns, columns.root.children[1].node.id, "y", 2));
    const stretched = at(removePanel(oneSplit, "Перегородка 1"));
    const hit = panelAt(equal, { x: 400, y: 487 }, 2);
    return region.before === 216 && region.after === 216 && region.center === 243 &&
      sizes(moved).join() === "273,159,216" && shelfY(moved, "Полка 2") === 477 &&
      sizes(taller).join() === "273,159,316" &&
      throws(() => movePanel(equal, "Полка 1", 20)) &&
      sizes(removed).join() === "450,216" && layoutParts(removed).map((part) => part.name).join() === "Полка 2" &&
      lastRemoved.root.type === "opening" &&
      throws(() => removePanel(bothSplit, "Перегородка 1")) &&
      stretched.layout.root.axis === "y" && layoutParts(stretched).every((part) => part.length === 764) &&
      hit?.name === "Полка 2";
  })();
  // Speech arrives without commas: «шириной 800 высотой 720» must not give the height two values.
  const speechChecks = (() => {
    const spoken = parseVoiceDescription("Создай нижний шкаф шириной 800 высотой 720 и глубиной 560 мм лдсп 18 мм две двери одна полка").parsed;
    const reversed = parseVoiceDescription("Нижний шкаф 800 мм в ширину, 720 мм в высоту, 560 мм в глубину").parsed;
    const conflict = parseVoiceDescription("Нижний шкаф шириной 800, шириной 900, высотой 720 и глубиной 560 мм");
    return spoken.width === 800 && spoken.height === 720 && spoken.depth === 560 && spoken.thickness === 18 &&
      spoken.doors === 2 && spoken.shelves === 1 &&
      reversed.width === 800 && reversed.height === 720 && reversed.depth === 560 &&
      conflict.parsed.width === null && conflict.issues.some((issue) => issue.fields.includes("width"));
  })();
  // Voice commands: parsing and planning on a sketch; heights are from the floor to the shelf centre.
  const commandChecks = (() => {
    const helpers = { number: voiceNumber, toMm: voiceUnitToMillimeters };
    const parse = (text) => parseSketchCommand(text, helpers);
    const base = { width: 800, height: 720, depth: 560, thickness: 18 };
    const empty = { ...base, layout: newLayout() };
    const frame = parse("Корпус 800 на 720 на 560 мм");
    const frameCm = parse("рамка 80 на 72 на 56 см");
    const frameNoUnit = parse("800 х 720 х 560");
    const middle = parse("Поставь полку посередине");
    const dividerMiddle = parse("перегородку по центру");
    const split3 = parse("раздели проём на три");
    const splitV = parse("Раздели на две части по вертикали");
    const shelfAt = parse("полка на высоте 800");
    const shelfAtM = parse("полку на высоте 0,4 м");
    const doors = parse("добавь две двери");
    const unknown = parse("сделай красиво");
    const shelfLayout = planSketchCommand(empty, middle).layout;
    const shelf = layoutParts({ ...base, layout: shelfLayout })[0];
    const columns = { ...base, layout: splitOpening(newLayout(), "n1", "x", 2) };
    const throws = (action) => { try { action(); return false; } catch { return true; } };
    const rightId = resolveLayout(columns.layout, cabinetInterior(base), 18).openings[1].id;
    // Cabinet base 100 mm above the floor: a shelf at 600 mm from the floor has its centre at 500 mm in the cabinet.
    const atHeight = layoutParts({ ...base, layout: planSketchCommand(columns, parse("полка на высоте 600"), { selectedId: rightId, cabinetY: 100 }).layout })
      .find((part) => part.orientation === "horizontal");
    return frame.type === "frame" && frame.width === 800 && frame.height === 720 && frame.depth === 560 && frame.notes.length === 0 &&
      frameCm.width === 800 && frameCm.depth === 560 && frameNoUnit.height === 720 && frameNoUnit.notes.length === 3 &&
      middle.type === "middle" && middle.axis === "y" && dividerMiddle.axis === "x" &&
      split3.type === "split" && split3.count === 3 && split3.axis === "y" && split3.notes.length === 1 &&
      splitV.count === 2 && splitV.axis === "x" && splitV.notes.length === 0 &&
      shelfAt.type === "shelf-at" && shelfAt.height === 800 && shelfAt.notes.length === 1 && shelfAtM.height === 400 &&
      doors.type === "unsupported" && unknown.type === "unknown" &&
      shelf?.y === 360 && shelf.length === 764 &&
      throws(() => planSketchCommand(columns, middle)) &&
      throws(() => planSketchCommand(columns, shelfAt, { cabinetY: 100 })) &&
      atHeight?.y === 500 && atHeight.x > 400 &&
      throws(() => planSketchCommand(empty, parse("полка на высоте 2000"))) &&
      layoutParts({ ...base, layout: planSketchCommand(empty, split3).layout }).length === 2;
  })();
  const reopenedSketch = JSON.parse(JSON.stringify(sketchCabinet(90)));
  const brokenLayout = (change) => {
    const copy = structuredClone(sketchLayout);
    change(copy);
    return validLayout(copy);
  };
  const legacyShelf = generatedParts({ ...fallbackProduct, parameters: { ...fallbackProduct.parameters, divider: false, shelves: 1, drawers: 0 } })
    .find((part) => part.name === "Полка 1");
  const sketchChecks = sketchResults.every(Boolean) &&
    validCabinet(reopenedSketch.parameters) &&
    JSON.stringify(generatedParts(reopenedSketch)) === JSON.stringify(generatedParts(sketchCabinet(90))) &&
    !brokenLayout((layout) => { layout.root.children.forEach((child) => { child.size = 100; }); }) &&
    !brokenLayout((layout) => { layout.root.panels[0].name = "Полка 9"; }) &&
    !brokenLayout((layout) => { layout.root.children[1].node.id = layout.root.id; }) &&
    !brokenLayout((layout) => { layout.root.panels.push({ name: "Перегородка 5" }); }) &&
    !validCabinet({ ...sketchCabinet(0).parameters, layout: { version: 2, root: sketchLayout.root } }) &&
    layoutIssues({ ...sketchCabinet(0).parameters, layout: setOpeningSize(sketchLayout, sketchLayout.root.children[0].node.id, 900) })
      .some((issue) => issue.includes("не вміщаються")) &&
    !!legacyShelf && Math.abs(legacyShelf.y - 360) < 0.001;
  const facadeBase = {
    ...fallbackProduct, id: "facade-a", name: "Фасад А", x: 0, y: 0, z: 0, rotationY: 0,
    parameters: { ...fallbackProduct.parameters, divider: true, doors: 2, drawers: 0, x: 0, z: 0 },
  };
  const extentOf = (entries, axis) =>
    Math.max(...entries.map(({ bounds }) => bounds[axis].max)) - Math.min(...entries.map(({ bounds }) => bounds[axis].min));
  const facadeResults = [0, 90, 180, 270].map((angle) => {
    const turned = {
      ...fallbackProduct, id: "facade-b", name: "Фасад Б", x: 2000, y: 0, z: 0, rotationY: angle,
      parameters: { ...fallbackProduct.parameters, width: 600, divider: false, doors: 1, drawers: 2, shelves: 1, x: 0, z: 0 },
    };
    const local = facadeEntries(turned, true);
    const world = facadeEntries(turned, false);
    const localView = facadeView(local, { left: 0, top: 0, maxWidth: 400, maxHeight: 400 });
    const kinds = [...localView.svg.matchAll(/data-part-kind="(\w+)"/g)].map((match) => match[1]);
    const sketch = facadeSketchSvg(true, [facadeBase, turned]);
    const sideways = angle === 90 || angle === 270;
    return Math.abs(extentOf(local, 0) - 600) < 0.001 && Math.abs(extentOf(local, 1) - turned.parameters.height) < 0.001 &&
      kinds.filter((kind) => kind === "front").length === 3 &&
      kinds.lastIndexOf("carcase") < kinds.indexOf("front") && kinds.lastIndexOf("drawer") < kinds.indexOf("front") &&
      local.some((entry) => entry.kind === "front" && entry.hingeSide) &&
      Math.abs(extentOf(world, 0) - extentOf(local, sideways ? 2 : 0)) < 0.001 &&
      (sketch.match(/data-cabinet=/g) || []).length === 2 &&
      sketch.includes("Фасад А") && sketch.includes("Фасад Б") && sketch.includes('data-view="project"');
  });
  const customMaterial = newCatalogMaterial({
    code: "egger-w1000", name: "ЛДСП Egger W1000 білий", thickness: "18", sheetWidth: "2800", sheetLength: "2070",
    grain: "none", color: "#F2F2EE",
  }, ["oak", "white", "graphite", "hdf"]);
  const rejectsMaterial = (values) => {
    try {
      newCatalogMaterial({ code: "x", name: "x", thickness: "", sheetWidth: "", sheetLength: "", grain: "none", color: "#000000", ...values }, ["oak"]);
      return false;
    } catch {
      return true;
    }
  };
  const customMaterialProduct = {
    ...fallbackProduct,
    parameters: { ...fallbackProduct.parameters, color: "egger-w1000", thickness: 16, divider: false, shelves: 0, doors: 0, x: 0, z: 0 },
  };
  const customMaterialParts = generatedParts(customMaterialProduct);
  const customMaterialEntries = customMaterialParts.map((part) => ({ product: customMaterialProduct, part }));
  const sampleEstimates = Array.from({ length: estimateLimit }, (_, i) =>
    ({ id: `estimate-${i + 1}`, revision: i + 1, createdAt: new Date(Date.UTC(2026, 9, 1 + i % 28)).toISOString() }));
  const estimateRemoval = estimatesRemovedOnAdd(sampleEstimates);
  const estimateRemovalText = estimateRemovalMessage(estimateRemoval);
  const archiveDate = new Date(2026, 10, 5, 12);
  const singleArchive = estimateArchiveFile([sampleEstimates[4]], archiveDate);
  const projectArchive = estimateArchiveFile([sampleEstimates[6], sampleEstimates[2], sampleEstimates[4]], archiveDate);
  const singleArchiveData = JSON.parse(singleArchive.data);
  const projectArchiveData = JSON.parse(projectArchive.data);
  const archiveQuestion = estimateArchiveMessage([sampleEstimates[2], sampleEstimates[6]], projectArchive.name, true);
  const frontInstallOperation = { ...samplePlan.operations[0], approach: "front", travel: 100 };
  const frontInstallTarget = { product: movingProduct, part: movingParts[0], box: partBox(movingParts[0], movingProduct) };
  const frontInstallZone = operationZone(frontInstallOperation, frontInstallTarget);
  const nearbyProduct = { ...fallbackProduct, x: 700, y: 0, z: 0, rotationY: 0 };
  const rotatedSeparateProduct = { ...fallbackProduct, x: 0, y: 0, z: 701, rotationY: 90 };
  const elevatedProduct = { ...fallbackProduct, x: 0, y: 721, z: 0, rotationY: 0 };
  const floorTestBox = { size: [10, 10, 10], center: [0, 4, 0] };
  let csv = null;
  try {
    csv = viyarExportCsv();
  } catch {
    // An empty project has no material group to export; the check below then fails.
  }
  const specification = specificationRows();
  const voiceSetExample = parseVoiceSetDescription("Создай нижний ряд кухни из трёх шкафов слева направо: мойка 800 на 720 на 560, тумба с ящиками 600 на 720 на 560, шкаф с дверцами 400 на 720 на 560 миллиметров. Все из ЛДСП 18 миллиметров.");
  const exampleModules = voiceSetExample.modules;
  const voiceSetConflicts = parseVoiceSetDescription("Нижний ряд слева направо: шкаф 600 на 720 на 560 шириной 800 мм, тумба -400 на 720 на 560 мм, пенал не 500, а 600 на 2100 на 560 мм. ЛДСП 18 мм.");
  const voiceSetAmbiguous = parseVoiceSetDescription("Два нижних шкафа рядом: тумба 600 на 720 на 560 мм, шкаф 400 на 720 на 560 мм, шкаф 300 на 720 на 560 мм с петлями.");
  const voiceSetSingle = parseVoiceSetDescription("Нижний шкаф 600 на 720 на 560 мм");
  const moduleIssue = (result, module, field) =>
    result.issues.some((issue) => issue.module === module && issue.fields.includes(field));
  const voiceModuleValues = (overrides) => ({
    order: 1, type: "lower-cabinet", name: "Проверка", width: 600, height: 720, depth: 560, thickness: 18,
    material: "ldsp", color: "white", shelves: 1, doors: 1, drawers: 0, divider: "no", back: "yes",
    y: 0, x: null, z: null, purpose: "", hardware: "", ...overrides,
  });
  const voiceSetSelfCheckDraft = {
    sourceText: "проверка",
    setId: "voice-set-self-check",
    modules: [0, 1].map(() => ({ sourceText: "проверка", parsed: {}, notes: [], parameters: voiceSetLedger({}, {}), yEdited: false })),
  };
  const productCountBefore = products.length;
  const voiceSetBuild = (second) => buildVoiceSetCabinets({
    draft: voiceSetSelfCheckDraft,
    modulesValues: [voiceModuleValues({}), voiceModuleValues({ order: 2, ...second })],
    placement: [{ x: -300, z: 0 }, { x: 300, z: 0 }],
    mode: "row",
    direction: "left-to-right",
    assumptions: ["проверка"],
  });
  const sheetFitProduct = { ...fallbackProduct, id: "sheet-fit-product", name: "Проверка листа" };
  const sheetFitPart = (length, width) => ({ id: `part-${length}x${width}`, name: `${length}×${width}`, length, width, thickness: 18, material: "ЛДСП" });
  const sheetFitContext = (grain, cutOverrides = {}) => ({
    materials: [{ code: sheetFitProduct.parameters.color, name: "Проверочная ЛДСП", grain, sheetWidth: 2800, sheetLength: 2070 }],
    cutSettings: { trim: 10, minRemnant: 300, machineLength: 0, machineWidth: 0, ...cutOverrides },
    remnants: [],
    kerf: 4,
    sheetFormat: "2800x2070",
  });
  const sheetFit = (part, grain, cutOverrides) =>
    sheetFitIssues([{ product: sheetFitProduct, part }], sheetFitContext(grain, cutOverrides));
  const samplePriceList = {
    supplier: "KRONAS", currency: "UAH", sourceFile: "Плитные материалы.xlsx", sourceUrl: "https://example.invalid/plity", fileDate: "2026-10-30",
    items: [
      { article: "138900", name: "ЛДСП 2800x2070x18 3274 LX Бетон серый", price: 4725, unit: "лист", group: "ЛДСП", attributes: { kind: "board", sheetWidth: 2800, sheetLength: 2070, thickness: 18 } },
      { article: "139070", name: "ЛДСП Kronospan 2739 PW 2800x2070x18", price: 3557, unit: null, group: "ЛДСП", attributes: { kind: "board", sheetWidth: 2800, sheetLength: 2070, thickness: 18 } },
      { article: "17125", name: "Кромка ABS 22х0,4 075W", price: 20.9, unit: "м.п.", group: "Кромка", attributes: { kind: "edge", width: 22, thickness: 0.4 } },
    ],
  };
  const priceSearch = searchPriceItems(samplePriceList.items, "лдсп 2800х2070х18 бетон");
  const priceFields = priceItemMaterialFields(samplePriceList.items[0], samplePriceList);
  const voiceSetInvalid = voiceSetBuild({ width: 100 });
  const voiceSetValid = voiceSetBuild({});
  const checks = [
    ["assembly-plan", validAssemblyPlan(samplePlan)],
    ["resource-bundle", validResourceBundle(sampleBundle)],
    ["snapshot", validVersionSnapshot(projectSnapshot())],
    ["csv-export", !!csv && typeof csv.csv === "string" && csv.csv.includes("Довжина")],
    ["save-open-cycle", !!projectResources && Array.isArray(projectResources.history)],
    ["estimate-limit-asks-before-removal", estimatesRemovedOnAdd(sampleEstimates.slice(1)).length === 0 &&
      estimateRemoval.length === 1 && estimateRemoval[0].revision === 1 &&
      estimateRemovalText.includes(new Date(sampleEstimates[0].createdAt).toLocaleString()) &&
      estimateRemovalText.includes("Спочатку скачати старі кошториси файлом?")],
    ["estimate-archive-single-and-project", singleArchive.name === "furnix-estimates-archive-v5-2026-11-05.json" &&
      singleArchiveData.format === "furnix.estimate-archive" && singleArchiveData.estimates.length === 1 &&
      singleArchiveData.estimates[0].revision === 5 &&
      projectArchive.name === "furnix-estimates-archive-v3-v7-2026-11-05.json" &&
      projectArchiveData.estimates.map((estimate) => estimate.revision).join(",") === "3,5,7" &&
      projectArchiveData.project.revisions.join(",") === "3,5,7" && Array.isArray(projectArchiveData.project.products) &&
      archiveQuestion.includes(projectArchive.name) && archiveQuestion.includes("v3 від") &&
      archiveQuestion.includes("будуть видалені з проєкту") &&
      estimateArchiveMessage([sampleEstimates[2]], singleArchive.name, false).includes("залишаться в проєкті")],
    ["facade-sketch-all-cabinets-0-90-180-270", facadeResults.every(Boolean)],
    ["sketch-layout-parts-0-90-180-270", sketchChecks],
    ["sketch-drawing-snaps-and-insert", drawingChecks],
    ["sketch-move-and-remove-panel", editingChecks],
    ["sketch-voice-commands", commandChecks],
    ["voice-speech-without-commas", speechChecks],
    ["undo-redo-history", historyChecks],
    ["fixed-views-front-top-left", viewChecks],
    ["menu-bar-single-open", menuChecks],
    ["material-catalog-custom-code",customMaterial.code === "egger-w1000" && customMaterial.thickness === 18 &&
      customMaterial.color === "#f2f2ee" && customMaterial.grain === "none" &&
      rejectsMaterial({ code: "Дуб" }) && rejectsMaterial({ code: "oak" }) && rejectsMaterial({ name: "" }) &&
      rejectsMaterial({ thickness: "150" }) && rejectsMaterial({ color: "белый" }) &&
      validResourceBundle({ ...sampleBundle, materials: [...sampleMaterials, customMaterial] }) &&
      !validResourceBundle({ ...sampleBundle, materials: [...sampleMaterials, { ...customMaterial, code: "W 1000" }] }) &&
      !validResourceBundle({ ...sampleBundle, materials: [...sampleMaterials, customMaterial, customMaterial] }) &&
      validCabinet(customMaterialProduct.parameters) &&
      !validCabinet({ ...customMaterialProduct.parameters, color: "Белый!" }) &&
      projectMaterialCode(customMaterialProduct, customMaterialParts.find((part) => part.name === "Дно")) === "egger-w1000" &&
      projectMaterialCode(customMaterialProduct, customMaterialParts.find((part) => part.name === "Задняя стенка")) === "hdf" &&
      materialDisplayColor("egger-w1000", 0, [customMaterial]) === 0xf2f2ee &&
      materialDisplayColor("oak", 0, []) === colors.oak],
    ["material-thickness-mismatch-reported", materialThicknessIssues(customMaterialEntries, [customMaterial])
      .filter((issue) => issue.includes("не збігається з товщиною матеріалу")).length ===
        customMaterialParts.filter((part) => part.material !== "ХДФ").length &&
      materialThicknessIssues(customMaterialEntries, [{ ...customMaterial, thickness: 16 }]).length === 0 &&
      materialThicknessIssues(customMaterialEntries, [{ ...customMaterial, thickness: 0 }]).length === 0],
    ["legacy-placement-defaults",validCabinetPlacement({ x: 0, z: 0 })],
    ["placement-rejects-invalid-coordinates", !validCabinetPlacement({ x: 0, y: -100001, z: 0, rotationY: 0 })],
    ["quarter-turn-oriented-box", Math.abs(rotatedBox.center[0] - 210) < 0.001 &&
      Math.abs(rotatedBox.center[1] - 35) < 0.001 && Math.abs(rotatedBox.center[2] + 80) < 0.001 &&
      rotatedBox.size[0] === 100 && rotatedBox.size[2] === 200 &&
      rotatedBox.axes[0].every((value, axis) => Math.abs(value - [0, 0, -1][axis]) < 0.001)],
    ["custom-panel-default-axes-0-90-180-270", customPanelChecks],
    ["coordinate-round-trip-0-90-180-270", transformChecks],
    ["cabinet-side-faces-0-90-180-270", quarterTurnResults.every((result) => result.side)],
    ["door-swing-local-front-0-90-180-270", quarterTurnResults.every((result) => result.door)],
    ["drawer-extension-local-front-0-90-180-270", quarterTurnResults.every((result) => result.drawer)],
    ["drawer-sides-along-depth-inside-cabinet-0-90-180-270", quarterTurnResults.every((result) => result.drawerSides)],
    ["drawers-inside-divider-section-0-90-180-270", drawerLayoutResults.every((result) => result.section)],
    ["shelves-above-drawer-zone-0-90-180-270", drawerLayoutResults.every((result) => result.shelves)],
    ["doors-with-drawers-warning-0-90-180-270", drawerLayoutResults.every((result) => result.doors)],
    ["confirmat-points-0-90-180-270", quarterTurnResults.every((result) => result.hardware)],
    ["tool-access-corridor-0-90-180-270", quarterTurnResults.every((result) => result.access)],
    ["assembly-front-approach-rotates", Math.abs(
      frontInstallZone.center[0] - frontInstallTarget.box.center[0] - 50,
    ) < 0.001 && Math.abs(frontInstallZone.center[2] - frontInstallTarget.box.center[2]) < 0.001],
    ["module-intersection", cabinetModulesOverlap(fallbackProduct, nearbyProduct) &&
      !cabinetModulesOverlap(fallbackProduct, elevatedProduct) &&
      !cabinetModulesOverlap(fallbackProduct, rotatedSeparateProduct) &&
      cabinetModulesOverlap(fallbackProduct, { ...nearbyProduct, rotationY: 180 }) &&
      cabinetModulesOverlap(fallbackProduct, { ...rotatedSeparateProduct, z: 650, rotationY: 270 }) &&
      !cabinetModulesOverlap(fallbackProduct, { ...rotatedSeparateProduct, rotationY: 270 })],
    ["floor-check", boxBelowFloor(floorTestBox) && !boxBelowFloor({ ...floorTestBox, center: [0, 6, 0] })],
    ["complete-specification", specification.length > 1 &&
      specification.every((row) => row.length === specification[0].length)],
    ["sheet-fit-directional-part-fits", sheetFit(sheetFitPart(2200, 600), "directional").issues.length === 0],
    ["sheet-fit-oversized-part-reported", sheetFit(sheetFitPart(2900, 600), "directional").partMessages.size === 1],
    ["sheet-fit-rotation-only-without-grain", sheetFit(sheetFitPart(600, 2700), "none").issues.length === 0 &&
      sheetFit(sheetFitPart(600, 2700), "directional").issues.length === 1],
    ["sheet-fit-machine-limit-reported", sheetFit(sheetFitPart(600, 400), "directional", { machineWidth: 2500 })
      .issues.some((issue) => issue.includes("габарит верстата"))],
    ["price-list-search-and-assignment", priceSearch.total === 1 && priceSearch.items[0].article === "138900" &&
      priceItemAssignable(samplePriceList.items[0]) && !priceItemAssignable(samplePriceList.items[1]) &&
      !priceItemAssignable(samplePriceList.items[2]) &&
      priceFields.price === 4725 && priceFields.currency === "UAH" && priceFields.sheetWidth === 2800 &&
      priceFields.sheetLength === 2070 && priceFields.priceStatus === "needs-review" &&
      priceFields.priceDate === "2026-10-30" && priceFields.priceSource.includes("138900")],
    ["price-list-index-rejects-unsafe-path", validPriceListIndex({ schemaVersion: 1, lists: [
      { path: "kronas/01.json", category: "Плиты", supplier: "KRONAS", currency: "UAH", fileDate: "2026-10-30", stats: { items: 1 } },
    ] }) && !validPriceListIndex({ schemaVersion: 1, lists: [
      { path: "../secret.json", category: "Плиты", supplier: "KRONAS", currency: "UAH", fileDate: "2026-10-30", stats: { items: 1 } },
    ] })],
    ["voice-set-example-three-modules", exampleModules.length === 3 &&
      [800, 600, 400].every((width, index) => exampleModules[index].parsed.width === width) &&
      exampleModules.every((module) => module.parsed.height === 720 && module.parsed.depth === 560 &&
        module.parsed.thickness === 18 && module.parsed.material === "ldsp" && module.parsed.type === "lower-cabinet") &&
      exampleModules.map((module) => module.parsed.name).join("|") === "Мойка|Тумба с ящиками|Шкаф с дверцами" &&
      voiceSetExample.direction.value === "left-to-right" && voiceSetExample.declaredCount === 3 &&
      exampleModules[0].unitsMissing && !exampleModules[2].unitsMissing &&
      exampleModules[0].parsed.purpose === "мойка" &&
      exampleModules[1].parsed.drawers === null && exampleModules[2].parsed.doors === null],
    ["voice-set-conflict-negative-correction", moduleIssue(voiceSetConflicts, 0, "width") &&
      voiceSetConflicts.modules[0].parsed.width === null &&
      moduleIssue(voiceSetConflicts, 1, "width") && voiceSetConflicts.modules[1].parsed.width === null &&
      voiceSetConflicts.modules[2].parsed.width === 600 && voiceSetConflicts.modules[2].parsed.type === "tall-cabinet" &&
      voiceSetConflicts.corrections.length === 1],
    ["voice-set-count-order-hardware", voiceSetAmbiguous.declaredCount === 2 && voiceSetAmbiguous.modules.length === 3 &&
      voiceSetAmbiguous.direction.value === "" && voiceSetAmbiguous.direction.adjacencyOnly &&
      voiceSetAmbiguous.modules[2].parsed.hardware.includes("петли")],
    ["voice-set-needs-two-modules", voiceSetSingle.modules.length === 1 &&
      voiceSetSingle.issues.some((issue) => issue.permanent)],
    ["voice-set-atomic-creation", voiceSetInvalid.cabinets.length === 0 && voiceSetInvalid.errors.length === 1 &&
      voiceSetValid.cabinets.length === 2 && voiceSetValid.cabinets.every((cabinet) => validSourceInfo(cabinet.sourceInfo)) &&
      products.length === productCountBefore],
    ["specification-product-source", specification.slice(1)
      .filter((row) => row[0] === "Деталь")
      .every((row) => typeof row[1] === "string" && !!row[1] && typeof row[2] === "string" && !!row[2])],
  ];
  return { ok: checks.every(([, passed]) => passed), results: checks };
}
function projectMaterialCode(product, part) {
  if (part.material === "ХДФ") return "hdf";
  if (typeof part.material === "string" && materialCodePattern.test(part.material)) return part.material;
  return product.parameters.color;
}

function viyarMaterialGroups() {
  const groups = new Map();
  for (const product of products) {
    for (const part of getProductParts(product)) {
      const code = projectMaterialCode(product, part);
      const key = `${code}|${part.thickness}`;
      const group = groups.get(key) || { code, thickness: part.thickness, parts: [] };
      group.parts.push({ product, part });
      groups.set(key, group);
    }
  }
  return [...groups.values()];
}

function renderViyarExportGroups() {
  const select = byId("viyar-export-group");
  if (!select) return;
  const selectedKey = select.value;
  const groups = viyarMaterialGroups();
  const options = groups.map(({ code, thickness, parts }) => {
    const material = projectResources.materials.find((item) => item.code === code);
    return [`${code}|${thickness}`,
      `${material?.name || code} · ${thickness} мм · ${parts.length} деталей`];
  });
  addSelectOptions(select, options, selectedKey);
  const button = byId("viyar-export-csv");
  button.disabled = options.length === 0;
  if (options.length === 0) {
    const empty = document.createElement("option");
    empty.value = "";
    empty.textContent = "Немає деталей для експорту";
    select.replaceChildren(empty);
    byId("viyar-export-status").textContent = "Додайте корпус із деталями, щоб підготувати список.";
    return;
  }
  const edgeThickness = Number(byId("edgeThickness").value);
  const hasEdgedParts = groups.some((item) => item.parts.some(({ part }) => part.edges?.some(Boolean)));
  byId("viyar-export-status").textContent = hasEdgedParts && edgeThickness === 0.4
    ? "УВАГА: ВІЯР трактує індекс крайки 1 як 0,5 мм за замовчуванням. Перевірте/виберіть точну крайку в ViyarPro; 0,4 мм цим індексом не підтверджується."
    : "CSV передає розміри FURNIX без перерахунку та крайки за схемою ВІЯР. Перевірте орієнтацію крайок контрольним імпортом, потім звірте список і призначте матеріал/крайку в ViyarPro.";
}

function viyarExportCsv() {
  const [code, thicknessText] = byId("viyar-export-group").value.split("|");
  const thickness = Number(thicknessText);
  const group = viyarMaterialGroups().find((item) =>
    item.code === code && item.thickness === thickness);
  if (!group || !Number.isFinite(thickness)) {
    throw new Error("Виберіть наявну групу матеріалу й товщини.");
  }
  if (group.parts.some(({product}) => /^3860-[12]SB$/.test(product.parameters?.construction?.id))) {
    throw new Error("3860: CSV ВИЯР не передає підтверджено кромки 0.4/0.8 мм та обробки цього вузла. Використайте контрольну BOM у вкладці «Точність CAD»; виробниче підтвердження заблоковане.");
  }
  const edgeThickness = Number(byId("edgeThickness").value);
  const edgeIndex = edgeThickness === 2 ? 2 : 1;
  const rows = [[
    "Довжина", "Ширина", "К-сть", "В", "Н", "Л", "П", "Текстура", "Назва", "Кратність зрощення",
  ]];
  for (const { product, part } of group.parts) {
    const edges = part.edges || [false, false, false, false];
    rows.push([
      part.length,
      part.width,
      1,
      edges[0] ? edgeIndex : 0,
      edges[1] ? edgeIndex : 0,
      edges[2] ? edgeIndex : 0,
      edges[3] ? edgeIndex : 0,
      projectResources.materials.find((item) => item.code === group.code)?.grain === "none" ? "-" : "+",
      `${product.name} / ${partLabel(part.name)}`,
      1,
    ]);
  }
  return {
    filename: `furnix-viyarpro-${code}-${String(thickness).replace(".", "_")}mm.csv`,
    csv: csvText(rows),
    count: group.parts.length,
  };
}

function addStockSheet(sheets, material, thickness, width, length, trim, kind, id) {
  const usableWidth = kind === "board" ? width - 2 * trim : width;
  const usableLength = kind === "board" ? length - 2 * trim : length;
  if (usableWidth <= 0 || usableLength <= 0) {
    throw new Error(`Припуск ${trim} мм не залишає робочу область на листі ${width}×${length} мм.`);
  }
  sheets.push({
    id,
    material,
    thickness,
    width,
    length,
    kind,
    used: false,
    free: [{ x: kind === "board" ? trim : 0, y: kind === "board" ? trim : 0, width: usableWidth, length: usableLength }],
    placements: [],
  });
}

// Same placement rule as optimizeCutPlan: the part plus kerf must fit the trimmed sheet or a remnant;
// rotation is allowed only for materials without grain direction.
function partFitsStock(part, material, sheet, trim, kerf, remnants) {
  const orientations = material.grain === "none"
    ? [[part.length, part.width], [part.width, part.length]]
    : [[part.length, part.width]];
  const areas = [
    { width: sheet.width - 2 * trim, length: sheet.length - 2 * trim },
    ...remnants.map((remnant) => ({ width: remnant.width, length: remnant.length })),
  ];
  return areas.some((area) => orientations.some(([width, length]) =>
    width + kerf <= area.width && length + kerf <= area.length));
}

function sheetFitIssues(entries, { materials, cutSettings, remnants, kerf, sheetFormat }) {
  const [selectedWidth, selectedLength] = String(sheetFormat || "").split("x").map(Number);
  const issues = [];
  const partMessages = new Map();
  const checkedSheets = new Set();
  for (const { product, part } of entries) {
    const materialCode = projectMaterialCode(product, part);
    const material = materials.find((item) => item.code === materialCode);
    const label = `${product.name} · ${partLabel(part.name)}`;
    if (!material) {
      const message = `${label}: матеріал «${materialCode}» відсутній у каталозі, розкрій деталі неможливий.`;
      issues.push(message);
      partMessages.set(`${product.id}:${part.id}`, message);
      continue;
    }
    const sheet = { width: material.sheetWidth || selectedWidth, length: material.sheetLength || selectedLength };
    const trim = cutSettings.trim || 0;
    const sheetKey = `${material.code}|${sheet.width}|${sheet.length}`;
    if (!checkedSheets.has(sheetKey)) {
      checkedSheets.add(sheetKey);
      if ((cutSettings.machineWidth && sheet.width > cutSettings.machineWidth) ||
          (cutSettings.machineLength && sheet.length > cutSettings.machineLength)) {
        issues.push(`Лист «${material.name}» ${sheet.width}×${sheet.length} мм більший за габарит верстата ${cutSettings.machineWidth || "—"}×${cutSettings.machineLength || "—"} мм.`);
      }
      if (sheet.width - 2 * trim <= 0 || sheet.length - 2 * trim <= 0) {
        issues.push(`Припуск ${trim} мм не залишає робочої області на листі «${material.name}» ${sheet.width}×${sheet.length} мм.`);
      }
    }
    const stockRemnants = remnants.filter((item) => item.material === material.code && item.thickness === part.thickness);
    if (!partFitsStock(part, material, sheet, trim, kerf, stockRemnants)) {
      const grainNote = material.grain === "none" ? "" : "; поворот заборонений напрямком текстури";
      const message = `${label}: ${part.length}×${part.width} мм не вміщається на лист «${material.name}» ${sheet.width}×${sheet.length} мм (робоча область ${sheet.width - 2 * trim}×${sheet.length - 2 * trim} мм при припуску ${trim} мм, пропил ${kerf} мм${grainNote}).`;
      issues.push(message);
      partMessages.set(`${product.id}:${part.id}`, message);
    }
  }
  return { issues, partMessages };
}

function projectSheetFitIssues(entries = products.flatMap((product) =>
  getProductParts(product).map((part) => ({ product, part })))) {
  const kerf = Number(byId("kerf")?.value);
  return sheetFitIssues(entries, {
    materials: projectResources.materials,
    cutSettings: projectResources.cutSettings,
    remnants: projectResources.remnants,
    kerf: Number.isFinite(kerf) ? kerf : 0,
    sheetFormat: byId("sheet")?.value,
  });
}

function optimizeCutPlan() {
  const { cutSettings, materials, remnants } = readResourceForm();
  const kerf = Number(byId("kerf").value);
  if (!Number.isFinite(kerf) || kerf < 0 || kerf > 12) throw new Error("Неприпустимий пропил.");
  const [selectedWidth, selectedLength] = byId("sheet").value.split("x").map(Number);
  const fit = sheetFitIssues(
    products.flatMap((product) => getProductParts(product).map((part) => ({ product, part }))),
    { materials, cutSettings, remnants, kerf, sheetFormat: byId("sheet").value },
  );
  if (fit.issues.length) throw new Error(fit.issues[0]);
  const pieces = products.flatMap((product) => getProductParts(product).map((part) => ({
    product,
    part,
    material: projectMaterialCode(product, part),
    thickness: part.thickness,
    area: part.length * part.width,
  }))).sort((a, b) => b.area - a.area);
  const groups = new Map();
  for (const piece of pieces) {
    const key = `${piece.material}|${piece.thickness}`;
    const list = groups.get(key) || [];
    list.push(piece);
    groups.set(key, list);
  }
  const updatedRemnants = remnants
    .filter((remnant) => !groups.has(`${remnant.material}|${remnant.thickness}`))
    .map((remnant) => ({ ...remnant }));
  const remnantIds = new Set(remnants.map((remnant) => remnant.id));
  const result = [];
  for (const [key, items] of groups) {
    const [materialCode, thicknessText] = key.split("|");
    const thickness = Number(thicknessText);
    const material = materials.find((item) => item.code === materialCode);
    if (!material) throw new Error(`Матеріал «${materialCode}» відсутній у каталозі.`);
    const width = material.sheetWidth || selectedWidth;
    const length = material.sheetLength || selectedLength;
    if ((cutSettings.machineWidth && width > cutSettings.machineWidth) ||
        (cutSettings.machineLength && length > cutSettings.machineLength)) {
      throw new Error(`Лист ${material.name} ${width}×${length} мм перевищує заданий габарит верстата.`);
    }
    const stock = [];
    const stockRemnants = remnants.filter((item) => item.material === materialCode && item.thickness === thickness);
    for (const remnant of stockRemnants) {
      addStockSheet(stock, materialCode, thickness, remnant.width, remnant.length, 0, "remnant", remnant.id);
      stock[stock.length - 1].sourceRemnant = remnant;
    }
    const unusedRemnants = [...stockRemnants];
    for (const item of items) {
      const rotations = material.grain === "none"
        ? [{ width: item.part.length, length: item.part.width, rotated: false },
          { width: item.part.width, length: item.part.length, rotated: true }]
        : [{ width: item.part.length, length: item.part.width, rotated: false }];
      let choice = null;
      for (const sheet of stock) {
        for (const free of sheet.free) {
          for (const orientation of rotations) {
            const reservedWidth = orientation.width + kerf;
            const reservedLength = orientation.length + kerf;
            if (reservedWidth > free.width || reservedLength > free.length) continue;
            const score = Math.min(free.width - reservedWidth, free.length - reservedLength) +
              Math.max(free.width - reservedWidth, free.length - reservedLength);
            if (!choice || score < choice.score) {
              choice = { sheet, free, orientation, reservedWidth, reservedLength, score };
            }
          }
        }
      }
      if (!choice) {
        addStockSheet(stock, materialCode, thickness, width, length, cutSettings.trim, "board", `sheet-${result.length + stock.length + 1}`);
        const sheet = stock[stock.length - 1];
        for (const free of sheet.free) {
          for (const orientation of rotations) {
            const reservedWidth = orientation.width + kerf;
            const reservedLength = orientation.length + kerf;
            if (reservedWidth <= free.width && reservedLength <= free.length) {
              choice = { sheet, free, orientation, reservedWidth, reservedLength, score: free.width * free.length - reservedWidth * reservedLength };
              break;
            }
          }
          if (choice) break;
        }
      }
      if (!choice) {
        const machineInfo = cutSettings.machineWidth || cutSettings.machineLength
          ? ` Обмеження верстата: ${cutSettings.machineWidth || "—"}×${cutSettings.machineLength || "—"} мм.`
          : "";
        throw new Error(`Деталь «${partLabel(item.part.name)}» ${item.part.length}×${item.part.width} мм не вміщається на лист ${width}×${length} мм з припуском ${cutSettings.trim} мм і пропилом ${kerf} мм.${machineInfo}`);
      }
      const { sheet, free, orientation, reservedWidth, reservedLength } = choice;
      sheet.used = true;
      sheet.placements.push({
        product: item.product.name,
        part: partLabel(item.part.name),
        x: free.x,
        y: free.y,
        width: orientation.width,
        length: orientation.length,
        thickness,
        rotated: orientation.rotated,
      });
      sheet.free = sheet.free.filter((candidate) => candidate !== free);
      const remainingWidth = free.width - reservedWidth;
      const remainingLength = free.length - reservedLength;
      if (remainingWidth > 0) sheet.free.push({ x: free.x + reservedWidth, y: free.y, width: remainingWidth, length: reservedLength });
      if (remainingLength > 0) sheet.free.push({ x: free.x, y: free.y + reservedLength, width: free.width, length: remainingLength });
      const sourceIndex = unusedRemnants.indexOf(sheet.sourceRemnant);
      if (sourceIndex >= 0) unusedRemnants.splice(sourceIndex, 1);
    }
    for (const sheet of stock) {
      if (!sheet.used) continue;
      result.push(sheet);
      for (const free of sheet.free) {
        if (free.width >= cutSettings.minRemnant && free.length >= cutSettings.minRemnant) {
          const baseId = `remnant-${materialCode}-${thickness}-${Math.round(free.width)}-${Math.round(free.length)}`;
          let id = baseId;
          let suffix = 1;
          while (remnantIds.has(id)) id = `${baseId}-${suffix++}`;
          remnantIds.add(id);
          updatedRemnants.push({
            id,
            material: materialCode,
            thickness,
            width: Math.floor(free.width),
            length: Math.floor(free.length),
          });
        }
      }
    }
    for (const remnant of unusedRemnants) {
      updatedRemnants.push({ ...remnant });
    }
  }
  editResources((resources) => Object.assign(resources, { cutSettings: cutSettings, materials: materials, remnants: updatedRemnants }));
  renderCutPlan(result, cutSettings);
  return result;
}

function renderCutPlan(sheets, settings) {
  const target = byId("resource-cut");
  target.innerHTML = sheets.map((sheet, index) => {
    const scale = 0.18;
    const placements = sheet.placements.map((item) =>
      `<div style="position:absolute;left:${(item.x - (sheet.kind === "board" ? settings.trim : 0)) * scale}px;top:${(item.y - (sheet.kind === "board" ? settings.trim : 0)) * scale}px;width:${item.width * scale}px;height:${item.length * scale}px;border:1px solid #14202c;background:#9fc6dcaa;color:#14202c;overflow:hidden;font-size:9px" title="${escapeHtmlText(item.product)}: ${escapeHtmlText(item.part)}">${escapeHtmlText(item.part)}${item.rotated ? " ↻" : ""}</div>`).join("");
    const left = sheet.free.filter((area) => area.width >= settings.minRemnant && area.length >= settings.minRemnant)
      .map((area) => `${Math.floor(area.width)}×${Math.floor(area.length)}`).join(", ") || "ні";
    return `<section style="margin:8px 0;color:#14202c;background:#fff;padding:8px">
      <strong>${sheet.kind === "remnant" ? "Залишок" : "Лист"} ${index + 1} · ${escapeHtmlText(sheet.material)} · ${sheet.thickness} мм · ${sheet.width}×${sheet.length} мм</strong>
      <div style="position:relative;margin:8px auto;width:${sheet.width * scale}px;height:${sheet.length * scale}px;border:1px solid #435260;background:#f2f4f6;overflow:hidden">${placements}</div>
      <small>Деталей: ${sheet.placements.length}; придатні залишки: ${left}</small>
    </section>`;
  }).join("") || "<p>Немає деталей для розкрою.</p>";
  byId("resource-status").textContent =
    `Розкладку розраховано: ${sheets.length} аркушів/залишків, деталей: ${sheets.reduce((sum, sheet) => sum + sheet.placements.length, 0)}. Враховані пропил, припуск, текстура матеріалу та введені обмеження верстата. Алгоритм guillotine best-fit — евристика, потребує порівняння з виробничим оптимізатором.`;
}

function addSelectOptions(select, options, selectedValue) {
  select.replaceChildren(...options.map(([value, label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    return option;
  }));
  if (options.some(([value]) => value === selectedValue)) select.value = selectedValue;
}

function operationProductOptions() {
  return products
    .filter((product) => product.type === "cabinet")
    .map((product) => [product.id, product.name]);
}

function operationPartOptions(productId) {
  const product = products.find((item) => item.id === productId);
  return product
    ? getProductParts(product).map((part) => [part.id, partLabel(part.name)])
    : [];
}

function renderAssemblyPlan() {
  const form = byId("assembly-operation-form");
  const operationsRoot = byId("assembly-plan-operations");
  if (!form || !operationsRoot) return;
  const productSelect = form.elements.namedItem("productId");
  const targetSelect = form.elements.namedItem("targetPartId");
  const dependencySelect = form.elements.namedItem("dependsOn");
  const currentProductId = productSelect.value || selected.productId || products[0]?.id || "";
  addSelectOptions(productSelect, operationProductOptions(), currentProductId);
  const productId = productSelect.value;
  addSelectOptions(targetSelect, operationPartOptions(productId), targetSelect.value || selected.partId || "");
  addSelectOptions(dependencySelect,
    projectResources.assemblyPlan.operations.map((operation) => [operation.id, operation.name]), "");

  operationsRoot.replaceChildren(...projectResources.assemblyPlan.operations.map((operation, index) => {
    const card = document.createElement("form");
    card.className = "assembly-operation";
    card.addEventListener("submit", (event) => event.preventDefault());
    const heading = document.createElement("strong");
    heading.textContent = `${index + 1}. ${operation.name}`;
    card.append(heading);

    const fields = document.createElement("div");
    fields.className = "plan-grid";
    const addField = (labelText, control) => {
      const label = document.createElement("label");
      label.textContent = labelText;
      label.append(control);
      fields.append(label);
    };
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.name = "name";
    nameInput.maxLength = 100;
    nameInput.value = operation.name;
    nameInput.required = true;
    addField("Назва операції", nameInput);
    const product = products.find((item) => item.id === operation.productId);
    const targetPart = product && findPartById(getProductParts(product), operation.targetPartId);
    const kindSelect = document.createElement("select");
    kindSelect.name = "kind";
    addSelectOptions(kindSelect, Object.entries(assemblyOperationLabels), operation.kind);
    addField("Тип операції", kindSelect);
    const productSelect = document.createElement("select");
    productSelect.name = "productId";
    addSelectOptions(productSelect, operationProductOptions(), operation.productId);
    addField("Виріб", productSelect);
    const partSelect = document.createElement("select");
    partSelect.name = "targetPartId";
    addSelectOptions(partSelect, [
      ...operationPartOptions(operation.productId),
      ...(targetPart ? [] : [[operation.targetPartId, "⚠ Втрачена ціль"]]),
    ], operation.targetPartId);
    addField("Цільова деталь", partSelect);
    const approachSelect = document.createElement("select");
    approachSelect.name = "approach";
    addSelectOptions(approachSelect, [
      ["front", "Спереду (+Z)"], ["back", "Ззаду (-Z)"],
      ["left", "Зліва (-X)"], ["right", "Справа (+X)"],
      ["top", "Зверху (+Y)"], ["bottom", "Знизу (-Y)"],
    ], operation.approach);
    addField("Напрямок підходу", approachSelect);
    for (const [fieldName, labelText, min, max] of [
      ["travel", "Хід, мм", 0, 2000],
      ["accessWidth", "Ширина зони, мм", 1, 1000],
      ["accessHeight", "Висота зони, мм", 1, 1000],
    ]) {
      const input = document.createElement("input");
      input.type = "number";
      input.name = fieldName;
      input.min = String(min);
      input.max = String(max);
      input.step = "5";
      input.value = operation[fieldName];
      input.required = true;
      addField(labelText, input);
    }
    const dependencies = document.createElement("select");
    dependencies.name = "dependsOn";
    dependencies.multiple = true;
    dependencies.size = 4;
    addSelectOptions(dependencies, projectResources.assemblyPlan.operations
      .filter((candidate) => candidate.id !== operation.id)
      .map((candidate) => [candidate.id, candidate.name]), "");
    for (const option of dependencies.options) {
      option.selected = operation.dependsOn.includes(option.value);
    }
    addField("Попередні операції", dependencies);
    card.append(fields);
    const actions = document.createElement("div");
    actions.className = "source-actions";
    const save = document.createElement("button");
    save.type = "button";
    save.dataset.saveOperation = operation.id;
    save.textContent = "Зберегти";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.dataset.removeOperation = operation.id;
    remove.textContent = "Видалити";
    actions.append(save, remove);
    card.append(actions);
    for (const item of projectResources.diagnostics || []) {
      if (item.operationId !== operation.id || !operation.dependsOn.includes(item.reference)) continue;
      const note = document.createElement("p");
      note.className = "note";
      note.textContent = `Зовнішня залежність копії: ${item.reference}. Перевірте та збережіть операцію.`;
      card.append(note);
    }
    if (!targetPart) {
      const warning = document.createElement("p");
      warning.className = "note";
      warning.textContent = `Цільова деталь не знайдена в поточному проєкті. Вихідне посилання: ${operation.targetPartId}`;
      card.append(warning);
    }
    return card;
  }));

  const graph = byId("assembly-plan-graph");
  const nodes = projectResources.assemblyPlan.operations;
  const width = Math.max(360, 40 + Math.max(1, ...nodes.map((operation) =>
    (latestAssemblyAnalysis.ranks.get(operation.id) || 0) + 1)) * 220);
  const rowByRank = new Map();
  const positions = new Map();
  for (const operation of nodes) {
    const rank = latestAssemblyAnalysis.ranks.get(operation.id) || 0;
    const row = rowByRank.get(rank) || 0;
    rowByRank.set(rank, row + 1);
    positions.set(operation.id, { x: 20 + rank * 220, y: 22 + row * 76 });
  }
  const height = Math.max(90, 44 + Math.max(1, ...rowByRank.values()) * 76);
  graph.setAttribute("viewBox", `0 0 ${width} ${height}`);
  graph.setAttribute("width", String(width));
  graph.setAttribute("height", String(height));
  const links = nodes.flatMap((operation) => operation.dependsOn
    .filter((dependencyId) => positions.has(dependencyId))
    .map((dependencyId) => {
      const from = positions.get(dependencyId);
      const to = positions.get(operation.id);
      return `<path d="M ${from.x + 178} ${from.y + 24} C ${from.x + 202} ${from.y + 24}, ${to.x - 24} ${to.y + 24}, ${to.x} ${to.y + 24}" fill="none" stroke="#7996a6" stroke-width="2" marker-end="url(#assembly-arrow)"/>`;
    })).join("");
  const graphNodes = nodes.map((operation) => {
    const point = positions.get(operation.id);
    const target = operationTarget(operation);
    const issue = latestAssemblyAnalysis.issues.some((item) =>
      !item.startsWith("Інформація:") && item.startsWith(`${operation.name}:`));
    const color = issue ? "#713d43" : "#254e4a";
    const detail = target ? `${target.product.name} · ${partLabel(target.part.name)}` : "Деталь не знайдена";
    return `<g><title>${escapeHtmlText(operation.name)} — ${escapeHtmlText(detail)}</title>
      <rect x="${point.x}" y="${point.y}" width="178" height="48" rx="6" fill="${color}" stroke="${issue ? "#ff8e86" : "#6ec8ad"}"/>
      <text x="${point.x + 8}" y="${point.y + 18}" fill="#f3f6f7" font-size="11">${escapeHtmlText(operation.name.slice(0, 25))}</text>
      <text x="${point.x + 8}" y="${point.y + 36}" fill="#b9c9d0" font-size="9">${escapeHtmlText(assemblyOperationLabels[operation.kind])}</text></g>`;
  }).join("");
  graph.innerHTML = `<defs><marker id="assembly-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#7996a6"/></marker></defs>${links}${graphNodes}`;

  const report = byId("assembly-plan-report");
  const findings = latestAssemblyAnalysis.issues;
  const errors = findings.filter((item) => !item.startsWith("Інформація:"));
  const information = findings.filter((item) => item.startsWith("Інформація:"));
  report.className = errors.length ? "error" : "valid";
  report.textContent = errors.length
    ? `Фізична перевірка: ${errors.length} зауважень.\n${errors.slice(0, 30).map((item) => `• ${item}`).join("\n")}${errors.length > 30 ? "\n… показані перші 30" : ""}\n\nПорядок розрахований за залежностями; зіткнення перевіряються прямокутними об’ємами та дискретним переміщенням. Це попередня перевірка, а не виробничий допуск.`
    : nodes.length
      ? `Порядок залежностей несуперечливий, перешкод на перевірених монтажних шляхах і зонах доступу не виявлено.${information.length ? `\n${information.slice(0, 20).join("\n")}` : ""}\n\nПеревірка попередня: форма спрощена до прямокутних об’ємів.`
      : "Граф операцій порожній. Додайте операції вручну або створіть чорновий граф.";
  if (constructionChangeNotice) report.textContent += `\n\n${constructionChangeNotice}`;
  renderConstructionChanges();
}

function renderConstructionChanges() {
  const root = byId("assembly-change-options");
  if (!root) return;
  availableConstructionChanges = proposeConstructionChanges();
  if (availableConstructionChanges.length) {
    const heading = document.createElement("h3");
    heading.textContent = "Пропозиції щодо виправлення";
    const note = document.createElement("p");
    note.className = "note";
    note.textContent = "Варіанти розраховані на копії поточного проєкту; нічого не змінюється до натискання «Застосувати варіант».";
    const cards = availableConstructionChanges.map((proposal, index) => {
      const card = document.createElement("section");
      card.className = "construction-change";
      const title = document.createElement("strong");
      title.textContent = proposal.title;
      const summary = document.createElement("p");
      summary.textContent = proposal.summary;
      card.append(title, summary);

      const impact = document.createElement("p");
      impact.className = "change-impact";
      impact.textContent = `Наслідки:\n${proposal.consequences.map((line) => `• ${line}`).join("\n")}`;
      card.append(impact);

      const resolved = document.createElement("p");
      resolved.textContent = `Симуляція усуває зауважень: ${proposal.resolved.length}. ${proposal.resolved.slice(0, 2).join(" · ")}`;
      card.append(resolved);
      if (proposal.remaining.length) {
        const remaining = document.createElement("p");
        remaining.textContent = `Залишаться зауваження: ${proposal.remaining.length}. ${proposal.remaining.slice(0, 2).join(" · ")}`;
        card.append(remaining);
      } else {
        const clear = document.createElement("p");
        clear.textContent = "У цій перевірці інших зауважень не залишилося.";
        card.append(clear);
      }

      const apply = document.createElement("button");
      apply.type = "button";
      apply.dataset.applyConstructionChange = String(index);
      apply.textContent = "Застосувати варіант";
      card.append(apply);
      return card;
    });
    root.replaceChildren(heading, note, ...cards);
    return;
  }
  root.replaceChildren();
  if ([...issueSet(latestAssemblyAnalysis.issues), ...issueSet(latestCollisionIssues)].length) {
    const note = document.createElement("p");
    note.className = "note";
    note.textContent = "Для поточних зауважень безпечний автоматичний варіант не знайдений. Змініть параметри вручну та повторіть перевірку; система не пропонуватиме непідтверджене виправлення.";
    root.append(note);
  }
}

function applyConstructionChange(index) {
  const proposal = availableConstructionChanges[index];
  if (!proposal) return;
  if (proposal.plan) {
    if (!validAssemblyPlan(proposal.plan)) {
      throw new Error("Запропонований граф пошкоджений; варіант не застосований.");
    }
  }
  if (proposal.collisionSettings && !collisionSettingsValid(proposal.collisionSettings)) {
    throw new Error("Запропоновані налаштування руху неприпустимі; варіант не застосований.");
  }
  commitEdit((draft) => {
    if (proposal.plan) draft.resources.assemblyPlan = structuredClone(proposal.plan);
    if (proposal.collisionSettings) draft.resources.collisionSettings = structuredClone(proposal.collisionSettings);
  }, refuseByThrowing);
  if (proposal.collisionSettings) renderCollisionControls();
  constructionChangeNotice = `Застосовано варіант «${proposal.title}». Перевірку перераховано; звірте новий стан конструкції та збережіть проєкт звичайним способом.`;
  renderModel();
}

function operationFromForm(form, id) {
  const values = new FormData(form);
  if (["travel", "accessWidth", "accessHeight"].some((key) =>
    String(values.get(key) ?? "").trim() === "")) {
    throw new Error("Укажіть хід і розміри монтажної зони.");
  }
  return {
    id,
    name: String(values.get("name") || "").trim(),
    kind: String(values.get("kind") || ""),
    productId: String(values.get("productId") || ""),
    targetPartId: String(values.get("targetPartId") || ""),
    approach: String(values.get("approach") || ""),
    travel: Number(values.get("travel")),
    accessWidth: Number(values.get("accessWidth")),
    accessHeight: Number(values.get("accessHeight")),
    dependsOn: values.getAll("dependsOn").map(String),
  };
}

function showAssemblyPlanError(message) {
  const report = byId("assembly-plan-report");
  report.className = "error";
  report.textContent = message;
}

function addAssemblyPlanOperation(operation) {
  const nextPlan = { operations: [...projectResources.assemblyPlan.operations, operation] };
  if (!validAssemblyPlan(nextPlan)) {
    throw new Error("Перевірте назву, тип операції, напрямок і розміри монтажної зони.");
  }
  if (!operationTarget(operation)) {
    throw new Error("Виберіть наявний виріб і цільову деталь.");
  }
  let map = new Map();
  commitEdit((draft) => {
    draft.resources.assemblyPlan.operations.push(structuredClone(operation));
    map = bindInDraft(draft, operation);
  }, refuseByThrowing);
  followPanelKeys(map);
}

// Operations follow a copied cabinet. A target without a mapping keeps its raw reference, so a lost
// target stays lost in the copy. A dependency on another cabinet keeps pointing at that operation.
function copyProductOperations(operations, sourceId, cloneId, partIds, nextId) {
  const own = operations.filter((operation) => operation.productId === sourceId);
  const ids = new Map(own.map((operation) => [operation.id, nextId()]));
  return own.map((operation) => ({
    ...structuredClone(operation),
    id: ids.get(operation.id),
    productId: cloneId,
    targetPartId: partIds.get(operation.targetPartId) ?? operation.targetPartId,
    dependsOn: operation.dependsOn.map((id) => ids.get(id) ?? id),
  }));
}

function bindInDraft(draft, operation) {
  const target = draft.products.find((item) => item.id === operation.productId);
  if (!panelIdentityEligible(target) || !generatedParts(target).some((part) => part.id === operation.targetPartId)) return new Map();
  return activateInDraft(target, draft);
}

function refuseByThrowing(errors) {
  throw new Error(`Зміну не застосовано. ${errors.map((error) => error.message).join(" ")}`);
}

function generateDraftAssemblyPlan() {
  const map = new Map();
  commitEdit((draft) => {
    for (const target of draft.products) {
      for (const entry of activateInDraft(target, draft)) map.set(...entry);
    }
    const plan = [];
    for (const product of draft.products) {
      let previousId = null;
      for (const part of getProductParts(product)) {
        const operation = {
          id: `operation-${Date.now()}-${++serial}`,
          name: `Установити: ${partLabel(part.name)}`,
          kind: "install",
          productId: product.id,
          targetPartId: part.id,
          ...assemblyOperationDefaults(),
          approach: part.orientation === "back" ? "back" : "front",
          dependsOn: previousId ? [previousId] : [],
        };
        plan.push(operation);
        previousId = operation.id;
      }
    }
    if (!plan.length) throw new Error("У проєкті немає деталей для побудови плану складання.");
    if (plan.length > 500) throw new Error("Чорновий план перевищує обмеження в 500 операцій.");
    draft.resources.assemblyPlan = { operations: plan };
  }, refuseByThrowing);
  followPanelKeys(map);
}

function renderResourceControls() {
  resourceForm();
  renderCollisionControls();
  latestAssemblyAnalysis = analyzeAssemblyPlan();
  renderAssemblyPlan();
}

function renderCollisionControls() {
  const settings = projectResources.collisionSettings;
  for (const input of document.querySelectorAll("[data-collision-setting]")) {
    const key = input.dataset.collisionSetting;
    if (input.type === "checkbox") input.checked = settings[key];
    else input.value = settings[key];
  }
  const list = byId("environment-zone-list");
  list.replaceChildren(...projectResources.environmentZones.map((zone) => {
    const row = document.createElement("div");
    row.className = "environment-zone-row";
    const label = document.createElement("span");
    label.textContent = `${zone.name} · ${zoneTypeLabels[zone.type]} · центр ${zone.x}, ${zone.y}, ${zone.z} · ${zone.width}×${zone.height}×${zone.depth} мм`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.dataset.removeZone = zone.id;
    remove.textContent = "Видалити";
    remove.setAttribute("aria-label", `Видалити зону ${zone.name}`);
    row.append(label, remove);
    return row;
  }));
}

function readCollisionForm() {
  const settings = {};
  for (const input of document.querySelectorAll("[data-collision-setting]")) {
    const key = input.dataset.collisionSetting;
    if (input.type === "number" && input.value.trim() === "") {
      throw new Error(`Параметр «${input.closest("label")?.textContent.trim()}» не заданий.`);
    }
    settings[key] = input.type === "checkbox" ? input.checked :
      input.type === "number" ? Number(input.value) : input.value;
  }
  if (!collisionSettingsValid(settings)) {
    throw new Error("Перевірте параметри руху, крок перевірки та зазори.");
  }
  if (!Array.isArray(projectResources.environmentZones) ||
      projectResources.environmentZones.length > 200 ||
      !projectResources.environmentZones.every(validEnvironmentZone)) {
    throw new Error("Список об’ємних зон пошкоджений або перевищує 200 записів.");
  }
  return {
    collisionSettings: settings,
    environmentZones: structuredClone(projectResources.environmentZones),
  };
}

function currentCutSignature() {
  const resources = readResourceForm();
  return JSON.stringify({
    products: products.map((product) => ({
      id: product.id,
      name: product.name,
      parts: getProductParts(product).map((part) => ({
        id: part.id, name: partLabel(part.name), length: part.length, width: part.width,
        thickness: part.thickness, material: part.material, edges: part.edges,
      })),
    })),
    resources,
    sheet: byId("sheet").value,
    kerf: Number(byId("kerf").value),
  });
}

function updateRevisionOptions() {
  const select = byId("resource-form")?.elements.namedItem("revision");
  if (!select) return;
  const selectedValue = select.value;
  select.replaceChildren(...projectResources.history.map((item) => {
    const option = document.createElement("option");
    option.value = item.revision;
    option.textContent = `Редакція ${item.revision} · ${item.savedAt}`;
    return option;
  }));
  if (projectResources.history.some((item) => String(item.revision) === selectedValue)) select.value = selectedValue;
}

function partsDrawingSvg() {
  const entries = products.flatMap((product) => getProductParts(product).map((part) => ({ product, part })));
  const cardWidth = 390;
  const cardHeight = 210;
  const columns = 2;
  const rows = Math.max(1, Math.ceil(entries.length / columns));
  const width = columns * cardWidth + 30;
  const height = rows * cardHeight + 70;
  const grooves = new Map(products.flatMap((product) => drawerBottomGrooves(getProductParts(product))
    .map((groove) => [`${product.id}:${groove.partId}`, groove])));
  const cards = entries.map(({ product, part }, index) => {
    const groove = grooves.get(`${product.id}:${part.id}`);
    const x = 15 + index % columns * cardWidth;
    const y = 55 + Math.floor(index / columns) * cardHeight;
    const scale = Math.min(280 / part.length, 110 / part.width);
    const rectWidth = part.length * scale;
    const rectHeight = part.width * scale;
    const rectX = x + 24;
    const rectY = y + 34;
    const fill = part.material === "ХДФ" ? "#d8dfe3" : "#eef2f5";
    // The part is drawn with its lower edge at the bottom of the rectangle.
    const grooveMark = !groove ? "" : `${groove.valid
      ? `<rect data-groove="drawer-bottom" x="${rectX}" y="${rectY + rectHeight - (groove.offset + groove.width) * scale}" width="${rectWidth}" height="${groove.width * scale}" fill="#c8d9ea" stroke="#1d4f7c" stroke-width="0.8" stroke-dasharray="4,2"/>
      <text x="${x + 8}" y="${y + 202}" font-size="9" fill="#1d4f7c">Паз під дно ${groove.width}×${groove.depth} мм (шир.×глиб.), ${groove.offset} мм від низу, наскрізний, зсередини</text>`
      : `<text x="${x + 8}" y="${y + 202}" font-size="9" fill="#9b1c1c">${describeGroove(groove)}</text>`}`;
    return `<g font-family="Arial,sans-serif" fill="#17212b">
      <text x="${x + 8}" y="${y + 16}" font-size="12">${index + 1}. ${escapeHtmlText(partLabel(part.name))} · ${escapeHtmlText(product.name)}</text>
      <rect x="${rectX}" y="${rectY}" width="${rectWidth}" height="${rectHeight}" fill="${fill}" stroke="#111" stroke-width="1.5"/>
      <line x1="${rectX}" y1="${rectY + rectHeight + 13}" x2="${rectX + rectWidth}" y2="${rectY + rectHeight + 13}" stroke="#253746"/>
      <text x="${rectX + rectWidth / 2}" y="${rectY + rectHeight + 27}" font-size="11" text-anchor="middle">${part.length} мм</text>
      <text x="${rectX + rectWidth + 8}" y="${rectY + rectHeight / 2}" font-size="11">${part.width} мм</text>
      <text x="${x + 8}" y="${y + 190}" font-size="10">Товщина ${part.thickness} мм · ${escapeHtmlText(materialLabel(part.material || product.parameters.color))} · Крайки: ${escapeHtmlText(partEdgeLabel(part))}</text>
      ${grooveMark}
    </g>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">
    <rect width="100%" height="100%" fill="white"/>
    <text x="15" y="24" font-family="Arial,sans-serif" font-size="16" font-weight="bold" fill="#14202c">Креслення деталей · розміри в мм · ескіз, перевірити перед виробництвом</text>
    ${cards}
    <text x="15" y="${height - 12}" font-family="Arial,sans-serif" font-size="10" fill="#333">${grooves.size ? "Показані лише пази під дно шухляд. Отвори, присадка та інші технологічні операції не задані." : "Отвори, присадка та технологічні операції не задані."}</text>
  </svg>`;
}

function assemblyDrawingSvg() {
  let nextProductY = 76;
  const productCards = products.filter((product) => product.type === "cabinet").map((product, productIndex) => {
    const parts = getProductParts(product);
    const parameters = product.parameters;
    const scale = Math.min(470 / parameters.width, 390 / parameters.height);
    const baseX = 35;
    const baseY = nextProductY;
    const cabinetWidth = parameters.width * scale;
    const cabinetHeight = parameters.height * scale;
    const listedParts = parts.map((part, index) => {
      const box = part.orientation ? partBox(part, product) : panelBox(part, product);
      const left = baseX + (box.center[0] - (product.x - parameters.width / 2)) * scale - box.size[0] * scale / 2;
      const top = baseY + (parameters.height - box.center[1] - box.size[1] / 2) * scale;
      const rectWidth = Math.max(2, box.size[0] * scale);
      const rectHeight = Math.max(2, box.size[1] * scale);
      const fill = part.orientation === "front" ? "#9cc9df" : part.orientation === "back" ? "#d0d5d9" : "#d9c39d";
      return `<g font-family="Arial,sans-serif">
        <rect x="${left}" y="${top}" width="${rectWidth}" height="${rectHeight}" fill="${fill}" fill-opacity="0.62" stroke="#1b2b39" stroke-width="1"/>
        <text x="${left + rectWidth / 2}" y="${top + rectHeight / 2 + 3}" font-size="9" text-anchor="middle" fill="#101820">${index + 1}</text>
      </g>`;
    }).join("");
    const listX = 550;
    const listY = baseY + 10;
    const partRows = parts.map((part, index) =>
      `<text x="${listX}" y="${listY + index * 19}" font-size="11">${index + 1}. ${escapeHtmlText(partLabel(part.name))} — ${part.length}×${part.width}×${part.thickness} мм; ${escapeHtmlText(materialLabel(part.material || parameters.color))}</text>`
    ).join("");
    const hardwareY = listY + parts.length * 19 + 14;
    const hardware = (product.hardwareComponents || []).map((component, index) =>
      `<text x="${listX}" y="${hardwareY + index * 18}" font-size="10">${index + 1}. ${escapeHtmlText(component.id)} · ${escapeHtmlText(hardwareCategoryLabels[component.category] || component.category)} · ${escapeHtmlText(component.type)} ${escapeHtmlText(component.model)} · ${escapeHtmlText(componentReference(product, component))}</text>`
    ).join("");
    const connectionSummary = (product.connections || []).map((connection, index) => {
      const componentCount = (connection.componentIds || []).length;
      const partName = (partId) => findPartById(parts, partId)?.name || partId;
      return `<text x="${listX}" y="${hardwareY + ((product.hardwareComponents || []).length + index) * 18 + 20}" font-size="10">${escapeHtmlText(connection.id)} · ${escapeHtmlText(connection.name)}: ${escapeHtmlText(partName(connection.partA))} / ${escapeHtmlText(partName(connection.partB))} · кріплення: ${componentCount} · відступ ${connection.edgeInset} мм</text>`;
    }).join("");
    const listHeight = 120 + parts.length * 19 +
      (product.hardwareComponents || []).length * 18 + (product.connections || []).length * 18;
    nextProductY += Math.max(cabinetHeight + 70, listHeight) + 35;
    return `<g font-family="Arial,sans-serif" fill="#17212b">
      <text x="25" y="${baseY - 38}" font-size="16" font-weight="bold">${productIndex + 1}. ${escapeHtmlText(product.name)} · ${parameters.width}×${parameters.height}×${parameters.depth} мм</text>
      <rect x="${baseX}" y="${baseY}" width="${cabinetWidth}" height="${cabinetHeight}" fill="none" stroke="#31546a" stroke-width="2"/>
      ${listedParts}
      <text x="${listX}" y="${baseY - 9}" font-size="13" font-weight="bold">Деталі та елементи моделі</text>
      ${partRows}
      ${hardware.length ? `<text x="${listX}" y="${hardwareY - 8}" font-size="12" font-weight="bold">Фурнітура / посилання</text>${hardware}` : ""}
      ${connectionSummary}
      <text x="25" y="${baseY + cabinetHeight + 24}" font-size="10">Нумерація на схемі відповідає списку деталей. Ескіз; не монтажне креслення.</text>
    </g>`;
  }).join("");
  const height = Math.max(160, nextProductY);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000mm" height="${height}mm" viewBox="0 0 1000 ${height}">
    <rect width="100%" height="100%" fill="white"/>
    <text x="25" y="28" font-family="Arial,sans-serif" font-size="17" font-weight="bold" fill="#14202c">Схема складання · склад і прив’язки елементів проєкту</text>
    ${productCards}
    <text x="25" y="${height - 12}" font-family="Arial,sans-serif" font-size="10" fill="#333">Операції, отвори та виробничі координати, відсутні в моделі, тут не показані.</text>
  </svg>`;
}

// Front elevation: parts are projected onto the X/Y plane and drawn far-to-near along Z, so doors
// cover the carcase. local=true uses the cabinet's own axes (its front faces the viewer),
// local=false uses project coordinates seen from +Z, where turned cabinets show their side or back.
function facadeEntries(product, local) {
  const custom = new Set(product.customParts);
  const hinges = new Map(getMotionAssemblies(product)
    .filter((motion) => motion.kind === "door").map((motion) => [motion.parts[0].part.id, motion.hingeSide]));
  return getProductParts(product).map((part) => {
    const isCustom = custom.has(part);
    const box = local
      ? (isCustom ? { size: [part.length, part.thickness, part.width], center: [part.x, part.y, part.z] } : partLocalBox(part, product))
      : (isCustom ? panelBox(part, product) : partBox(part, product));
    const kind = isCustom ? "custom"
      : part.orientation === "back" ? "back"
        : part.orientation === "front" ? "front"
          : part.orientation === "drawer" || part.orientation === "drawer-side" ? "drawer"
            : "carcase";
    return { product, part, kind, bounds: boundsOf(box), hingeSide: local ? hinges.get(part.id) : undefined };
  });
}

const facadeStyles = {
  back: 'fill="#eef1f3" stroke="#9aa6ae"',
  carcase: 'fill="#e3cfae" stroke="#1d344d"',
  drawer: 'fill="#efe4d2" stroke="#53616d"',
  custom: 'fill="#b9d3c6" stroke="#2f4f45"',
  front: 'fill="#d9bf98" fill-opacity="0.45" stroke="#53616d" stroke-dasharray="4,2"',
};

function facadeView(entries, { left, top, maxWidth, maxHeight }) {
  const minX = Math.min(...entries.map(({ bounds }) => bounds[0].min));
  const maxX = Math.max(...entries.map(({ bounds }) => bounds[0].max));
  const minY = Math.min(0, ...entries.map(({ bounds }) => bounds[1].min));
  const maxY = Math.max(...entries.map(({ bounds }) => bounds[1].max));
  const scale = Math.min(maxWidth / Math.max(1, maxX - minX), maxHeight / Math.max(1, maxY - minY));
  const toX = (value) => left + (value - minX) * scale;
  const toY = (value) => top + (maxY - value) * scale;
  const ordered = entries.slice().sort((a, b) =>
    (a.bounds[2].min + a.bounds[2].max) - (b.bounds[2].min + b.bounds[2].max));
  const shapes = ordered.map(({ part, kind, bounds, hingeSide }) => {
    const x = toX(bounds[0].min);
    const y = toY(bounds[1].max);
    const width = Math.max(0.5, (bounds[0].max - bounds[0].min) * scale);
    const height = Math.max(0.5, (bounds[1].max - bounds[1].min) * scale);
    // Opening lines meet at the hinge side, as on furniture drawings.
    const opening = hingeSide
      ? (() => {
        const hingeX = hingeSide === "left" ? x : x + width;
        const freeX = hingeSide === "left" ? x + width : x;
        return `<polyline points="${freeX},${y} ${hingeX},${y + height / 2} ${freeX},${y + height}" fill="none" stroke="#53616d" stroke-width="0.8" stroke-dasharray="5,3"/>`;
      })()
      : "";
    return `<rect data-part-kind="${kind}" x="${x}" y="${y}" width="${width}" height="${height}" ${facadeStyles[kind]} stroke-width="0.8"><title>${escapeHtmlText(partLabel(part.name))}</title></rect>${opening}`;
  }).join("");
  return {
    svg: shapes,
    width: (maxX - minX) * scale,
    height: (maxY - minY) * scale,
    extent: { minX, maxX, minY, maxY },
    toX,
    toY,
  };
}

function facadeSketchSvg(includeCabinets = true, cabinets = products.filter((product) => product.type === "cabinet")) {
  const font = 'font-family="Arial,sans-serif" fill="#17212b"';
  if (!cabinets.length) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 60"><rect width="100%" height="100%" fill="white"/><text x="20" y="35" ${font} font-size="13">У проєкті немає корпусів.</text></svg>`;
  }
  const pageWidth = 820;
  let cursor = 34;
  const blocks = [`<text x="24" y="${cursor}" ${font} font-size="16" font-weight="bold">Ескіз фасадів · вид спереду (з боку +Z проєкту)</text>`];
  const projectEntries = cabinets.flatMap((product) => facadeEntries(product, false));
  const project = facadeView(projectEntries, { left: 40, top: cursor + 44, maxWidth: pageWidth - 80, maxHeight: includeCabinets ? 360 : 300 });
  const labels = cabinets.map((product) => {
    const own = projectEntries.filter((entry) => entry.product === product);
    const minX = Math.min(...own.map(({ bounds }) => bounds[0].min));
    const maxX = Math.max(...own.map(({ bounds }) => bounds[0].max));
    const maxY = Math.max(...own.map(({ bounds }) => bounds[1].max));
    return `<text x="${project.toX((minX + maxX) / 2)}" y="${project.toY(maxY) - 6}" ${font} font-size="10" text-anchor="middle">${escapeHtmlText(product.name)}${product.rotationY ? ` · ${product.rotationY}°` : ""}</text>`;
  }).join("");
  const { minX, maxX, minY, maxY } = project.extent;
  blocks.push(`<g data-view="project">${project.svg}
    <line x1="${project.toX(minX) - 10}" y1="${project.toY(0)}" x2="${project.toX(maxX) + 10}" y2="${project.toY(0)}" stroke="#31546a" stroke-width="1.2"/>
    ${labels}
    <text x="${project.toX((minX + maxX) / 2)}" y="${cursor + 22}" ${font} font-size="11" text-anchor="middle">${Math.round(maxX - minX)} мм</text>
    <text x="22" y="${project.toY((minY + maxY) / 2)}" ${font} font-size="11" text-anchor="middle" transform="rotate(-90 22 ${project.toY((minY + maxY) / 2)})">${Math.round(maxY - minY)} мм</text>
  </g>`);
  cursor += 44 + project.height + 28;
  if (cabinets.some((product) => product.rotationY)) {
    blocks.push(`<text x="24" y="${cursor}" ${font} font-size="10">Корпуси, повернуті на 90° або 270°, на загальному виді видно збоку, на 180° — з боку задньої стінки.</text>`);
    cursor += 20;
  }
  if (includeCabinets) {
    cabinets.forEach((product, index) => {
      const p = product.parameters;
      cursor += 18;
      blocks.push(`<text x="24" y="${cursor}" ${font} font-size="13" font-weight="bold">${index + 1}. ${escapeHtmlText(product.name)} · ${p.width}×${p.height}×${p.depth} мм · фасад корпуса${product.rotationY ? ` (корпус повернутий на ${product.rotationY}°)` : ""}</text>`);
      const view = facadeView(facadeEntries(product, true), { left: 60, top: cursor + 34, maxWidth: 420, maxHeight: 300 });
      const e = view.extent;
      const sketchPanels = p.layout ? layoutParts(p) : [];
      const counts = p.layout
        ? `Двері: ${p.doors} · полиці: ${sketchPanels.filter((part) => part.orientation === "horizontal").length} · перегородки: ${sketchPanels.filter((part) => part.orientation === "vertical").length} (ескіз) · ${escapeHtmlText(materialLabel(p.color))}`
        : `Двері: ${p.doors} · шухляди: ${p.drawers} · полиці: ${p.shelves}${p.divider ? " · перегородка" : ""} · ${escapeHtmlText(materialLabel(p.color))}`;
      blocks.push(`<g data-cabinet="${escapeHtmlText(product.id)}">${view.svg}
        <text x="${view.toX((e.minX + e.maxX) / 2)}" y="${cursor + 26}" ${font} font-size="11" text-anchor="middle">${p.width} мм</text>
        <text x="44" y="${view.toY((e.minY + e.maxY) / 2)}" ${font} font-size="11" text-anchor="middle" transform="rotate(-90 44 ${view.toY((e.minY + e.maxY) / 2)})">${p.height} мм</text>
        <text x="${60 + view.width + 24}" y="${cursor + 52}" ${font} font-size="11">${counts}</text>
      </g>`);
      cursor += 34 + view.height + 24;
    });
  }
  cursor += 10;
  blocks.push(`<text x="24" y="${cursor}" ${font} font-size="10">Ескіз за моделлю FURNIX: штрихові лінії — відкривання дверей до петель. Не робоче креслення; зазори та фурнітура не показані.</text>`);
  const height = cursor + 16;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pageWidth}" height="${height}" viewBox="0 0 ${pageWidth} ${height}">
    <rect width="100%" height="100%" fill="white"/>
    ${blocks.join("\n")}
  </svg>`;
}

function renderFacadeSketch() {
  const target = byId("facade-sketch");
  if (target) target.innerHTML = facadeSketchSvg(false);
}

function dxfText(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/[^\x20-\x7e]/g, (character) =>
    `\\U+${character.charCodeAt(0).toString(16).padStart(4, "0").toUpperCase()}`);
}

function dxfDocument() {
  const pairs = [];
  const pair = (code, value) => pairs.push(String(code), String(value));
  const line = (x1, y1, x2, y2, layer = "DIMENSIONS") => {
    pair(0, "LINE"); pair(8, layer);
    pair(10, x1); pair(20, y1); pair(30, 0);
    pair(11, x2); pair(21, y2); pair(31, 0);
  };
  const text = (value, x, y, height = 8, layer = "ANNOTATIONS") => {
    pair(0, "TEXT"); pair(8, layer);
    pair(10, x); pair(20, y); pair(30, 0);
    pair(40, height); pair(1, dxfText(value));
  };
  const polyline = (x, y, width, height) => {
    pair(0, "POLYLINE"); pair(8, "PART_OUTLINES"); pair(66, 1); pair(70, 1);
    for (const [px, py] of [[x, y], [x + width, y], [x + width, y + height], [x, y + height]]) {
      pair(0, "VERTEX"); pair(8, "PART_OUTLINES");
      pair(10, px); pair(20, py); pair(30, 0); pair(70, 0);
    }
    pair(0, "SEQEND");
  };
  pair(0, "SECTION"); pair(2, "HEADER");
  pair(9, "$ACADVER"); pair(1, "AC1009");
  pair(9, "$INSBASE"); pair(10, 0); pair(20, 0); pair(30, 0);
  pair(0, "ENDSEC");
  pair(0, "SECTION"); pair(2, "TABLES");
  pair(0, "TABLE"); pair(2, "LAYER"); pair(70, 3);
  for (const [name, color] of [["PART_OUTLINES", 7], ["DIMENSIONS", 3], ["ANNOTATIONS", 5]]) {
    pair(0, "LAYER"); pair(2, name); pair(70, 0); pair(62, color); pair(6, "CONTINUOUS");
  }
  pair(0, "ENDTAB"); pair(0, "ENDSEC");
  pair(0, "SECTION"); pair(2, "ENTITIES");
  text("FURNIX PART OUTLINES - UNITS MM - SCHEMATIC ONLY - NO HOLES OR CNC OPERATIONS", 0, 0, 10);
  let cursorX = 100;
  let cursorY = -100;
  let rowDepth = 0;
  for (const product of products) {
    const parts = getProductParts(product);
    for (const part of parts) {
      if (cursorX > 100 && cursorX + part.length > 2400) {
        cursorX = 100;
        cursorY -= rowDepth + 180;
        rowDepth = 0;
      }
      const x = cursorX;
      const y = cursorY - part.width;
      polyline(x, y, part.length, part.width);
      line(x, y - 22, x + part.length, y - 22);
      line(x, y - 28, x, y - 16);
      line(x + part.length, y - 28, x + part.length, y - 16);
      text(`${part.length} mm`, x + part.length / 2 - 20, y - 36, 7);
      line(x - 22, y, x - 22, y + part.width);
      line(x - 28, y, x - 16, y);
      line(x - 28, y + part.width, x - 16, y + part.width);
      text(`${part.width} mm`, x - 48, y + part.width / 2, 7);
      text(`${product.name} | ${partLabel(part.name)} | ${part.length}x${part.width}x${part.thickness} mm`, x, cursorY + 18, 8);
      text(`ID=${part.id} | MAT=${materialLabel(part.material || product.parameters.color)} | EDGES=${partEdgeLabel(part)}`, x, cursorY + 7, 6);
      text("OPERATIONS=NOT_DEFINED", x, cursorY - 4, 6);
      cursorX += part.length + 150;
      rowDepth = Math.max(rowDepth, part.width + 90);
    }
    for (const component of product.hardwareComponents || []) {
      text(`HARDWARE ID=${component.id} | PRODUCT=${product.name} | GROUP=${hardwareCategoryLabels[component.category] || component.category} | TYPE=${component.type} | MODEL=${component.model} | LENGTH=${component.dimensions.length ?? ""} | DIA=${component.dimensions.diameter ?? ""} | REF=${componentReference(product, component)}`,
        100, cursorY - rowDepth - 24, 6);
      cursorY -= 18;
    }
    cursorX = 100;
    cursorY -= rowDepth + 180;
    rowDepth = 0;
  }
  text("NO DRILLING DATA OR MANUFACTURING COORDINATES ARE INCLUDED", 100, cursorY, 8);
  pair(0, "ENDSEC"); pair(0, "EOF");
  return pairs.join("\r\n");
}

// focus: a product to frame instead of the whole project (used by the sketch mode).
function setView(name, focus = null) {
  const bounds = new THREE.Box3();
  if (focus) {
    for (const part of getProductParts(focus)) {
      const box = part.orientation ? partBox(part, focus) : panelBox(part, focus);
      const [min, max] = boundsOf(box).reduce((pair, range) =>
        [[...pair[0], range.min / 1000], [...pair[1], range.max / 1000]], [[], []]);
      bounds.expandByPoint(new THREE.Vector3(...min)).expandByPoint(new THREE.Vector3(...max));
    }
  } else {
    bounds.setFromObject(modelGroup);
  }
  activeView = name;
  if (name === "3d" || bounds.isEmpty()) {
    activeView = "3d";
    activeCamera = camera;
    controls.object = camera;
    controls.enableRotate = true;
    frameAssembly(bounds);
  } else {
    const center = bounds.getCenter(new THREE.Vector3()).toArray();
    const size = bounds.getSize(new THREE.Vector3()).toArray();
    orthoCamera.position.fromArray(viewCameraPosition(name, center, size));
    orthoCamera.up.fromArray(viewPresets[name].up);
    orthoCamera.zoom = 1;
    orthoCamera.far = Math.max(...size, 1) * 10;
    activeCamera = orthoCamera;
    controls.object = orthoCamera;
    controls.enableRotate = false;
    controls.target.fromArray(center);
    orthoCamera.lookAt(controls.target);
    fitOrthoCamera(size);
    controls.update();
  }
  menuBar.querySelectorAll("button[data-view]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.view === activeView));
  });
}

let orthoViewSize = [1, 1, 1];
function fitOrthoCamera(size = orthoViewSize) {
  orthoViewSize = size;
  if (activeView === "3d") return;
  const aspect = Math.max(1, viewport.clientWidth) / Math.max(1, viewport.clientHeight);
  const { halfWidth, halfHeight } = viewFrustum(activeView, size, aspect);
  Object.assign(orthoCamera, { left: -halfWidth, right: halfWidth, top: halfHeight, bottom: -halfHeight });
  orthoCamera.updateProjectionMatrix();
}

function frameAssembly(bounds = new THREE.Box3().setFromObject(modelGroup)) {
  if (activeView !== "3d") {
    setView(activeView);
    return;
  }
  if (bounds.isEmpty()) return;
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.y, size.z, 1);
  controls.target.copy(center);
  camera.position.set(center.x + span * 2.2, center.y + span * 1.2, center.z + span * 1.0);
  camera.far = Math.max(100, span * 10);
  camera.updateProjectionMatrix();
  controls.update();
}

function clearProductForm() {
  refreshMaterialSelects("oak");
  for (const id of ["name", "width", "height", "depth"]) byId(id).value = "";
  for (const id of ["shelves", "divider", "doors", "drawers"]) byId(id).value = "0";
  byId("back").value = "no";
  byId("thickness").value = "18";
  syncDocumentTitle();
}

function syncInputs(product) {
  if (!product) {
    clearProductForm();
    return;
  }
  const p = product.parameters;
  const values = {
    name: product.name,
    width: p.width,
    height: p.height,
    depth: p.depth,
    thickness: p.thickness,
    shelves: p.shelves,
    divider: cabinetDividerCount(p),
    back: p.back ? "yes" : "no",
    color: p.color,
    doors: p.doors,
    drawers: p.drawers,
  };
  refreshMaterialSelects(p.color);
  // A thickness outside the list (from an opened file) must not leave the field empty.
  const thickness = byId("thickness");
  if (thickness?.options && ![...thickness.options].some((option) => option.value === String(p.thickness))) {
    thickness.append(new Option(String(p.thickness), String(p.thickness)));
  }
  for (const [id, value] of Object.entries(values)) if (byId(id)) byId(id).value = value;
  // The title above the toolbar repeats the name field, so it must not keep a replaced cabinet's name.
  if (typeof syncDocumentTitle === "function") syncDocumentTitle();
}

function selectedProduct() {
  return products.find((product) => product.id === selected.productId) || null;
}

function selectedPart(product) {
  if (!product || !selected.partId) return null;
  if (product.type === "cabinet") {
    const generated = generatedParts(product).find((part) => part.id === selected.partId);
    return generated
      ? { kind: "generated", value: generated }
      : { kind: "custom", value: product.customParts.find((part) => part.id === selected.partId) };
  }
  return null;
}

function createField(labelText, key, value, options = {}) {
  const label = document.createElement("label");
  label.textContent = labelText;
  const input = document.createElement("input");
  input.type = options.type || "number";
  input.name = key;
  input.value = value;
  if (input.type === "number") {
    input.min = options.min ?? "1";
    input.max = options.max ?? "10000";
    input.step = options.step ?? "any";
  }
  if (options.required) input.required = true;
  label.append(input);
  return label;
}

function createSelect(labelText, key, value, options) {
  const label = document.createElement("label");
  label.textContent = labelText;
  const select = document.createElement("select");
  select.name = key;
  for (const [optionValue, optionLabel] of options) {
    const option = document.createElement("option");
    option.value = optionValue;
    option.textContent = optionLabel;
    select.append(option);
  }
  select.value = String(value);
  label.append(select);
  return label;
}

function buildEditor() {
  const editor = byId("assembly-editor");
  editor.replaceChildren();
  const product = selectedProduct();
  if (!product) return;
  if (selected.hardwareComponentId || hardwareDraft) {
    const component = product.hardwareComponents?.find((item) => item.id === selected.hardwareComponentId);
    if (component || hardwareDraft) {
      byId("assembly-delete").textContent = component ? "Видалити компонент" : "Скасувати";
      buildHardwareEditor(editor, product, component);
      return;
    }
  }
  if (selected.connectionId) {
    const connection = product.connections?.find((item) => item.id === selected.connectionId);
    if (connection) {
      byId("assembly-delete").textContent = "Видалити з’єднання";
      buildConnectionProperties(editor, product, connection);
      return;
    }
  }
  if (selected.connectionId) {
    const connection = product.connections?.find((item) => item.id === selected.connectionId);
    if (connection) {
      buildConnectionProperties(editor, product, connection);
      return;
    }
  }
  const heading = document.createElement("h2");
  heading.textContent = selected.partId ? "Властивості деталі" : "Властивості виробу";
  editor.append(heading);
  if (!selected.partId && product.sourceInfo) {
    const sourceNote = document.createElement("p");
    sourceNote.className = "note";
    sourceNote.textContent = product.sourceInfo.kind === "external-csv"
      ? `Джерело: ${product.sourceInfo.reference || "зовнішній CSV"} · файл «${product.sourceInfo.name}» · одиниці: ${product.sourceInfo.unit}. Геометрія побудована за параметрами FURNIX; вихідний 3D-об’єкт не імпортований.`
      : `Джерело: ${product.sourceInfo.kind === "personal-library" ? "особиста бібліотека" : "бібліотека FURNIX"} · ${product.sourceInfo.name}.`;
    editor.append(sourceNote);
  }
  const form = document.createElement("form");
  form.id = "assembly-properties";
  if (!selected.partId && product.type === "cabinet") {
    form.append(
      createField("Назва", "name", product.name, { type: "text" }),
      createField("Ширина, мм", "width", product.parameters.width, { min: 300, max: 3000 }),
      createField("Висота, мм", "height", product.parameters.height, { min: 300, max: 3000 }),
      createField("Глибина, мм", "depth", product.parameters.depth, { min: 200, max: 1200 }),
      createField("Товщина плити, мм", "thickness", product.parameters.thickness, { min: 10, max: 40 }),
      createField("Полиць, шт.", "shelves", product.parameters.shelves, { min: 0, max: 12 }),
      createField("Положення X, мм", "x", product.x, { min: -100000, max: 100000 }),
      createField("Висота встановлення Y, мм", "y", product.y || 0, { min: -100000, max: 100000 }),
      createField("Положення Z, мм", "z", product.z, { min: -100000, max: 100000 }),
      createSelect("Поворот навколо Y", "rotationY", product.rotationY || 0, [
        ["0", "0°"], ["90", "90°"], ["180", "180°"], ["270", "270°"],
      ]),
      createField("Фасадів, шт.", "doors", product.parameters.doors, { min: 0, max: 2 }),
      createField("Шухляд, шт.", "drawers", product.parameters.drawers, { min: 0, max: 4 }),
      createSelect("Матеріал корпуса", "color", product.parameters.color, caseMaterialOptions(product.parameters.color)),
    );
    const divider = document.createElement("label");
    divider.textContent = "Центральна перегородка";
    divider.innerHTML += `<select name="divider"><option value="yes">Так</option><option value="no">Ні</option></select>`;
    divider.querySelector("select").value = product.parameters.divider ? "yes" : "no";
    const back = document.createElement("label");
    back.textContent = "Задня стінка";
    back.innerHTML += `<select name="back"><option value="yes">Так</option><option value="no">Ні</option></select>`;
    back.querySelector("select").value = product.parameters.back ? "yes" : "no";
    form.append(divider, back);
  } else {
    const chosen = selectedPart(product);
    if (!chosen?.value) return;
    const part = chosen.value;
    const detailFields = chosen.kind === "generated"
      ? { name: partLabel(part.name), length: part.length, width: part.width, thickness: part.thickness, x: part.x, y: part.y, z: part.z }
      : part;
    for (const key of ["name", "length", "width", "thickness", "x", "y", "z"]) {
      form.append(createField(
        ({ name: "Назва", length: "Довжина X, мм", width: "Ширина Z, мм", thickness: "Товщина Y, мм", x: "Положення X, мм", y: "Положення Y, мм", z: "Положення Z, мм" })[key],
        key,
        detailFields[key],
        key === "name" ? { type: "text" } : { min: key === "x" || key === "y" || key === "z" ? -10000 : 1, max: 10000 },
      ));
    }
    if (chosen.kind === "generated") {
      const note = document.createElement("p");
      note.className = "note";
      note.textContent = "Збереження створить локальну правку деталі; базові розміри виробу залишаться параметричними.";
      form.append(note);
    }
  }
  const save = document.createElement("button");
  save.type = "submit";
  save.className = "primary";
  save.textContent = "Застосувати властивості";
  form.append(save);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    applyEditor(form, product);
  });
  editor.append(form);
  const shelfIndex = selected.partId ? shelfIndexOf(product, selected.partId) : -1;
  if (shelfIndex >= 0) buildShelfActions(editor, product, shelfIndex);
  byId("assembly-delete").textContent = selected.partId && selectedPart(product)?.kind === "generated"
    ? "Скинути правку"
    : "Видалити";
  if (jointDraft) {
    byId("assembly-delete").textContent = "Скасувати";
    buildJointCreator(editor, product);
  }
}

let jointDraft = false;

function buildHardwareEditor(editor, product, component = null) {
  const parts = [...generatedParts(product), ...product.customParts];
  if (!parts.length) {
    const note = document.createElement("p");
    note.className = "error";
    note.textContent = "Спочатку додайте деталь, щоб указати відносне посилання на установку.";
    editor.append(note);
    return;
  }
  const form = document.createElement("form");
  form.id = "assembly-hardware-form";
  const heading = document.createElement("h2");
  heading.textContent = component ? "Компонент кріплення" : "Новий компонент кріплення";
  form.append(heading);
  form.append(createSelect("Тип", "type", component?.type || "confirmat", hardwareTypes));
  form.append(createSelect("Група", "category", component?.category || "case-joint",
    Object.entries(hardwareCategoryLabels)));
  form.append(createField("Модель / артикул", "model", component?.model || "", {
    type: "text", required: true,
  }));
  const dimensions = component?.dimensions || {};
  for (const [key, label] of [
    ["length", "Довжина, мм"],
    ["diameter", "Діаметр, мм"],
    ["width", "Ширина, мм"],
    ["height", "Висота, мм"],
  ]) {
    form.append(createField(label, key, dimensions[key] ?? "", {
      min: 0, max: 10000, step: "any",
    }));
  }
  const partSelect = createSelect("Деталь для відносного посилання", "partId",
    component?.installationPoint?.partId || parts[0].id,
    parts.map((part) => [part.id, partLabel(part.name)]));
  form.append(partSelect);
  form.append(createField("Місце встановлення (опис)", "reference",
    component?.installationPoint?.reference || "", { type: "text", required: true }));
  const note = document.createElement("p");
  note.id = "assembly-connection-note";
  note.textContent = "Розміри та модель вводяться за вибраним виробом. Посилання описує деталь і місце встановлення; координати, отвори та присадка не розраховуються.";
  form.append(note);
  const submit = document.createElement("button");
  submit.type = "submit";
  submit.className = "primary";
  submit.textContent = component ? "Зберегти компонент" : "Додати компонент";
  form.append(submit);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const model = String(data.get("model") || "").trim().slice(0, 120);
    const category = String(data.get("category"));
    const type = String(data.get("type"));
    const partId = String(data.get("partId"));
    const reference = String(data.get("reference") || "").trim().slice(0, 120);
    const dimensions = {};
    for (const key of ["length", "diameter", "width", "height"]) {
      const raw = String(data.get(key) || "").trim();
      if (!raw) continue;
      const value = Number(raw);
      if (!Number.isFinite(value) || value <= 0 || value > 10000) {
        note.textContent = `Перевірте поле «${key}»: розмір має бути більшим за 0 і не перевищувати 10000 мм.`;
        note.className = "error";
        return;
      }
      dimensions[key] = value;
    }
    if (!hardwareTypeLabels[type] || !hardwareCategories.has(category) || !model || !reference ||
        !parts.some((part) => part.id === partId)) {
      note.textContent = "Укажіть тип, групу, модель, деталь і місце встановлення.";
      note.className = "error";
      return;
    }
    const next = {
      id: component?.id || `hardware-${++serial}`,
      category,
      type,
      model,
      dimensions,
      installationPoint: { kind: "part-reference", partId, reference },
    };
    if (!editProduct(product.id, (target) => {
      if (component) Object.assign(target.hardwareComponents.find((item) => item.id === component.id), next);
      else (target.hardwareComponents ||= []).push(next);
    })) return;
    hardwareDraft = false;
    selected = { productId: product.id, partId: null, connectionId: null, hardwareComponentId: next.id };
    renderTree();
    buildEditor();
    renderModel();
  });
  editor.append(form);
}

function buildJointCreator(editor, product) {
  const parts = [...generatedParts(product), ...product.customParts];
  const section = document.createElement("form");
  section.id = "assembly-connection-form";
  const heading = document.createElement("h2");
  heading.textContent = "Нове з’єднання";
  section.append(heading);
  const describePart = (part) => `${partLabel(part.name)} · ${part.length}×${part.width}×${part.thickness} мм`;
  const makePartSelect = (labelText, name, chosenId, excludedId = null) => {
    const label = document.createElement("label");
    label.textContent = labelText;
    const select = document.createElement("select");
    select.name = name;
    for (const part of parts.filter((item) => item.id !== excludedId)) {
      const option = document.createElement("option");
      option.value = part.id;
      option.textContent = describePart(part);
      select.append(option);
    }
    if (parts.some((part) => part.id === chosenId && part.id !== excludedId)) select.value = chosenId;
    label.append(select);
    return label;
  };
  const firstId = selected.partId && parts.some((part) => part.id === selected.partId)
    ? selected.partId
    : parts.find((part) => part.name === "Боковина правая")?.id || parts[0]?.id;
  const secondId = parts.find((part) =>
    part.id !== firstId && part.name.startsWith("Полка") && !findJoint(product, firstId, part.id).error)?.id ||
    parts.find((part) =>
      part.id !== firstId && !findJoint(product, firstId, part.id).error)?.id ||
    parts.find((part) => part.id !== firstId)?.id;
  section.append(
    makePartSelect("Деталь A", "partA", firstId),
    makePartSelect("Деталь B", "partB", secondId, firstId),
    createField("Кількість конфірматів", "count", "2", { min: 1, max: 8 }),
    createField("Відступ від країв спільного ребра, мм", "edgeInset", "50", { min: 20, max: 500 }),
  );
  const note = document.createElement("p");
  note.id = "assembly-connection-note";
  note.textContent = "Видиме кріплення та точки — ескіз. Реальні отвори, допуски та присадку поки не розраховуємо.";
  section.append(note);
  const submit = document.createElement("button");
  submit.type = "submit";
  submit.className = "primary";
  submit.textContent = "Додати з’єднання";
  section.append(submit);
  section.addEventListener("change", (event) => {
    if (event.target.name === "partA") {
      const partB = section.elements.namedItem("partB");
      if (partB.value === event.target.value) {
        partB.value = [...partB.options].find((option) => option.value !== event.target.value)?.value || "";
      }
    }
    if (event.target.name === "partA" || event.target.name === "partB") {
      const partA = section.elements.namedItem("partA");
      const partB = section.elements.namedItem("partB");
      for (const option of partB.options) option.disabled = option.value === partA.value;
    }
  });
  section.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(section);
    const connection = {
      id: `connection-${++serial}`,
      name: "Конфірмат 6,4×50",
      type: "confirmat-joint",
      partA: String(data.get("partA")),
      partB: String(data.get("partB")),
      edgeInset: Number(data.get("edgeInset")),
    };
    const layout = connectionPositions(product, { ...connection, count: Number(data.get("count")) });
    if (layout.error) {
      note.textContent = layout.error;
      note.className = "error";
      return;
    }
    const count = Number(data.get("count"));
    if (!editProduct(product.id, (target) => {
      createConfirmatComponents(target, connection, count, connection.edgeInset);
      (target.connections ??= []).push(connection);
    })) return;
    jointDraft = false;
    selected = { productId: product.id, partId: null, connectionId: connection.id, hardwareComponentId: null };
    renderTree();
    buildEditor();
    renderModel();
  });
  editor.append(section);
}

function buildConnectionProperties(editor, product, connection) {
  const heading = document.createElement("h2");
  heading.textContent = connection.name;
  editor.append(heading);
  const layout = connectionPositions(product, connection);
  const components = (product.hardwareComponents || [])
    .filter((component) => connection.componentIds?.includes(component.id));
  const note = document.createElement("p");
  note.className = layout.error ? "error" : "note";
  note.textContent = layout.error
    ? `З’єднання потребує перевірки: ${layout.error}`
    : `${components.length} окремих компонентів.\n${components.map((component, index) =>
        `${index + 1}. ${hardwareCategoryLabels[component.category] || component.category} · ${component.type} · модель ${component.model} · Ø${component.dimensions.diameter} × ${component.dimensions.length} мм · точка встановлення: спільне ребро, позиція ${component.installationPoint.distribution.index + 1} з ${component.installationPoint.distribution.count}, відступ ${component.installationPoint.edgeInset} мм`).join("\n")}\nПоказані лише ескізні положення в моделі, а не виробничі координати. Отвори не розраховуються; придатність розмірів потребує документації виробника.`;
  editor.append(note);
}

byId("assembly-add-joint").addEventListener("click", () => {
  const product = selectedProduct();
  if (!product || product.type !== "cabinet") return;
  selected = { productId: product.id, partId: selected.partId, connectionId: null, hardwareComponentId: null };
  hardwareDraft = false;
  jointDraft = true;
  buildEditor();
});

byId("assembly-add-hardware").addEventListener("click", () => {
  const product = selectedProduct();
  if (!product || product.type !== "cabinet") {
    displayGeometryIssues(["Виберіть корпусний виріб, щоб додати кріплення."]);
    return;
  }
  selected = { productId: product.id, partId: null, connectionId: null, hardwareComponentId: null };
  jointDraft = false;
  hardwareDraft = true;
  buildEditor();
});

byId("reset").onclick = () => {
  const product = selectedProduct();
  if (!product || product.type !== "cabinet") return;
  const parameters = {
    name: "Шафа — демонстрація",
    width: 1200,
    height: 2200,
    depth: 600,
    thickness: 18,
    shelves: 4,
    divider: true,
    dividerCount: 1,
    back: true,
    color: "oak",
    doors: 2,
    drawers: 0,
    x: product.x,
    z: product.z,
  };
  const applied = commitEdit((draft) => {
    Object.assign(draft.products.find((item) => item.id === product.id),
      { name: parameters.name, parameters, overrides: {}, customParts: [], connections: [], hardwareComponents: [] });
  });
  if (!applied) return;
  selected = { productId: product.id, partId: null, connectionId: null, hardwareComponentId: null };
  jointDraft = false;
  hardwareDraft = false;
  syncInputs(product);
  renderTree();
  buildEditor();
  renderModel();
};

// Writes accepted products back into the existing objects, so open forms and tools keep their references.
function replaceProducts(next) {
  const existing = new Map(products.map((product) => [product.id, product]));
  const list = next.map((value) => {
    const product = existing.get(value.id);
    if (!product) return value;
    for (const key of Object.keys(product)) delete product[key];
    return Object.assign(product, value);
  });
  products.splice(0, products.length, ...list);
}

// Every project input that an edit may change and undo restores. The file revision, saved history
// and preserved unknown fields are not edited; camera, panels and price catalogues are not inputs.
function projectInputs() {
  const keys = ["assemblyPlan", "collisionSettings", "environmentZones", "materials", "remnants", "cutSettings",
    "supplierProfile", "estimates", "liftCalculations", "liftSpecificationItems"];
  return {
    products,
    countertop: projectResources.countertop ?? null,
    resources: Object.fromEntries(keys.map((key) => [key, projectResources[key]])),
    diagnostics: projectResources.diagnostics || [],
    settings: projectResources.sheetSettings || null,
  };
}

function writeProjectInputs(next) {
  replaceProducts(next.products);
  Object.assign(projectResources, next.resources);
  projectResources.diagnostics = next.diagnostics;
  projectResources.countertop = next.countertop;
  if (next.settings) writeSheetSettings(next.settings);
}

// Sheet settings live in form fields; the accepted values are kept with the project.
function readSheetSettings() {
  const settings = { sheet: byId("sheet").value, kerf: Number(byId("kerf").value), edgeThickness: Number(byId("edgeThickness").value) };
  return settings.sheet && Number.isFinite(settings.kerf) && Number.isFinite(settings.edgeThickness) ? settings : null;
}

function writeSheetSettings(settings) {
  projectResources.sheetSettings = settings;
  for (const key of ["sheet", "kerf", "edgeThickness"]) byId(key).value = String(settings[key]);
}

function buildCandidate(mutate) {
  const normalize = createNormalizer();
  return prepareCandidate(projectInputs(), mutate, {
    normalize: (draft) => {
      normalize(draft);
      updateCountertopElevation(draft.countertop, draft.products);
    },
    integrity: createIntegrityCheck({
      validCabinet: (parameters) => validCabinet(parameters),
      validPlacement: (product) => validCabinetPlacement(product),
      validPart: (part) => !!validPart(part),
      validPlan: (plan) => validAssemblyPlan(plan),
    }),
  });
}

function acceptCandidate(candidate) {
  writeProjectInputs(JSON.parse(candidate.text));
  if (typeof undoHistory !== "undefined") {
    undoHistory.observe();
    renderUndoControls();
  }
}

// One edit, applied whole or not at all, and one undo step. The caller redraws after an accepted change.
function commitEdit(mutate, refuse = (errors) =>
  displayGeometryIssues(errors.map((error) => `Зміну не застосовано. ${error.message}`))) {
  const candidate = buildCandidate(mutate);
  if (candidate.errors.length) {
    refuse(candidate.errors);
    return false;
  }
  acceptCandidate(candidate);
  return true;
}

function editResources(mutate) {
  commitEdit((draft) => mutate(draft.resources, draft), refuseByThrowing);
}

// An edit of one cabinet; `mutate` receives its draft copy and the whole draft.
function editProduct(productId, mutate, refuse) {
  return commitEdit((draft) => {
    const target = draft.products.find((item) => item.id === productId);
    if (!target) throw new Error("Виріб не знайдений.");
    mutate(target, draft);
  }, refuse);
}

// Parameter changes coming from the precision and hardware panels; a refusal is thrown to the panel.
function applyPanelParameters(product, parameters) {
  commitEdit((draft) => {
    draft.products.find((item) => item.id === product.id).parameters = parameters;
  }, refuseByThrowing);
  syncInputs(product);
  renderTree();
  buildEditor();
  renderModel();
}

// Calculates with a draft in place of the project and puts the project back, whatever happens.
function withDraftState(state, work) {
  const list = products.slice();
  const draft = structuredClone(state);
  const resources = Object.fromEntries(Object.keys(draft.resources).map((key) => [key, projectResources[key]]));
  const diagnostics = projectResources.diagnostics;
  const selection = selected;
  products.splice(0, products.length, ...draft.products);
  Object.assign(projectResources, draft.resources);
  projectResources.diagnostics = draft.diagnostics;
  try {
    return work();
  } finally {
    products.splice(0, products.length, ...list);
    Object.assign(projectResources, resources);
    projectResources.diagnostics = diagnostics;
    selected = selection;
  }
}

function previewRules() {
  return {
    parts: (product) => getProductParts(product),
    parametric: (product) => generatedParts({ ...product, overrides: {} }),
    findPart: findPartById,
    jointError: (product, connection) => connectionPositions(product, connection).error ?? null,
    dividers: cabinetDividerCount,
    issues: (state) => withDraftState(state, () => computeSnapshot().issues),
  };
}

// An edit with consequences is shown first; one without them is applied at once.
function proposeChange({ productId, title, mutate, after, refuse }) {
  if (typeof changeWizard === "undefined" || !changeWizard) {
    if (commitEdit(mutate, refuse)) after();
    return;
  }
  const candidate = buildCandidate(mutate);
  if (candidate.errors.length) {
    refuse(candidate.errors);
    return;
  }
  if (!describeChange(projectInputs(), candidate.state, productId, previewRules()).significant) {
    acceptCandidate(candidate);
    after();
    return;
  }
  openWizard({ kind: "change", productId, title, mutate, after, chosen: new Set() });
}

// A cabinet from the library is always shown before it is created.
function proposeCabinet(parameters, sourceInfo = undefined) {
  if (typeof changeWizard === "undefined" || !changeWizard) return addCabinet(parameters, sourceInfo);
  openWizard({ kind: "create", title: `Новий виріб: ${parameters.name}`, values: structuredClone(parameters), sourceInfo });
  return null;
}

// The cabinet a library template would replace: the selected one, also when its detail is selected.
function replacementTarget() {
  const product = selectedProduct();
  if (!product) return { id: null, reason: "не вибрано виріб. Виберіть корпус у дереві або в 3D." };
  if (product.type !== "cabinet") return { id: null, reason: "вибраний виріб не є корпусом." };
  const part = selected.partId ? getProductParts(product).find((item) => item.id === selected.partId) : null;
  return { id: product.id, name: product.name, partName: part ? partLabel(part.name) : null, reason: "" };
}

// Puts a new cabinet where the replaced one stood: same place in the list, same position and rotation.
function putReplacement(draft, targetId, product) {
  const index = draft.products.findIndex((item) => item.id === targetId);
  if (index < 0) throw new Error("Виробу, який треба замінити, уже немає в проєкті.");
  const old = draft.products[index];
  Object.assign(product, { x: old.x, z: old.z, y: old.y || 0, rotationY: old.rotationY || 0 });
  Object.assign(product.parameters, { x: old.x, z: old.z });
  draft.products[index] = product;
}

function replaceCabinet(targetId, parameters, sourceInfo = undefined) {
  if (!validCabinet(parameters)) {
    displayGeometryIssues(["Неможливо замінити виріб: перевірте габарити та параметри."]);
    return null;
  }
  const product = newCabinet(parameters);
  if (sourceInfo) product.sourceInfo = structuredClone(sourceInfo);
  if (!commitEdit((draft) => putReplacement(draft, targetId, product))) return null;
  selectItem(product.id);
  frameAssembly();
  return products.find((item) => item.id === product.id);
}

// A replacement from the library is shown first, naming the cabinet that will go.
function proposeReplacement(targetId, parameters, sourceInfo = undefined) {
  if (typeof changeWizard === "undefined" || !changeWizard) return replaceCabinet(targetId, parameters, sourceInfo);
  const target = products.find((item) => item.id === targetId);
  if (!target) {
    displayGeometryIssues(["Виробу, який треба замінити, уже немає в проєкті."]);
    return null;
  }
  openWizard({ kind: "replace", targetId, targetName: target.name,
    title: `Заміна: «${target.name}» → «${parameters.name}»`, values: structuredClone(parameters), sourceInfo });
  return null;
}

function openWizard(session) {
  closeWizard();
  wizardSession = session;
  sidebar.classList.add("wizard-open");
  sidebar.classList.remove("is-hidden");
  document.body.classList.remove("left-hidden");
  refreshWizard();
}

function closeWizard() {
  if (!wizardSession) return;
  wizardSession = null;
  sidebar.classList.remove("wizard-open");
  changeWizard.hide();
}

// Leaves the project and the form fields as they were before the wizard opened.
function cancelWizard() {
  if (wizardSession?.aiPreview) aiCore.cancel();
  closeWizard();
  if (selectedProduct()) syncInputs(selectedProduct());
  buildEditor();
  renderModel();
}

function wizardMutation(session) {
  if (session.kind === "create" || session.kind === "replace") {
    if (!validCabinet(session.values)) throw new Error("Перевірте габарити та параметри виробу.");
    const position = nextPlacement(session.values.width, session.values.depth);
    const product = newCabinet(session.values, position.x, position.z);
    if (session.sourceInfo) product.sourceInfo = structuredClone(session.sourceInfo);
    session.productId = product.id;
    if (session.kind === "replace") return (draft) => putReplacement(draft, session.targetId, product);
    return (draft) => { draft.products.push(product); };
  }
  return (draft) => {
    session.mutate(draft);
    const target = draft.products.find((item) => item.id === session.productId);
    for (const partId of session.chosen) recalculateOverride(target, partId, previewRules());
  };
}

// Rebuilds the draft, describes it and draws it; the project itself is not touched.
function refreshWizard() {
  const session = wizardSession;
  const view = { kind: session.kind, title: session.title, values: session.values, chosen: session.chosen, errors: [], description: null, readOnly: !!session.aiPreview };
  session.candidate = null;
  session.base = JSON.stringify(projectInputs());
  const serialBeforePreview = serial;
  try {
    const candidate = buildCandidate(wizardMutation(session));
    if (candidate.errors.length) view.errors = candidate.errors.map((error) => error.message);
    else {
      session.candidate = candidate;
      if (session.aiPreview) {
        session.previewSerial = serial;
        const draftProduct = candidate.state.products.find(product => product.id === session.productId);
        view.previewParts = draftProduct ? getProductParts(draftProduct).map(part => part.name) : [];
      }
      const base = projectInputs();
      // Manual edits are listed from the draft without the recalculation choices, so they stay visible.
      const plain = session.kind === "change" ? buildCandidate(session.mutate).state : null;
      view.description = session.kind !== "change"
        ? describeNewCabinet(base, candidate.state, session.productId, previewRules())
        : { ...describeChange(base, candidate.state, session.productId, previewRules()),
          manualEdits: describeChange(base, plain, session.productId, previewRules()).manualEdits };
      if (session.kind === "replace") {
        view.description.replaced = session.targetName;
        view.description.lostOperations = base.resources.assemblyPlan.operations
          .filter((operation) => operation.productId === session.targetId).map((operation) => operation.name);
      }
      withDraftState(candidate.state, () => {
        selected = { productId: session.productId, partId: null, connectionId: null, hardwareComponentId: null };
        drawModel();
      });
    }
  } catch (error) {
    view.errors = [error.message];
  } finally {
    if (session.aiPreview) serial = serialBeforePreview;
  }
  changeWizard.show(view);
}

function applyWizard() {
  const session = wizardSession;
  if (!session?.candidate) return;
  // What was shown must be what is applied: a project changed meanwhile is shown again first.
  if (JSON.stringify(projectInputs()) !== session.base) {
    refreshWizard();
    return;
  }
  if (session.aiPreview && serial !== session.baseSerial) {
    displayGeometryIssues(['Проєкт змінився; скасуйте і створіть перегляд знову.']);
    return;
  }
  closeWizard();
  acceptCandidate(session.candidate);
  if (session.aiPreview) serial = Math.max(serial, session.previewSerial);
  if (session.kind !== "change") {
    selectItem(session.productId);
    frameAssembly();
  } else session.after();
}

function applyEditor(form, product) {
  const data = new FormData(form);
  if (!selected.partId) {
    const next = {
      ...product.parameters,
      width: Number(data.get("width")),
      height: Number(data.get("height")),
      depth: Number(data.get("depth")),
      thickness: Number(data.get("thickness")),
      shelves: Number(data.get("shelves")),
      doors: Number(data.get("doors")),
      drawers: Number(data.get("drawers")),
      color: String(data.get("color")),
      divider: data.get("divider") === "yes",
      back: data.get("back") === "yes",
      x: Number(data.get("x")),
      z: Number(data.get("z")),
    };
    const y = Number(data.get("y"));
    const rotationY = Number(data.get("rotationY"));
    const name = String(data.get("name") || "").trim().slice(0, 80);
    if (!name || !validCabinet(next) ||
        !validCabinetPlacement({ x: next.x, y, z: next.z, rotationY, parameters: next })) {
      displayGeometryIssues([`${product.name}: перевірте назву, параметри, координати та поворот корпуса.`]);
      return;
    }
    // The divider switch must agree with the divider count used by the construction rules.
    if (next.divider !== (cabinetDividerCount(product.parameters) > 0)) next.dividerCount = next.divider ? 1 : 0;
    proposeChange({
      productId: product.id,
      title: `Зміна: ${product.name}`,
      mutate: (draft) => {
        const target = draft.products.find((item) => item.id === product.id);
        Object.assign(target, { name, parameters: structuredClone(next), x: next.x, z: next.z, y, rotationY });
      },
      refuse: (errors) => displayGeometryIssues(errors.map((error) => `Зміну не застосовано. ${error.message}`)),
      after: () => {
        syncInputs(product);
        renderTree();
        buildEditor();
        renderModel();
        frameAssembly();
      },
    });
    return;
  } else {
    const chosen = selectedPart(product);
    if (!chosen?.value) return;
    const value = Object.fromEntries(["name", "length", "width", "thickness", "x", "y", "z"]
      .map((key) => [key, key === "name" ? String(data.get(key) || "").trim().slice(0, 80) : Number(data.get(key))]));
    // The form shows the translated name; an untouched field keeps the stored one.
    if (value.name === partLabel(chosen.value.name)) value.name = chosen.value.name;
    if (!value.name || ![value.length, value.width, value.thickness, value.x, value.y, value.z].every(Number.isFinite) ||
        value.length <= 0 || value.width <= 0 || value.thickness <= 0) {
      displayGeometryIssues(["Перевірте назву та розміри деталі."]);
      return;
    }
    const applied = commitEdit((draft) => {
      const target = draft.products.find((item) => item.id === product.id);
      if (chosen.kind === "custom") Object.assign(target.customParts.find((part) => part.id === chosen.value.id), value);
      else target.overrides[chosen.value.id] = { ...target.overrides[chosen.value.id], ...value };
    });
    if (!applied) return;
  }
  renderTree();
  buildEditor();
  renderModel();
}

function createExportV4Panel() {
  const root = document.createElement("section");
  root.className = "input-source-panel";
  root.innerHTML = `<h3>Копія проєкту у форматі v4</h3>
    <p class="note">Основне збереження використовує формат v5. Тут створюється окремий файл для попереднього редактора.</p>
    <div data-v4="losses"></div>
    <label data-v4="consent" hidden><input type="checkbox"> Виключити операції з втраченою ціллю</label>
    <button type="button" class="primary" data-v4="download">Скачати копію v4</button>`;
  const part = (name) => root.querySelector(`[data-v4="${name}"]`);
  const checkbox = () => part("consent").querySelector("input");
  const build = () => exportV4(structuredClone(projectDocument()), liveParts(), { excludeLost: checkbox().checked });
  const show = () => {
    const result = build();
    const list = document.createElement("ul");
    for (const text of result.losses.length ? result.losses : ["Втрат не виявлено."]) {
      const item = document.createElement("li");
      item.textContent = text;
      list.append(item);
    }
    part("losses").replaceChildren(list);
    part("consent").hidden = !result.blockers.length;
    part("download").disabled = !result.data;
  };
  root.refreshExport = () => { checkbox().checked = false; show(); };
  root.addEventListener("change", show);
  root.addEventListener("click", (event) => {
    if (!event.target.closest('[data-v4="download"]')) return;
    const result = build();
    if (result.data) downloadFile("furnix-project-v4.json", JSON.stringify(result.data, null, 2), "application/json");
    show();
  });
  return root;
}

function panelIdentityEligible(product) {
  return product?.type === "cabinet" && !product.parameters.construction && !product.parameters.constructionOptions?.wallShelf;
}

function syncPanelIdentities() {
  for (const product of products) if (product.parameters?.panelIdentity) reconcilePanels(product);
}

// Issues stable keys to a draft cabinet and rewrites every reference to them. Returns the id map.
function activateInDraft(target, draft) {
  if (!panelIdentityEligible(target) || completeIdentity(target.parameters.panelIdentity)) return new Map();
  const { map, operations } = activatePanelIdentity(target, draft.resources.assemblyPlan.operations);
  draft.resources.assemblyPlan.operations = operations;
  return map;
}

// Part ids changed with an accepted edit: selection, tree and property buttons must follow.
function followPanelKeys(map) {
  if (!map.size) return;
  if (map.has(selected.partId)) selected = { ...selected, partId: map.get(selected.partId) };
  renderTree();
  buildEditor();
}

function shelfIndexOf(product, partId) {
  if (!panelIdentityEligible(product) || product.parameters.layout) return -1;
  const identity = product.parameters.panelIdentity;
  return Array.from({ length: product.parameters.shelves },
    (_, i) => identity ? shelfKey(identity, i) : legacyShelfId(i)).indexOf(partId);
}

function changeShelf(product, index, action, refuse, setup) {
  let partId = null;
  const applied = editProduct(product.id, (target, draft) => {
    activateInDraft(target, draft);
    if (action === "remove") {
      removeShelf(target, index);
      const identity = target.parameters.panelIdentity;
      partId = index < identity.shelves.length ? shelfKey(identity, index) : null;
    } else {
      partId = insertShelf(target, index);
      if (setup) setShelfSupportSetup(target, partId, setup);
    }
  }, refuse);
  if (!applied) return;
  selected = { productId: product.id, partId, connectionId: null, hardwareComponentId: null };
  syncInputs(product);
  renderTree();
  buildEditor();
  renderModel();
}

function buildShelfActions(editor, product, index) {
  const row = document.createElement("div");
  row.className = "source-actions";
  for (const [action, label] of [["remove", "Видалити цю полицю"], ["insert", "Вставити полицю на це місце"]]) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.shelfAction = action;
    button.textContent = label;
    button.disabled = action === "insert" && product.parameters.shelves >= MAX_SHELVES;
    button.addEventListener("click", () => changeShelf(product, index, action));
    row.append(button);
  }
  editor.append(row);
}

function shelfButton(label, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", action);
  return button;
}

function setShelfSupportSetup(product, partId, setup) {
  const options = product.parameters.constructionOptions || {};
  product.parameters.constructionOptions = {
    ...options,
    shelfSupports: { ...options.shelfSupports, [partId]: setup },
  };
}

function shelfSupportDetails(product, part, entry, expanded, attempt) {
  const details = document.createElement("details");
  details.dataset.shelfSupports = part.id;
  details.open = expanded;
  const summary = document.createElement("summary");
  summary.textContent = "Полицетримачі";
  details.append(summary);
  const setup = entry?.settings || {};
  if (entry?.article) {
    const source = document.createElement("a");
    source.href = shelfSupport.source.url;
    source.target = "_blank";
    source.rel = "noopener";
    source.textContent = `${shelfSupport.manufacturer} ${entry.article} · 4 шт. · креслення та характеристики ↗`;
    const explanation = document.createElement("p");
    explanation.textContent = "Для знімної полиці з деревинної плити, дві опори на бік. До 50 кг на чотири опори за даними Häfele.";
    details.append(source, explanation);
  }
  if (entry?.reasons.length) {
    const note = document.createElement("p");
    note.className = "error";
    note.textContent = `${setup.kind === "fixed" ? "" : "Потрібно підібрати полицетримачі. "}${entry.reasons.map(partLabel).join(" ")}`;
    details.append(note);
  }
  if (entry?.supports.length) {
    const targets = document.createElement("p");
    targets.textContent = entry.supports.map(({ panel, sign }) =>
      `${sign < 0 ? "Зліва" : "Справа"}: ${partLabel(panel.name)} (${panel.thickness} мм)`).join(" · ");
    details.append(targets);
  }
  const form = document.createElement("form");
  const kind = createSelect("Тип полиці", "kind", setup.kind || "removable", [["removable", "Знімна"], ["fixed", "Нерухома"]]);
  const params = document.createElement("div");
  params.className = "shelf-fields";
  const fields = [
    ["front", "Передній відступ від крайки полиці, мм"],
    ["rear", "Задній відступ від крайки полиці, мм"],
    ["depth", "Глибина глухого отвору, мм"],
    ["load", "Повне навантаження з полицею, кг"],
  ];
  params.append(...fields.map(([id, label]) => createField(label, id, setup[id] ?? "", { min: 0 })));
  const note = document.createElement("p");
  note.className = "note";
  note.textContent = "Відступи й глибина задані проєктом. Штифт 8 мм, отвір Ø5 мм, опорна площина на 1 мм вище осі за кресленням Häfele.";
  const refresh = () => { params.hidden = note.hidden = kind.firstElementChild.value === "fixed"; };
  kind.addEventListener("change", refresh);
  refresh();
  const save = document.createElement("button");
  save.type = "submit";
  save.textContent = "Зберегти параметри полицетримачів";
  form.append(kind, params, note, save);
  form.addEventListener("submit", event => {
    event.preventDefault();
    attempt(() => {
      const data = new FormData(form);
      const next = Object.fromEntries(fields.map(([key]) => [key, data.get(key) === "" ? null : Number(data.get(key))]));
      applyPanelParameters(product, { ...product.parameters, constructionOptions: {
        ...product.parameters.constructionOptions,
        shelfSupports: { ...product.parameters.constructionOptions?.shelfSupports, [part.id]: { ...next, kind: data.get("kind") } },
      } });
    })();
  });
  details.append(form);
  if (entry?.operations.length) {
    const drilling = document.createElement("details");
    drilling.open = entry.operations.some(op => op.id === focusedDrilling?.id && product.id === focusedDrilling?.productId);
    const label = document.createElement("summary");
    label.textContent = "Показати присадку";
    const datum = document.createElement("p");
    datum.textContent = "X від передньої крайки опори, Y від нижньої. Усі розміри в мм.";
    drilling.append(label, datum);
    drilling.addEventListener("toggle", () => { if (drilling.open && !xrayState.enabled) enableXray?.(); });
    const holes = document.createElement("ol");
    for (const op of entry.operations) {
      const row = document.createElement("li");
      const button = shelfButton(
        `${partLabel(op.partName)} · ${op.face} · X ${+op.x.toFixed(3)}, Y ${+op.y.toFixed(3)} · Ø${op.diameter} × ${op.depth}${op.reused ? " · наявний отвір" : ""}`,
        () => {
          if (!xrayState.enabled) enableXray?.();
          focusedDrilling = { productId: product.id, partId: op.partId, id: op.id };
          selectItem(product.id, op.partId);
        });
      if (op.reason) button.title = partLabel(op.reason);
      row.append(button);
      holes.append(row);
    }
    drilling.append(holes);
    details.append(drilling);
  }
  return details;
}

function updateShelf(product, part, sectionIndex, form) {
  const data = new FormData(form);
  const y = Number(data.get("y"));
  if (!data.get("y")?.trim() || !Number.isFinite(y)) throw new Error("Вкажіть висоту встановлення полиці.");
  if (product.parameters.layout) {
    applySketchLayout(product, movePanel(product.parameters, part.sketchName, y), { partId: part.id, y });
    return;
  }
  const next = Object.fromEntries(["length", "width", "thickness", "x", "y", "z"].map(key =>
    [key, data.get(key)?.trim() ? Number(data.get(key)) : NaN]));
  const name = String(data.get("name") || "").trim().slice(0, 80);
  if (!name || !Object.values(next).every(Number.isFinite) || [next.length, next.width, next.thickness].some(value => value <= 0)) {
    throw new Error("Вкажіть назву, положення та додатні розміри полиці.");
  }
  const p = product.parameters;
  const { left, right } = cabinetSections(p)[sectionIndex];
  const drawers = drawerLayout(p);
  const bottom = drawers?.sectionIndex === sectionIndex ? drawers.zoneTop : p.thickness;
  const fits = (position, size, min, max) => position - size / 2 >= min - 1e-6 && position + size / 2 <= max + 1e-6;
  if (!fits(next.y, next.thickness, bottom, p.height - p.thickness)) {
    throw new Error(drawers?.sectionIndex === sectionIndex
      ? "Полиця виходить за межі вільної висоти секції над шухлядами."
      : "Полиця виходить за межі внутрішньої висоти корпусу.");
  }
  if (!fits(next.x, next.length, left, right) || !fits(next.z, next.width, 0, p.depth)) {
    throw new Error("Полиця виходить за межі секції за шириною або глибиною.");
  }
  editProduct(product.id, target => {
    target.overrides[part.id] = { ...target.overrides[part.id], ...next, name: name === partLabel(part.name) ? part.name : name };
  }, refuseByThrowing);
  selectItem(product.id, part.id);
}

function saveWallShelf(product, values, setup) {
  const { width, depth, thickness, color } = values;
  const x = setup.left + width / 2;
  const z = depth / 2;
  const parameters = {
    width, depth, thickness, height: thickness, color, x, z,
    shelves: 0, divider: false, dividerCount: 0, back: false, doors: 0, drawers: 0,
    constructionOptions: { wallShelf: setup },
  };
  if (!validWallShelfParameters(parameters)) throw new Error("Перевірте розміри, матеріал і числові параметри настінної полиці.");
  let id = product?.id;
  commitEdit(draft => {
    const target = id ? draft.products.find(item => item.id === id) : newCabinet({ ...parameters, name: "Настінна полиця" }, x, z);
    if (!id) {
      draft.products.push(target);
      id = target.id;
    }
    Object.assign(target, { parameters, x, y: setup.bottom, z, rotationY: 0 });
  }, refuseByThrowing);
  selectItem(id);
}

function renderWallShelfEditor(panel, product) {
  const parameters = product?.parameters;
  const setup = parameters?.constructionOptions.wallShelf || {};
  const form = document.createElement("form");
  const fields = document.createElement("div");
  fields.className = "shelf-fields";
  const kind = createSelect("Кріплення", "kind", setup.kind || "concealed", [
    ["open", "Відкриті кронштейни"], ["concealed", "Приховані штифтові полицетримачі"],
  ]);
  const dims = [["width", "Довжина, мм", 600], ["depth", "Глибина, мм", 200], ["thickness", "Товщина, мм", 24]];
  const settings = [
    ["left", "X лівого краю від точки відліку, мм", product ? 0 : nextPlacement(600, 200).x - 300],
    ["bottom", "Y низу від точки відліку, мм", 1400],
    ["payload", "Корисне навантаження, кг"], ["density", "Густина матеріалу, кг/м³"],
  ];
  const openFields = [
    ["span", "Відстань між крайніми кронштейнами, мм"], ["wallUpper", "Верхня точка на стіні від низу полиці, мм"],
    ["wallLower", "Нижня точка на стіні від низу полиці, мм"],
    ["topFix", "Шуруп у зачіп від задньої крайки, мм"], ["bottomFix", "Стопорний шуруп від задньої крайки, мм"],
    ["pilotDiameter", "Діаметр напрямного отвору, мм"], ["pilotDepth", "Глибина напрямного отвору, мм"],
  ];
  const color = parameters?.color || selectedProduct()?.parameters?.color || "oak";
  fields.append(kind,
    ...dims.map(([key, label, initial]) => createField(label, key, parameters?.[key] ?? initial)),
    createSelect("Матеріал", "color", color, caseMaterialOptions(color)),
    createSelect("Тип стіни", "base", setup.base || "unknown", wallShelfBases),
    ...settings.map(([key, label, initial]) => createField(label, key, setup[key] ?? initial ?? "", { min: -100000, max: 100000 })),
  );
  const bracket = document.createElement("fieldset");
  const legend = document.createElement("legend");
  legend.textContent = "Розміри з фактичного кронштейна та обраного кріплення";
  bracket.append(legend, ...openFields.map(([key, label]) => createField(label, key, setup[key] ?? "", { min: 0 })));
  const updateVariant = () => { bracket.hidden = kind.firstElementChild.value !== "open"; };
  kind.addEventListener("change", updateVariant);
  updateVariant();
  const submit = document.createElement("button");
  submit.type = "submit";
  submit.textContent = product ? "Зберегти настінну полицю" : "Додати настінну полицю";
  const message = document.createElement("p");
  message.className = "error";
  message.setAttribute("role", "alert");
  form.noValidate = true;
  form.append(fields, bracket, submit, message);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const data = new FormData(form);
    const number = key => data.get(key)?.trim() ? Number(data.get(key)) : null;
    const inputs = Object.fromEntries([...settings, ...openFields].map(([key]) => [key, number(key)]));
    try {
      panel.dataset.newWallShelf = "";
      saveWallShelf(product, { width: number("width"), depth: number("depth"), thickness: number("thickness"), color: data.get("color") },
        { ...inputs, kind: data.get("kind"), base: data.get("base") });
    } catch (error) {
      message.textContent = error.message;
    }
  });
  panel.append(form);
  if (!product) return;
  panel.append(
    shelfButton("Нова настінна полиця", () => { panel.dataset.newWallShelf = "yes"; renderShelfPanel(); }),
    shelfButton("Видалити настінну полицю", () => {
      if (!commitEdit(draft => { draft.products = draft.products.filter(item => item.id !== product.id); })) return;
      panel.dataset.newWallShelf = "yes";
      selectItem(null);
    }),
  );
  const result = getWallShelfInstallation(product);
  if (!result) return;
  const intro = document.createElement("p");
  const source = document.createElement("a");
  source.href = result.rule.source.url;
  source.target = "_blank";
  source.rel = "noopener";
  source.textContent = `${result.rule.name} ${result.rule.article} · ${result.holders.length} шт.`;
  intro.append(source, ` · Маса полиці: ${result.mass == null ? "не визначена" : `${+result.mass.toFixed(2)} кг`}`);
  if (result.maxTotal != null) intro.append(` · Межа повної маси за схемою Hettich: ${result.maxTotal} кг`);
  panel.append(intro);

  const machining = document.createElement("details");
  machining.open = true;
  const machiningTitle = document.createElement("summary");
  machiningTitle.textContent = "Обробка полиці";
  const machiningStatus = document.createElement("p");
  machiningStatus.textContent = result.errors.length ? result.errors.join(" ") : "Обробку полиці розраховано.";
  machining.append(machiningTitle, machiningStatus);
  if (result.operations.some(op => op.side === "v-max")) {
    const warning = document.createElement("p");
    warning.textContent = "Доступні профілі не підтверджують поздовжнє свердління та вибірку із задньої крайки. Доступна діагностика.";
    machining.append(warning);
  }
  for (const op of result.operations) {
    const description = op.type === "routing"
      ? `${op.length} × ${op.height} мм, R${op.radius}, глибина ${op.depth} мм` : `Ø${op.diameter} × ${op.depth} мм`;
    const button = shelfButton(`${op.face} · X ${op.x}, Y ${op.y} · ${description} · ${op.anchor}`, () => {
      enableXray?.();
      focusedDrilling = { productId: product.id, partId: op.partId, id: op.id };
      selectItem(product.id, op.partId);
    });
    machining.append(button);
  }
  const wall = document.createElement("details");
  const wallTitle = document.createElement("summary");
  wallTitle.textContent = "Розмітка стіни";
  const wallStatus = document.createElement("p");
  wallStatus.textContent = `Кріплення до стіни потребує перевірки. ${result.wallIssues.join(" ")}`;
  const points = document.createElement("ul");
  const mark = text => {
    const item = document.createElement("li");
    item.textContent = text;
    points.append(item);
  };
  for (const [index, u] of result.holders.entries()) mark(`Опора ${index + 1}: X ${setup.left + u} мм від точки відліку.`);
  for (const point of result.wallMarks) mark(`Опора ${point.holder}: точка кріплення X ${point.x}, Y ${point.y} мм від точки відліку.`);
  wall.append(wallTitle, wallStatus, points);
  panel.append(machining, wall);
}

function renderShelfPanel() {
  const panel = byId("shelf-page");
  if (!panel?.parentElement?.open) return;
  const expanded = new Set([...panel.querySelectorAll("details[data-shelf-supports][open]")].map(node => node.dataset.shelfSupports));
  panel.replaceChildren();
  const product = selectedProduct();
  const onWall = !!product?.parameters?.constructionOptions?.wallShelf;
  const mode = panel.dataset.installation || (onWall ? "wall" : "cabinet");
  const choice = createSelect("Місце встановлення", "installation", mode, [["cabinet", "У корпусі"], ["wall", "На стіні"]]);
  choice.addEventListener("change", () => {
    panel.dataset.installation = choice.firstElementChild.value;
    panel.dataset.newWallShelf = "";
    renderShelfPanel();
  });
  panel.append(choice);
  if (mode === "wall") {
    renderWallShelfEditor(panel, onWall && !panel.dataset.newWallShelf ? product : null);
    return;
  }
  const context = document.createElement("p");
  panel.append(context);
  if (product?.type !== "cabinet" || onWall) {
    context.textContent = "Оберіть корпус";
    return;
  }
  context.textContent = `Корпус: ${product.name}`;
  if (!panelIdentityEligible(product)) {
    const note = document.createElement("p");
    note.textContent = "Полиці цього корпусу задає контрольний профіль.";
    panel.append(note);
    return;
  }
  const p = product.parameters;
  const parts = generatedParts(product);
  const partsById = new Map(parts.map(part => [part.id, part]));
  const installations = new Map(getShelfInstallation(product, parts).entries.map(entry => [entry.shelf.id, entry]));
  const status = document.createElement("p");
  status.className = "error";
  status.setAttribute("role", "alert");
  const attempt = action => () => {
    status.textContent = "";
    try { action(); } catch (error) { status.textContent = error.message; }
  };
  const sketch = p.layout && resolveLayout(p.layout, cabinetInterior(p), p.thickness);
  const shelfEntries = [];
  let openingSelect;
  if (sketch) {
    const openingField = createSelect("Проріз для нової полиці", "opening", sketch.openings.length === 1 ? sketch.openings[0].id : "", [
      ["", "Оберіть проріз"],
      ...sketch.openings.map(({ id, box }) => [id, `${id} · X ${Math.round(box.x0)}–${Math.round(box.x1)} · Y ${Math.round(box.y0)}–${Math.round(box.y1)} мм`]),
    ]);
    openingSelect = openingField.firstElementChild;
    panel.append(openingField);
    for (const { name, axis } of sketch.panels) {
      if (axis !== "y") continue;
      const id = (p.panelIdentity && panelIdForName(p.panelIdentity, name, p.layout)) || `part-${encodeURIComponent(name)}`;
      const part = partsById.get(id);
      if (part) shelfEntries.push({ part: { ...part, sketchName: name } });
    }
  } else {
    const sections = cabinetSections(p);
    shelfLevels(p).forEach(({ sectionIndex }, index) => {
      const id = p.panelIdentity ? shelfKey(p.panelIdentity, index) : legacyShelfId(index);
      const part = partsById.get(id);
      if (!part) return;
      const actualSection = sections.findIndex(({ left, right }) => part.x >= left && part.x <= right);
      shelfEntries.push({ part, index, sectionIndex: actualSection < 0 ? sectionIndex : actualSection });
    });
  }
  const type = createSelect("Тип нової полиці", "shelf-kind", "removable", [["removable", "Знімна"], ["fixed", "Нерухома"]]);
  panel.append(type);
  const add = shelfButton("Додати полицю", attempt(() => {
    const setup = { kind: type.firstElementChild.value };
    if (!sketch) {
      changeShelf(product, p.shelves, "insert", refuseByThrowing, setup);
      return;
    }
    const opening = sketch.openings.find(item => item.id === openingSelect.value);
    if (!opening) throw new Error("Оберіть проріз для нової полиці.");
    const { layout, name } = insertPanel(p, opening.id, "y", (opening.box.y0 + opening.box.y1) / 2);
    applySketchLayout(product, layout, { name, setup });
  }));
  add.disabled = !sketch && p.shelves >= MAX_SHELVES;
  panel.append(add, status);
  const form = document.createElement("form");
  form.hidden = true;
  form.noValidate = true;
  const fields = document.createElement("div");
  fields.className = "shelf-fields";
  const save = document.createElement("button");
  save.type = "submit";
  save.textContent = "Зберегти зміни";
  form.append(fields, save);
  for (const { part, index, sectionIndex } of shelfEntries) {
    const row = document.createElement("div");
    row.className = "shelf-row";
    const description = document.createElement("span");
    const section = !sketch && cabinetDividerCount(p) ? ` · секція ${sectionIndex + 1}` : "";
    description.textContent = `${partLabel(part.name)}${section} · Y ${Number(part.y.toFixed(3))} мм`;
    const edit = shelfButton("Редагувати", () => {
      status.textContent = "";
      fields.replaceChildren(createField("Висота центра від низу корпусу, мм", "y", part.y));
      if (!sketch) fields.append(
        createField("Назва", "name", partLabel(part.name), { type: "text" }),
        createField("Довжина X, мм", "length", part.length),
        createField("Глибина Z, мм", "width", part.width),
        createField("Товщина, мм", "thickness", part.thickness),
        createField("Координата центра X, мм", "x", part.x),
        createField("Координата центра Z, мм", "z", part.z),
      );
      form.onsubmit = event => {
        event.preventDefault();
        attempt(() => updateShelf(product, part, sectionIndex, form))();
      };
      row.after(form);
      form.hidden = false;
      form.elements.namedItem("y").focus();
    });
    const remove = shelfButton("Видалити", attempt(() => {
      if (sketch) applySketchLayout(product, removePanel(p, part.sketchName));
      else changeShelf(product, index, "remove", refuseByThrowing);
    }));
    row.append(description, edit, remove);
    panel.append(row, shelfSupportDetails(product, part, installations.get(part.id), expanded.has(part.id) ||
      selected.partId === part.id && installations.has(part.id), attempt));
  }
}

function renderTree() {
  if (typeof syncPanelIdentities === "function") syncPanelIdentities();
  if (typeof renderShelfPanel === "function") renderShelfPanel();
  renderViyarExportGroups();
  const tree = byId("assembly-tree");
  tree.replaceChildren();
  const sheetFitMessages = projectSheetFitIssues().partMessages;
  const markSheetFit = (button, product, part) => {
    const message = sheetFitMessages.get(`${product.id}:${part.id}`);
    if (!message) return;
    button.textContent = `⚠ ${button.textContent}`;
    button.title = message;
    button.classList.add("assembly-node-warning");
  };
  for (const product of products) {
    const productButton = document.createElement("button");
    productButton.type = "button";
    productButton.className = `assembly-node${selected.productId === product.id && !selected.partId && !selected.connectionId && !selected.hardwareComponentId ? " selected" : ""}`;
    productButton.setAttribute("role", "treeitem");
    const sourceMark = product.sourceInfo?.kind === "external-csv"
      ? " · зовнішній CSV"
      : product.sourceInfo?.kind === "personal-library"
        ? " · моя бібліотека"
        : "";
    productButton.textContent = `${product.type === "cabinet" ? "▣ " : "▱ "}${product.name}${sourceMark}`;
    if (product.sourceInfo) {
      productButton.title = `Джерело: ${product.sourceInfo.reference || product.sourceInfo.name}`;
    }
    productButton.addEventListener("click", () => selectItem(product.id));
    tree.append(productButton);
    if (product.type === "cabinet") {
      for (const part of generatedParts(product)) {
        const detailButton = document.createElement("button");
        detailButton.type = "button";
        detailButton.className = `assembly-node assembly-child${selected.productId === product.id && selected.partId === part.id ? " selected" : ""}`;
        detailButton.setAttribute("role", "treeitem");
        detailButton.textContent = `${partLabel(part.name)} · ${part.length}×${part.width}×${part.thickness}`;
        markSheetFit(detailButton, product, part);
        detailButton.addEventListener("click", () => selectItem(product.id, part.id));
        tree.append(detailButton);
      }
      for (const part of product.customParts) {
        const detailButton = document.createElement("button");
        detailButton.type = "button";
        detailButton.className = `assembly-node assembly-child${selected.productId === product.id && selected.partId === part.id ? " selected" : ""}`;
        detailButton.setAttribute("role", "treeitem");
        detailButton.textContent = `${partLabel(part.name)} · ${part.length}×${part.width}×${part.thickness}`;
        markSheetFit(detailButton, product, part);
        detailButton.addEventListener("click", () => selectItem(product.id, part.id));
        tree.append(detailButton);
      }
      for (const connection of product.connections || []) {
        const jointButton = document.createElement("button");
        jointButton.type = "button";
        jointButton.className = `assembly-node assembly-child${selected.productId === product.id && selected.connectionId === connection.id ? " selected" : ""}`;
        jointButton.setAttribute("role", "treeitem");
        jointButton.textContent = `${connection.name} · ${(connection.componentIds || []).length || connection.count || 0} шт.`;
        jointButton.addEventListener("click", () => selectItem(product.id, null, connection.id));
        tree.append(jointButton);
      }
      for (const component of product.hardwareComponents || []) {
        if (product.connections?.some((connection) => connection.componentIds?.includes(component.id))) continue;
        const componentButton = document.createElement("button");
        componentButton.type = "button";
        componentButton.className = `assembly-node assembly-child${selected.productId === product.id && selected.hardwareComponentId === component.id ? " selected" : ""}`;
        componentButton.setAttribute("role", "treeitem");
        componentButton.textContent = `${hardwareTypeLabels[component.type] || component.type} · ${component.model}`;
        componentButton.addEventListener("click", () => selectItem(product.id, null, null, component.id));
        tree.append(componentButton);
      }
    }
  }
  renderFurnitureSetPanel();
}

function renderFurnitureSetPanel(issues = null) {
  const list = byId("furniture-set-list");
  if (!list) return;
  list.replaceChildren();
  for (const product of products) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `furniture-set-module${selected.productId === product.id ? " selected" : ""}`;
    button.textContent = `${product.name} · ${product.parameters.width}×${product.parameters.height}×${product.parameters.depth} мм · X${product.x}, Y${product.y || 0}, Z${product.z} · ${product.rotationY || 0}°`;
    button.setAttribute("aria-pressed", String(selected.productId === product.id));
    button.addEventListener("click", () => selectItem(product.id));
    list.append(button);
  }

  const product = selectedProduct();
  byId("furniture-set-selected").textContent = product
    ? `Вибрано: ${product.name} · ${product.parameters.width} × ${product.parameters.height} × ${product.parameters.depth} мм · положення X ${product.x}, Y ${product.y || 0}, Z ${product.z} мм · поворот ${product.rotationY || 0}°`
    : "Виберіть корпус комплекту.";

  const warnings = issues || latestProjectIssues;
  const warningBox = byId("furniture-set-warnings");
  warningBox.className = warnings.length ? "error" : "note";
  warningBox.textContent = warnings.length
    ? `Зауваження комплекту:\n${warnings.slice(0, 8).map((issue) => `• ${issue}`).join("\n")}${warnings.length > 8 ? "\n• …" : ""}\nПеревірки попередні й не підтверджують виробничу готовність.`
    : "Перетини та вихід нижче підлоги не виявлені. Перевірка попередня.";

  const detailGroups = new Map();
  const materialTotals = new Map();
  for (const cabinet of products) {
    if (cabinet.type !== "cabinet") continue;
    for (const part of getProductParts(cabinet)) {
      const material = part.material || cabinet.parameters.color;
      const thickness = part.thickness;
      const size = `${part.length}×${part.width} мм`;
      const name = part.name.replace(/ \d+$/, "");
      const key = [cabinet.id, name, material, thickness, size].join("|");
      const row = detailGroups.get(key) || {
        product: cabinet.name, name, material: materialLabel(material), thickness, size, quantity: 0,
      };
      row.quantity++;
      detailGroups.set(key, row);
      const totalKey = `${material}|${thickness}`;
      const total = materialTotals.get(totalKey) || { material: materialLabel(material), thickness, quantity: 0 };
      total.quantity++;
      materialTotals.set(totalKey, total);
    }
  }
  const detailRows = [...detailGroups.values()].map((row) =>
    `<tr><td>${escapeHtmlText(row.product)}</td><td>${escapeHtmlText(partLabel(row.name))}</td><td>${escapeHtmlText(row.material)}</td><td>${row.thickness}</td><td>${row.size}</td><td>${row.quantity}</td></tr>`);
  const totalRows = [...materialTotals.values()].map((row) =>
    `<tr><td>${escapeHtmlText(row.material)} · ${row.thickness} мм</td><td>${row.quantity} деталей</td></tr>`);
  byId("furniture-set-spec").innerHTML =
    `<strong>Загальна специфікація · ${detailGroups.size} груп деталей</strong>` +
    `<table><thead><tr><th>Корпус</th><th>Деталь</th><th>Матеріал</th><th>Товщина</th><th>Розмір</th><th>К-сть</th></tr></thead>` +
    `<tbody>${detailRows.join("") || "<tr><td colspan=\"6\">Немає деталей</td></tr>"}</tbody></table>` +
    `<strong>Зведення за матеріалом і товщиною</strong>` +
    `<table><tbody>${totalRows.join("") || "<tr><td colspan=\"2\">Немає деталей</td></tr>"}</tbody></table>`;
}

function updateSelectedCabinet(mutator) {
  const product = selectedProduct();
  if (!product || product.type !== "cabinet") {
    byId("furniture-set-warnings").className = "error";
    byId("furniture-set-warnings").textContent = "Виберіть корпус, щоб змінити положення комплекту.";
    return;
  }
  if (!editProduct(product.id, (target) => {
    mutator(target);
    target.parameters.x = target.x;
    target.parameters.z = target.z;
  })) return;
  renderTree();
  buildEditor();
  renderModel();
}

function selectItem(productId, partId = null, connectionId = null, hardwareComponentId = null) {
  selected = { productId, partId, connectionId, hardwareComponentId };
  hardwareDraft = false;
  jointDraft = false;
  if (typeof reconcileSelection === "function" && products.length) reconcileSelection();
  const product = selectedProduct();
  if (product?.type === "cabinet") syncInputs(product);
  renderModel();
  renderTree();
  buildEditor();
}

function nextPlacement(width, depth, planned = []) {
  const cabinets = [...products, ...planned].filter((item) => item.type === "cabinet");
  if (!cabinets.length) return { x: 0, z: 0 };
  const maxX = Math.max(...cabinets.map((item) => item.x + cabinetFootprint(item).width / 2));
  return { x: maxX + width / 2 + 100, z: 0 };
}

// Adds one or several cabinets in a single transaction; `extend` may add their catalogue records.
function addCabinets(list, sourceInfo = undefined, extend = undefined) {
  if (!list.length || !list.every((parameters) => validCabinet(parameters))) {
    displayGeometryIssues(["Неможливо створити виріб: перевірте габарити та параметри."]);
    return null;
  }
  const planned = [];
  for (const parameters of list) {
    const position = nextPlacement(parameters.width, parameters.depth, planned);
    const product = newCabinet(parameters, position.x, position.z);
    if (sourceInfo) product.sourceInfo = structuredClone(sourceInfo);
    planned.push(product);
  }
  const applied = commitEdit((draft) => {
    if (!draft.products.length) draft.settings = readSheetSettings() ?? draft.settings;
    extend?.(draft);
    draft.products.push(...planned);
  });
  if (!applied) return null;
  const added = planned.map((product) => products.find((item) => item.id === product.id));
  selectItem(added.at(-1).id);
  frameAssembly();
  return added;
}

function addCabinet(parameters = readForm(), sourceInfo = undefined) {
  return addCabinets([parameters], sourceInfo)?.[0] ?? null;
}

function setInputSourceTab(tabName) {
  workspaceNavigation.select(tabName === "library" ? "library" : "external");
}

function modulePreset(kind) {
  const presets = {
    base: {
      name: "Нижній кухонний корпус",
      width: 600, height: 720, depth: 560, thickness: 18, shelves: 1,
      divider: false, back: true, color: "white", doors: 0, drawers: 2, x: 0, z: 0,
    },
    wall: {
      name: "Верхній кухонний корпус",
      width: 600, height: 720, depth: 320, thickness: 18, shelves: 2,
      divider: false, back: true, color: "white", doors: 2, drawers: 0, x: 0, z: 0,
    },
    tall: {
      name: "Кухонний пенал",
      width: 600, height: 2200, depth: 560, thickness: 18, shelves: 4,
      divider: true, back: true, color: "oak", doors: 2, drawers: 0, x: 0, z: 0,
    },
  };
  return presets[kind] ? structuredClone(presets[kind]) : null;
}

function renderPersonalLibrary() {
  const container = byId("library-template-list");
  container.replaceChildren();
  let templates;
  try {
    const stored = localStorage.getItem(libraryStorageKey);
    templates = stored === null ? [] : JSON.parse(stored);
    if (!Array.isArray(templates) || templates.length > 50 ||
        !templates.every((item) => item && typeof item.id === "string" &&
          typeof item.name === "string" && item.name.trim() &&
          item.name.length <= 80 && validCabinet(item.parameters))) {
      throw new Error("Збережена особиста бібліотека пошкоджена. Перевірте або видаліть її дані у сховищі браузера.");
    }
  } catch (error) {
    byId("library-status").textContent = error.message || "Не вдалося прочитати особисту бібліотеку браузера.";
    byId("library-status").className = "error";
    return;
  }
  if (!templates.length) {
    const empty = document.createElement("p");
    empty.className = "note";
    empty.textContent = "Поки немає особистих шаблонів. Виберіть корпус у проєкті та збережіть його тут.";
    container.append(empty);
  }
  for (const template of templates) {
    const row = document.createElement("div");
    row.className = "library-template-row";
    const use = document.createElement("button");
    use.type = "button";
    use.dataset.useTemplate = template.id;
    use.textContent = `${template.name} · ${template.parameters.width}×${template.parameters.height}×${template.parameters.depth}`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "library-template-delete";
    remove.dataset.deleteTemplate = template.id;
    remove.setAttribute("aria-label", `Видалити шаблон ${template.name}`);
    remove.textContent = "×";
    row.append(use, remove);
    container.append(row);
  }
  byId("library-status").textContent = "Особисті шаблони зберігаються локально в цьому браузері.";
  byId("library-status").className = "note";
}

const csvHeaderAliases = {
  name: ["name", "название", "названиеизделия", "наименование", "наименованиеизделия", "имя", "модуль"],
  width: ["width", "widthmm", "ширина", "ширинамм"],
  height: ["height", "heightmm", "высота", "высотамм"],
  depth: ["depth", "depthmm", "глубина", "глубинамм"],
  thickness: ["thickness", "thicknessmm", "толщина", "толщинаплиты", "толщинамм"],
  shelves: ["shelves", "shelfcount", "полки", "полок", "количествополок"],
  divider: ["divider", "перегородка", "вертикальнаяперегородка"],
  back: ["back", "backpanel", "задняястенка", "задник"],
  color: ["color", "material", "материал", "цвет"],
  doors: ["doors", "фасады", "двери", "количестводверей"],
  drawers: ["drawers", "ящики", "шухляды", "количествоящиков"],
};

function parseCsvRows(text) {
  const firstLine = text.split(/\r?\n/, 1)[0] || "";
  const counts = { ",": 0, ";": 0, "\t": 0 };
  let quoted = false;
  for (let index = 0; index < firstLine.length; index++) {
    const character = firstLine[index];
    if (character === '"' && firstLine[index + 1] === '"' && quoted) index++;
    else if (character === '"') quoted = !quoted;
    else if (!quoted && Object.hasOwn(counts, character)) counts[character]++;
  }
  const delimiter = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [];
  let cell = "";
  quoted = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === '"' && quoted && text[index + 1] === '"') {
      cell += '"';
      index++;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (!quoted && character === delimiter) {
      row.push(cell);
      cell = "";
    } else if (!quoted && (character === "\n" || character === "\r")) {
      if (character === "\r" && text[index + 1] === "\n") index++;
      row.push(cell);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }
  if (quoted) throw new Error("У CSV не закрита лапка.");
  row.push(cell);
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  if (rows.length < 2) throw new Error("CSV має містити заголовки та хоча б один рядок даних.");
  return rows;
}

function normalizeCsvHeader(value) {
  return String(value).replace(/^\uFEFF/, "").toLowerCase().replace(/[^a-zа-яё0-9]/gi, "");
}

function parseExternalCabinetCsv(text, unit) {
  const rows = parseCsvRows(text);
  const headers = rows[0].map(normalizeCsvHeader);
  const columns = {};
  for (const [field, aliases] of Object.entries(csvHeaderAliases)) {
    const matches = headers.map((header, index) => aliases.includes(header) ? index : -1)
      .filter((index) => index >= 0);
    if (matches.length > 1) throw new Error(`Для поля «${field}» знайдено кілька стовпців.`);
    if (matches.length) columns[field] = matches[0];
  }
  for (const field of ["width", "height", "depth"]) {
    if (columns[field] === undefined) {
      throw new Error("Не знайдені обов’язкові стовпці width, height, depth (або російські назви).");
    }
  }
  const scale = { mm: 1, cm: 10, m: 1000, in: 25.4 }[unit];
  if (!scale) throw new Error("Невідома одиниця виміру.");
  const parsed = [];
  const errors = [];
  const readCell = (row, field) => columns[field] === undefined ? "" : (row[columns[field]] ?? "").trim();
  const parseNumber = (value, label, defaultValue) => {
    if (value === "" && defaultValue !== undefined) return defaultValue;
    const number = Number(value.replace(",", "."));
    if (!Number.isFinite(number)) throw new Error(`${label}: очікувалося число.`);
    return number;
  };
  const parseBoolean = (value, label, fallback) => {
    if (value === "") return fallback;
    const normalized = value.toLowerCase();
    if (["1", "true", "yes", "да", "так", "есть"].includes(normalized)) return true;
    if (["0", "false", "no", "нет", "ні", "немає"].includes(normalized)) return false;
    throw new Error(`${label}: використовуйте да/нет або true/false.`);
  };
  if (rows.length - 1 > 50) throw new Error("За один раз можна імпортувати не більше 50 корпусів.");
  for (let index = 1; index < rows.length; index++) {
    try {
      if (rows[index].length !== headers.length) {
        throw new Error(`очікувалося стовпців: ${headers.length}, отримано: ${rows[index].length}.`);
      }
      const readDimension = (field, defaultValue) =>
        parseNumber(readCell(rows[index], field), field, defaultValue) * scale;
      const rawColor = readCell(rows[index], "color").toLowerCase();
      const colorAliases = {
        oak: "oak", дуб: "oak", white: "white", белый: "white",
        graphite: "graphite", графит: "graphite",
      };
      const catalogCode = projectResources.materials.some((item) => item.code === rawColor && item.code !== "hdf");
      if (rawColor && !colorAliases[rawColor] && !catalogCode) {
        throw new Error("Матеріал має бути oak, white, graphite, відповідною російською назвою або кодом із каталогу матеріалів.");
      }
      const parameters = {
        name: (readCell(rows[index], "name") || `Імпортований корпус ${index}`).slice(0, 80),
        width: readDimension("width"),
        height: readDimension("height"),
        depth: readDimension("depth"),
        thickness: readDimension("thickness", 18),
        shelves: parseNumber(readCell(rows[index], "shelves"), "shelves", 0),
        divider: parseBoolean(readCell(rows[index], "divider"), "divider", false),
        back: parseBoolean(readCell(rows[index], "back"), "back", true),
        color: colorAliases[rawColor] || (catalogCode ? rawColor : "oak"),
        doors: parseNumber(readCell(rows[index], "doors"), "doors", 0),
        drawers: parseNumber(readCell(rows[index], "drawers"), "drawers", 0),
        x: 0,
        z: 0,
      };
      if (!validCabinet(parameters)) {
        throw new Error("габарити або кількість елементів поза допустимими діапазонами FURNIX.");
      }
      parsed.push(parameters);
    } catch (error) {
      errors.push(`Рядок ${index + 1}: ${error.message}`);
    }
  }
  return { products: parsed, errors };
}

function renderExternalCsvPreview(products) {
  const preview = byId("external-csv-preview");
  preview.replaceChildren();
  if (!products.length) return;
  const table = document.createElement("table");
  const head = document.createElement("thead");
  const heading = document.createElement("tr");
  for (const label of ["Корпус", "Ширина × висота × глибина, мм"]) {
    const cell = document.createElement("th");
    cell.textContent = label;
    heading.append(cell);
  }
  head.append(heading);
  const body = document.createElement("tbody");
  for (const product of products.slice(0, 5)) {
    const row = document.createElement("tr");
    const name = document.createElement("td");
    name.textContent = product.name;
    const dimensions = document.createElement("td");
    dimensions.textContent = `${product.width} × ${product.height} × ${product.depth}`;
    row.append(name, dimensions);
    body.append(row);
  }
  table.append(head, body);
  preview.append(table);
  if (products.length > 5) {
    const more = document.createElement("p");
    more.className = "note";
    more.textContent = `І ще рядків: ${products.length - 5}.`;
    preview.append(more);
  }
}

function prepareExternalCsv() {
  pendingExternalCsv = null;
  byId("external-csv-import").disabled = true;
  byId("external-csv-preview").replaceChildren();
  if (!externalCsvFile) return;
  try {
    const result = parseExternalCabinetCsv(externalCsvFile.text, byId("external-csv-unit").value);
    renderExternalCsvPreview(result.products);
    if (result.errors.length) {
      const visibleErrors = result.errors.slice(0, 8).join("\n");
      const extra = result.errors.length > 8 ? `\nІ ще помилок: ${result.errors.length - 8}.` : "";
      byId("external-csv-status").textContent =
        `Знайдено коректних рядків: ${result.products.length}; з помилками: ${result.errors.length}. Виправте файл — частковий імпорт не виконується.\n${visibleErrors}${extra}`;
      byId("external-csv-status").className = "error";
      return;
    }
    pendingExternalCsv = result.products;
    const sourceReference = byId("external-source-reference").value.trim();
    const canImport = result.products.length > 0 &&
      byId("external-source-rights").checked && sourceReference.length > 0;
    byId("external-csv-import").disabled = !canImport;
    byId("external-csv-status").textContent = result.products.length
      ? `Перевірку пройдено: ${result.products.length} корпус(и). Одиниці ${byId("external-csv-unit").value} будуть перераховані в мм. Імпорт додасть нові вироби, не змінюючи поточні.${canImport ? "" : " Укажіть джерело та підтвердьте право використання даних."}`
      : "У CSV немає корпусів для імпорту.";
    byId("external-csv-status").className = "note";
  } catch (error) {
    byId("external-csv-status").textContent = error.message;
    byId("external-csv-status").className = "error";
  }
}

function setPersonalLibraryStatus(message, isError = false) {
  byId("library-status").textContent = message;
  byId("library-status").className = isError ? "error" : "note";
}

function selectedGeneratedOrCustom() {
  const product = selectedProduct();
  return product ? selectedPart(product) : null;
}

const voiceTypeNames = {
  "lower-cabinet": "Нижній кухонний корпус",
  "upper-cabinet": "Верхній кухонний корпус",
  "tall-cabinet": "Кухонний пенал",
  cabinet: "Корпусний виріб",
};
const voiceFieldLabels = {
  type: "тип виробу",
  name: "название",
  width: "ширина",
  height: "высота",
  depth: "глубина",
  thickness: "толщина",
  material: "материал",
  color: "декор/колір",
  shelves: "полки",
  doors: "двери",
  drawers: "ящики",
  divider: "перегородка",
  back: "задня стінка",
  hardware: "фурнітура",
};

function voiceNumber(token) {
  const words = {
    ноль: 0,
    один: 1, одна: 1, одно: 1, одну: 1, одни: 1,
    два: 2, две: 2, двух: 2,
    три: 3, трех: 3, трёх: 3,
    четыре: 4, четырех: 4, четырёх: 4,
    пять: 5, пяти: 5,
    шесть: 6, шести: 6,
    семь: 7, семи: 7,
    восемь: 8, восьми: 8,
    девять: 9, девяти: 9,
    десять: 10,
  };
  const normalized = String(token).toLocaleLowerCase().replace(",", ".");
  return Object.prototype.hasOwnProperty.call(words, normalized) ? words[normalized] : Number(normalized);
}

function voiceUnitToMillimeters(value, unit) {
  const multipliers = {
    mm: 1, мм: 1, миллиметр: 1, миллиметра: 1, миллиметров: 1, миллиметры: 1,
    cm: 10, см: 10, сантиметр: 10, сантиметра: 10, сантиметров: 10, сантиметры: 10,
    m: 1000, м: 1000, метр: 1000, метра: 1000, метров: 1000,
    millimeter: 1, millimeters: 1, centimeter: 10, centimeters: 10,
    in: 25.4, inch: 25.4, inches: 25.4, дюйм: 25.4, дюйма: 25.4, дюймов: 25.4, дюймы: 25.4,
  };
  const multiplier = multipliers[String(unit || "").toLocaleLowerCase()];
  return multiplier ? value * multiplier : value;
}

function voiceDimension(text, field, wordPattern) {
  const numberPattern = "(-?\\d+(?:[.,]\\d+)?)";
  const unitPattern = "(миллиметр(?:а|ов)?|сантиметр(?:а|ов)?|миллиметры|сантиметры|метр(?:а|ов)?|дюйм(?:а|ов)?|дюймы|millimeters?|centimeters?|inches?|мм|см|mm|cm|м|m|in)";
  const patterns = [
    new RegExp(`(?:${wordPattern})\\s*(?:[:=]\\s*)?${numberPattern}\\s*${unitPattern}?`, "gi"),
    new RegExp(`${numberPattern}\\s*${unitPattern}?\\s*(?:в\\s+)?(?:${wordPattern})`, "gi"),
  ];
  // Speech comes without commas («шириной 800 высотой 720»): a number right after another size word
  // belongs to that word, so the «number before word» form must not take it for this field.
  const ownedByPreviousWord = /(?:ширин|высот|глубин|толщин|длин)[а-яё]*\s*(?:[:=]\s*)?$/i;
  const matches = patterns.flatMap((pattern, patternIndex) => [...text.matchAll(pattern)]
    .filter((match) => patternIndex === 0 || !ownedByPreviousWord.test(text.slice(0, match.index)))
    .map((match) => ({
      raw: Number(match[1].replace(",", ".")),
      rawText: match[0],
      unit: match[2] || "",
      index: match.index,
    }))).filter((match, index, all) =>
    Number.isFinite(match.raw) &&
    all.findIndex((other) => other.index === match.index && other.raw === match.raw) === index)
    .sort((left, right) => left.index - right.index);
  if (!matches.length) {
    return { value: null, conflict: false, unitsMissing: false, negative: false, sourceValue: null, sourceUnit: null };
  }
  const unitsMissing = matches.some((match) => !match.unit);
  const negative = matches.some((match) => match.raw < 0);
  const values = matches.map((match) => voiceUnitToMillimeters(match.raw, match.unit));
  const unique = [...new Set(values.map((value) => Math.round(value * 1000) / 1000))];
  return {
    value: unique.length === 1 && !negative ? unique[0] : null,
    conflict: unique.length > 1,
    unitsMissing,
    negative,
    field,
    sourceValue: matches.map((match) => match.rawText).join(" / "),
    sourceUnit: [...new Set(matches.map((match) => match.unit).filter(Boolean))].join(", ") || null,
  };
}

function voiceNumberPattern() {
  return "-?\\d+|ноль|один|одна|одно|одну|одни|двух|два|две|трех|трёх|три|четырех|четырёх|четыре|пяти|пять|шести|шесть|семи|семь|восьми|восемь|девяти|девять|десяти|десять";
}

function voiceCount(text, nounPattern, negativePattern) {
  const numberPattern = voiceNumberPattern();
  const corrections = [
    ...text.matchAll(new RegExp(`не\\s*(${numberPattern})\\s*(?:${nounPattern})\\s*,?\\s*а\\s*(${numberPattern})\\s*(?:${nounPattern})?`, "gi")),
    ...text.matchAll(new RegExp(`не\\s*(${numberPattern})\\s*,?\\s*а\\s*(${numberPattern})\\s*(?:${nounPattern})`, "gi")),
  ].sort((left, right) => left.index - right.index);
  const corrected = corrections.filter((match) =>
    !corrections.some((other) => other !== match && other.index <= match.index && other.index + other[0].length >= match.index + match[0].length));
  const validCorrections = corrected.map((match) => ({
    value: voiceNumber(match[2]),
    rejectedValue: voiceNumber(match[1]),
    sourceValue: match[0],
    index: match.index,
    end: match.index + match[0].length,
  }));
  const correctionConflict = new Set(validCorrections.map((match) => match.value)).size > 1;
  const matches = [
    ...[...text.matchAll(new RegExp(`(${numberPattern})\\s*(?:${nounPattern})`, "gi"))].map((match) => ({
      value: voiceNumber(match[1]),
      sourceValue: match[0],
      index: match.index,
      end: match.index + match[0].length,
    })),
    // «двери одна полка» (speech has no commas): «одна» counts the shelf that follows, not the doors.
    ...[...text.matchAll(new RegExp(`(?:${nounPattern})\\s*(?:[:=]\\s*|\\s+)(${numberPattern})`, "gi"))]
      .filter((match) => !/^\s*(?:полк|двер|ящик|шухляд|фасад|створ|перегородк|шкаф|корпус|тумб|модул|пенал)/i
        .test(text.slice(match.index + match[0].length)))
      .map((match) => ({
        value: voiceNumber(match[1]),
        sourceValue: match[0],
        index: match.index,
        end: match.index + match[0].length,
      })),
  ].filter((match) => Number.isFinite(match.value) &&
    !validCorrections.some((correction) =>
      match.index < correction.end && match.end > correction.index ||
      match.index < correction.index && match.value === correction.rejectedValue &&
      correction.index - match.end <= 60));
  matches.push(...validCorrections);
  const negativeMention = new RegExp(`не\\s*(${numberPattern})\\s*(?:${nounPattern})`, "i").test(text);
  if (new RegExp(negativePattern, "i").test(text)) {
    matches.push({ value: 0, sourceValue: text.match(new RegExp(negativePattern, "i"))[0], index: text.length, end: text.length });
  }
  const values = matches.map((match) => match.value);
  const unique = [...new Set(values)];
  const negative = unique.some((value) => value < 0);
  const conflict = correctionConflict || negativeMention && validCorrections.length === 0 || unique.length > 1;
  return {
    value: unique.length === 1 && !conflict && !negative ? unique[0] : null,
    conflict,
    negative,
    sourceValue: matches.map((match) => match.sourceValue).join(" / ") || null,
    unit: matches.length ? "шт." : null,
  };
}

function parseVoiceDescription(text) {
  const source = text.trim();
  if (!source) throw new Error("Введіть опис вручну або розпізнайте його браузером.");
  const issues = [];
  const addIssue = (message, fields = [], permanent = false, code = null) => issues.push({ message, fields, permanent, code });
  const typePatterns = [
    ["lower-cabinet", /нижн[а-яё]*\s+(?:кухонн[а-яё]*\s+)?(?:шкаф[а-яё]*|корпус[а-яё]*|тумб[а-яё]*|модул[а-яё]*)|(?:шкаф[а-яё]*|корпус[а-яё]*|тумб[а-яё]*|модул[а-яё]*)\s+(?:кухонн[а-яё]*\s+)?(?:нижн[а-яё]*|снизу|внизу)/gi],
    ["upper-cabinet", /верхн[а-яё]*\s+(?:кухонн[а-яё]*\s+)?(?:шкаф[а-яё]*|корпус[а-яё]*|тумб[а-яё]*|модул[а-яё]*)|(?:шкаф[а-яё]*|корпус[а-яё]*|тумб[а-яё]*|модул[а-яё]*)\s+(?:кухонн[а-яё]*\s+)?(?:верхн[а-яё]*|сверху|вверху)/gi],
    ["tall-cabinet", /пенал[а-яё]*|высок[а-яё]*\s+(?:кухонн[а-яё]*\s+)?(?:шкаф|корпус|тумб[а-яё]*)/gi],
  ];
  const typeMatches = typePatterns.flatMap(([value, pattern]) =>
    [...source.matchAll(pattern)].map((match) => ({ value, sourceValue: match[0], index: match.index })));
  if (!typeMatches.length) {
    typeMatches.push(...[...source.matchAll(/шкаф[а-яё]*|корпус[а-яё]*|тумб[а-яё]*|модул[а-яё]*/gi)]
      .map((match) => ({ value: "cabinet", sourceValue: match[0], index: match.index })));
  }
  const uniqueTypes = [...new Set(typeMatches.map((match) => match.value))];
  const pluralProduct = /(?:^|[^а-яё])(?:две|два|три|четыре|пять|[2-9]\d*)\s+(?:(?:нижн|верхн|высок)[а-яё]*\s+)?(?:кухонн[а-яё]*\s+)?(?:шкаф|корпус|тумб[а-яё]*|пенал[а-яё]*)/i.test(source);
  const typeConflict = uniqueTypes.length > 1 || typeMatches.length > 1;
  const type = typeConflict || pluralProduct ? "" : (uniqueTypes[0] || "");
  const typeSource = typeMatches.map((match) => match.sourceValue).join(" / ") || null;
  if (typeConflict) addIssue("В описі кілька типів або корпусів. Залиште опис одного виробу або виберіть тип вручну.", ["type"], false, "type-conflict");
  if (pluralProduct) addIssue("Опис стосується кількох виробів, а форма створює лише один корпус. Опишіть один виріб окремо або натисніть «Розібрати як комплект».", [], true, "plural");
  if (!uniqueTypes.length && /(стол(?!ешниц)|стул|кроват|диван)/i.test(source)) {
    addIssue("Названо тип меблів, для якого в цій версії немає моделі. Виправте опис на один підтримуваний корпус.", [], true);
  }

  const dimensions = {
    width: voiceDimension(source, "width", "ширин(?:а|ы|ой|у|е)"),
    height: voiceDimension(source, "height", "высот(?:а|ы|ой|у|е)"),
    depth: voiceDimension(source, "depth", "глубин(?:а|ы|ой|у|е)"),
  };
  for (const [field, dimension] of Object.entries(dimensions)) {
    if (dimension.conflict) addIssue(`В описі кілька значень ${voiceFieldLabels[field]}. Укажіть одне значення в полі.`, [field]);
    if (dimension.negative) addIssue(`Значення поля «${voiceFieldLabels[field]}» від’ємне. Введіть додатне число вручну.`, [field]);
  }
  const thicknessData = voiceDimension(source, "thickness",
    "толщин[а-яё]*|плит[а-яё]*|лдсп|дсп|мдф|хдф|фанер[а-яё]*");
  if (thicknessData.conflict) addIssue("В описі кілька значень товщини плити. Укажіть одне значення.", ["thickness"]);
  if (thicknessData.negative) addIssue("Значення товщини плити від’ємне. Введіть додатне число вручну.", ["thickness"]);
  const thickness = thicknessData.value;
  const unitsMissing = [...Object.values(dimensions), thicknessData].some((dimension) =>
    dimension.unitsMissing);

  const materialTerms = [
    ["ldsp", /лдсп|дсп/gi],
    ["unsupported", /мдф|хдф|фанер[а-яё]*|массив[а-яё]*/gi],
  ];
  const hdfBackPanel = /(?:задн[а-яё]*\s+)?стенк[а-яё]*\s+хдф|хдф\s+(?:задн[а-яё]*\s+)?стенк[а-яё]*/i.test(source);
  let materialMentions = materialTerms.flatMap(([value, pattern]) => [...source.matchAll(pattern)]
    .filter((match) => !(value === "unsupported" && match[0].toLocaleLowerCase() === "хдф" && hdfBackPanel))
    .map((match) => ({ value, sourceValue: match[0], index: match.index, end: match.index + match[0].length })));
  const materialCorrection = source.match(/не\s+(лдсп|дсп|мдф|хдф|фанер[а-яё]*|массив[а-яё]*)\s*,?\s*а\s+(лдсп|дсп|мдф|хдф|фанер[а-яё]*|массив[а-яё]*)/i);
  if (materialCorrection) {
    const correctionIndex = materialCorrection.index;
    materialMentions = materialMentions.filter((match) =>
      match.index < correctionIndex || match.index >= correctionIndex + materialCorrection[0].length);
    materialMentions.push({
      value: /лдсп|дсп/i.test(materialCorrection[2]) ? "ldsp" : "unsupported",
      sourceValue: materialCorrection[0],
      index: correctionIndex,
      end: correctionIndex + materialCorrection[0].length,
    });
  }
  const materialValues = [...new Set(materialMentions.map((match) => match.value))];
  const materialConflict = materialValues.length > 1;
  const materialNegated = /не\s+(?:лдсп|дсп|мдф|хдф|фанер[а-яё]*|массив[а-яё]*)(?!\s*,?\s*а\s+(?:лдсп|дсп|мдф|хдф|фанер[а-яё]*|массив[а-яё]*))/i.test(source);
  const material = materialConflict ? "" : materialValues[0] || "";
  if (materialConflict) addIssue("В описі названі різні матеріали корпуса. Виберіть один.", ["material"]);
  if (materialNegated) addIssue("Матеріал указаний із запереченням без однозначного виправлення. Виберіть матеріал вручну.", ["material"]);

  const colorPatterns = [
    ["white", /бел(?:ый|ая|ое|ую|ого|ым|ом)/gi],
    ["oak", /(?:натуральн[а-яё]*\s+дуб[а-яё]*|дуб[а-яё]*\s+натуральн[а-яё]*|дуб[а-яё]*)/gi],
    ["graphite", /графит[а-яё]*/gi],
  ];
  const colorMatches = colorPatterns.flatMap(([value, pattern]) =>
    [...source.matchAll(pattern)].map((match) => ({ value, sourceValue: match[0], index: match.index, end: match.index + match[0].length })));
  const colorCorrection = source.match(/не\s*(бел(?:ый|ая|ое|ую|ого|ым|ом)|дуб[а-яё]*|графит[а-яё]*)\s*,?\s*а\s*(бел(?:ый|ая|ое|ую|ого|ым|ом)|дуб[а-яё]*|графит[а-яё]*)/i);
  if (colorCorrection) {
    const correctionIndex = colorCorrection.index;
    const correctedColor = colorPatterns.find(([, pattern]) =>
      new RegExp(pattern.source, "i").test(colorCorrection[2]))?.[0] || "";
    for (const pattern of colorPatterns) pattern[1].lastIndex = 0;
    for (let index = colorMatches.length - 1; index >= 0; index -= 1) {
      if (colorMatches[index].index >= correctionIndex &&
          colorMatches[index].end <= correctionIndex + colorCorrection[0].length) colorMatches.splice(index, 1);
    }
    if (correctedColor) colorMatches.push({
      value: correctedColor,
      sourceValue: colorCorrection[0],
      index: correctionIndex,
      end: correctionIndex + colorCorrection[0].length,
    });
  }
  const negatedColor = /не\s*(?:бел(?:ый|ая|ое|ую|ого|ым|ом)|дуб[а-яё]*|графит[а-яё]*)(?!\s*,?\s*а\s*(?:бел(?:ый|ая|ое|ую|ого|ым|ом)|дуб|графит))/i.test(source);
  const uniqueColors = [...new Set(colorMatches.map((match) => match.value))];
  const colorConflict = uniqueColors.length > 1;
  const color = colorConflict || negatedColor ? "" : uniqueColors[0] || "";
  if (colorConflict) addIssue("В описі названі різні декори. Виберіть один.", ["color"]);
  if (negatedColor) addIssue("Колір указаний із запереченням без однозначного виправлення. Виберіть декор вручну.", ["color"]);
  const shelves = voiceCount(source, "полк[а-яё]*", "без\\s+полк[а-яё]*");
  const doors = voiceCount(source, "(?:двер[а-яё]*|фасад[а-яё]*)", "без\\s+(?:двер[а-яё]*|фасад[а-яё]*)");
  const drawers = voiceCount(source, "(?:ящик[а-яё]*|шухляд[а-яё]*)", "без\\s+(?:ящик[а-яё]*|шухляд[а-яё]*)");
  for (const [field, count] of Object.entries({ shelves, doors, drawers })) {
    if (count.conflict) addIssue(`В описі кілька або суперечливі значення: ${voiceFieldLabels[field]}. Укажіть одне значення в полі.`, [field]);
    if (count.negative) addIssue(`Кількість для поля «${voiceFieldLabels[field]}» від’ємна. Введіть невід’ємне ціле число вручну.`, [field]);
  }
  const dividerNo = /без\s+(?:вертикальн[а-яё]*\s+)?перегородк[а-яё]*|перегородк[а-яё]*\s*(?:не\s+нужна|нет)|не\s+(?:нужна|нужен)\s+(?:вертикальн[а-яё]*\s+)?перегородк[а-яё]*/i.test(source);
  const backNo = /без\s+(?:задн[а-яё]*\s+)?стенк[а-яё]*|задн[а-яё]*\s+стенк[а-яё]*\s*(?:не\s+нужна|нет)|не\s+(?:нужна|нужен)\s+(?:задн[а-яё]*\s+)?стенк[а-яё]*/i.test(source);
  const dividerMentioned = /перегородк[а-яё]*/i.test(source);
  const dividerPositiveSource = source.replace(/не\s+(?:нужна|нужен)\s+(?:вертикальн[а-яё]*\s+)?перегородк[а-яё]*/gi, "");
  const dividerYes = /(?:с|есть|нужна|нужен)\s+(?:вертикальн[а-яё]*\s+)?перегородк[а-яё]*|перегородк[а-яё]*\s*[:=]\s*да/i.test(dividerPositiveSource) ||
    (dividerMentioned && !dividerNo);
  const backMentioned = /задн[а-яё]*\s+стенк[а-яё]*|хдф\s+(?:задн[а-яё]*\s+)?стенк[а-яё]*/i.test(source);
  const backPositiveSource = source.replace(/не\s+(?:нужна|нужен)\s+(?:задн[а-яё]*\s+)?стенк[а-яё]*/gi, "");
  const backYes = /(?:с|есть|нужна|нужен)\s+(?:задн[а-яё]*\s+)?стенк[а-яё]*|задн[а-яё]*\s+стенк[а-яё]*\s*[:=]\s*да/i.test(backPositiveSource) ||
    (backMentioned && !backNo);
  const hardwareTerms = [
    ["конфирмат", /конфирмат[а-яё]*/i],
    ["шкант", /шкант[а-яё]*/i],
    ["Minifix", /minifix/i],
    ["Rafix", /rafix/i],
    ["саморез", /саморез[а-яё]*/i],
    ["уголок", /уголк[а-яё]*/i],
    ["петли", /петл[а-яё]*/i],
    ["направляющие", /направляющ[а-яё]*/i],
  ].filter(([, pattern]) => pattern.test(source)).map(([label]) => label);
  const parsed = {
    type,
    name: voiceTypeNames[type] || "",
    width: dimensions.width.value,
    height: dimensions.height.value,
    depth: dimensions.depth.value,
    thickness,
    material,
    color,
    shelves: shelves.value,
    doors: doors.value,
    drawers: drawers.value,
    divider: dividerYes === dividerNo ? "" : (dividerYes ? "yes" : "no"),
    back: backYes === backNo ? "" : (backYes ? "yes" : "no"),
    hardware: hardwareTerms.join(", "),
  };
  if (dividerYes && dividerNo) addIssue("Суперечливий опис перегородки. Виберіть так або ні.", ["divider"]);
  if (backYes && backNo) addIssue("Суперечливий опис задньої стінки. Виберіть так або ні.", ["back"]);
  const evidence = {
    type: { sourceValue: typeSource, unit: null },
    name: { sourceValue: typeSource, unit: null },
    width: { sourceValue: dimensions.width.sourceValue, unit: "мм", sourceUnit: dimensions.width.sourceUnit },
    height: { sourceValue: dimensions.height.sourceValue, unit: "мм", sourceUnit: dimensions.height.sourceUnit },
    depth: { sourceValue: dimensions.depth.sourceValue, unit: "мм", sourceUnit: dimensions.depth.sourceUnit },
    thickness: { sourceValue: thicknessData.sourceValue, unit: "мм", sourceUnit: thicknessData.sourceUnit },
    material: { sourceValue: materialMentions.map((match) => match.sourceValue).join(" / ") || null, unit: null },
    color: { sourceValue: colorMatches.map((match) => match.sourceValue).join(" / ") || null, unit: null },
    shelves: { sourceValue: shelves.sourceValue, unit: shelves.unit },
    doors: { sourceValue: doors.sourceValue, unit: doors.unit },
    drawers: { sourceValue: drawers.sourceValue, unit: drawers.unit },
    divider: { sourceValue: dividerMentioned ? (source.match(/.{0,12}перегородк[а-яё]*.{0,12}/i) || ["перегородка"])[0] : null, unit: null },
    back: { sourceValue: backMentioned ? (source.match(/.{0,12}(?:задн[а-яё]*\s+стенк[а-яё]*|хдф).{0,12}/i) || ["задня стінка"])[0] : null, unit: null },
    hardware: { sourceValue: hardwareTerms.join(", ") || null, unit: null },
  };
  return {
    parsed,
    issues,
    evidence,
    unitsMissing,
    materialClass: material === "ldsp" ? "ЛДСП" : material === "unsupported" ? "непідтримуваний" : "",
  };
}

function voiceValuesFromForm() {
  const value = (id) => byId(id).value;
  const number = (id) => value(id) === "" ? null : Number(value(id));
  return {
    type: value("voice-product-type"),
    name: value("voice-name").trim(),
    width: number("voice-width"),
    height: number("voice-height"),
    depth: number("voice-depth"),
    thickness: number("voice-thickness"),
    material: value("voice-material"),
    color: value("voice-color"),
    shelves: number("voice-shelves"),
    doors: number("voice-doors"),
    drawers: number("voice-drawers"),
    divider: value("voice-divider"),
    back: value("voice-back"),
    hardware: value("voice-hardware").trim(),
  };
}

function voiceValueLabel(value) {
  if (value === null || value === undefined || value === "") return "не вказано";
  if (value === "yes") return "так";
  if (value === "no") return "ні";
  if (voiceTypeNames[value]) return voiceTypeNames[value];
  if (value === "ldsp") return "ЛДСП";
  if (value === "unsupported") return "непідтримуваний матеріал";
  if (value === "oak") return "дуб натуральний";
  if (value === "white") return "білий";
  if (value === "graphite") return "графіт";
  return String(value);
}

const voiceInputIds = {
  type: "voice-product-type",
  name: "voice-name",
  width: "voice-width",
  height: "voice-height",
  depth: "voice-depth",
  thickness: "voice-thickness",
  material: "voice-material",
  color: "voice-color",
  shelves: "voice-shelves",
  doors: "voice-doors",
  drawers: "voice-drawers",
  divider: "voice-divider",
  back: "voice-back",
  hardware: "voice-hardware",
};

function normalizedVoiceValue(value) {
  return value === undefined || value === "" ? null : value;
}

function sameVoiceValue(left, right) {
  return JSON.stringify(normalizedVoiceValue(left)) === JSON.stringify(normalizedVoiceValue(right));
}

function formatVoiceParameterProvenance(parameters, labels = voiceFieldLabels) {
  const statusLabels = {
    recognized: "розпізнано",
    "needs-clarification": "потребує уточнення",
    confirmed: "підтверджено",
    modified: "змінено користувачем",
  };
  return Object.entries(parameters).map(([field, parameter]) => {
    const source = parameter.sourceValue === null ? "немає в тексті" : `«${parameter.sourceValue}»`;
    const final = parameter.finalValue === null
      ? "не указано"
      : `${voiceValueLabel(parameter.finalValue)}${parameter.unit ? ` ${parameter.unit}` : ""}`;
    const sourceUnit = parameter.sourceUnit ? ` (одиниці в тексті: ${parameter.sourceUnit})` : "";
    return `${labels[field]}: джерело ${source}${sourceUnit}; розпізнано ${voiceValueLabel(parameter.recognizedValue)}; підсумок ${final}; статус ${statusLabels[parameter.status]}.`;
  }).join("\n");
}

function updateVoiceDraftStatus() {
  if (!voiceDraft) return;
  const values = voiceValuesFromForm();
  const questions = [];
  for (const [field, parameter] of Object.entries(voiceDraft.parameters)) {
    parameter.finalValue = normalizedVoiceValue(values[field]);
    if (!sameVoiceValue(parameter.finalValue, parameter.recognizedValue)) {
      parameter.status = "modified";
    } else if (parameter.status !== "confirmed") {
      parameter.status = parameter.finalValue === null ? "needs-clarification" : "recognized";
    }
  }
  if (byId("voice-transcript").value.trim() !== voiceDraft.sourceText) {
    questions.push("Текст змінено після розбору. Розберіть його повторно; поточні ручні виправлення збережуться.");
  }
  for (const issue of voiceDraft.issues) {
    const resolved = !issue.permanent && issue.fields.length > 0 && issue.fields.every((field) => {
      const parameter = voiceDraft.parameters[field];
      return parameter && parameter.status === "modified" && parameter.finalValue !== null;
    });
    if (!resolved) questions.push(issue.message);
  }
  const required = [
    ["type", "тип виробу"], ["name", "название"], ["width", "ширина"], ["height", "высота"],
    ["depth", "глубина"], ["thickness", "товщина плити"], ["material", "матеріал корпуса"],
    ["color", "декор/колір"], ["shelves", "кількість полиць"], ["doors", "кількість дверей"],
    ["drawers", "кількість шухляд"], ["divider", "наявність перегородки"], ["back", "наявність задньої стінки"],
  ];
  for (const [field, label] of required) {
    if (values[field] === null || values[field] === "") questions.push(`Уточніть ${label}.`);
  }
  if (values.material === "unsupported") questions.push("Указаний матеріал не підтримується моделлю корпуса FURNIX. Виберіть ЛДСП або змініть опис.");
  for (const field of ["width", "height", "depth", "thickness", "shelves", "doors", "drawers"]) {
    const input = byId(voiceInputIds[field]);
    if (values[field] !== null && !input.validity.valid) {
      questions.push(`Перевірте діапазон або ціле значення поля «${voiceFieldLabels[field]}».`);
    }
  }
  byId("voice-units-confirm-label").hidden = !voiceDraft.unitsMissing;
  if (voiceDraft.unitsMissing && !byId("voice-units-confirm").checked) {
    questions.push("Розміри були без одиниць. Перевірте числа та підтвердьте, що вони вказані в мм.");
  }
  byId("voice-hardware-confirm-label").hidden = !values.hardware;
  if (values.hardware && !byId("voice-hardware-confirm").checked) {
    questions.push("Підтвердьте, що названа фурнітура залишиться приміткою: автоматичного додавання компонентів немає.");
  }
  const parameters = {
    name: values.name,
    width: values.width,
    height: values.height,
    depth: values.depth,
    thickness: values.thickness,
    shelves: values.shelves,
    divider: values.divider === "yes",
    back: values.back === "yes",
    color: values.color,
    doors: values.doors,
    drawers: values.drawers,
    x: 0,
    z: 0,
  };
  if (values.material === "ldsp" && values.color && !validCabinet(parameters)) {
    questions.push("Перевірте діапазони розмірів і кількості: корпус не проходить перевірку параметрів FURNIX.");
  }
  byId("voice-input-questions").textContent = questions.length
    ? `Потрібно уточнити перед створенням:\n• ${questions.join("\n• ")}`
    : "Параметри заповнені. Перевірте їх і підтвердьте створення моделі.";
  byId("voice-input-questions").className = questions.length ? "error" : "note";
  byId("voice-confirm").disabled = questions.length > 0;

  byId("voice-input-provenance").textContent = formatVoiceParameterProvenance(voiceDraft.parameters);
}

function renderVoiceParse(result, transcript) {
  const sourceText = transcript.trim();
  const previousDraft = voiceDraft;
  const previousValues = previousDraft ? voiceValuesFromForm() : null;
  const parsed = result.parsed;
  const set = (id, value) => { byId(id).value = value === null || value === undefined ? "" : String(value); };
  const parameters = {};
  for (const [field, recognizedValue] of Object.entries(parsed)) {
    const previousParameter = previousDraft?.parameters?.[field];
    const previousValue = previousValues?.[field];
    const keepPreviousEdit = previousParameter && !sameVoiceValue(previousParameter.recognizedValue, previousValue);
    const evidence = result.evidence[field] || { sourceValue: null, unit: null };
    const finalValue = keepPreviousEdit ? normalizedVoiceValue(previousValue) : normalizedVoiceValue(recognizedValue);
    parameters[field] = {
      sourceValue: evidence.sourceValue ?? null,
      recognizedValue: normalizedVoiceValue(recognizedValue),
      finalValue,
      unit: evidence.unit ?? null,
      sourceUnit: evidence.sourceUnit ?? null,
      status: keepPreviousEdit
        ? "modified"
        : finalValue === null && field !== "hardware" ? "needs-clarification" : "recognized",
    };
    set(voiceInputIds[field], finalValue);
  }
  const sameSource = previousDraft?.sourceText === sourceText;
  voiceDraft = {
    sourceText,
    parsed: structuredClone(parsed),
    parameters,
    issues: result.issues,
    unitsMissing: result.unitsMissing,
  };
  if (!sameSource) {
    byId("voice-units-confirm").checked = false;
    byId("voice-hardware-confirm").checked = false;
  }
  byId("voice-draft-fields").hidden = false;
  byId("voice-input-status").className = "note";
  byId("voice-input-status").textContent = result.materialClass
    ? `Чорновий розбір правилом без ШІ. Матеріал розпізнано як ${result.materialClass}; декор/колір визначається окремо.`
    : "Чорновий розбір правилом без ШІ. Перевірте кожне значення; нерозпізнані параметри залишені порожніми.";
  updateVoiceDraftStatus();
}

function setVoiceStatus(message, isError = false) {
  byId("voice-input-status").textContent = message;
  byId("voice-input-status").className = isError ? "error" : "note";
}

function setVoiceTranscript(text) {
  byId("voice-transcript").value = text.slice(0, 2000);
  updateVoiceDraftStatus();
}

// Error codes of the browser SpeechRecognition API, explained for the user.
function voiceRecognitionErrorText(code) {
  return ({
    "no-speech": "Мовлення не почуто. Говоріть одразу після натискання та ближче до мікрофона; перевірте, що в Chrome вибрано потрібний мікрофон (значок камери/мікрофона праворуч в адресному рядку).",
    "audio-capture": "Мікрофон недоступний: Chrome не отримав звук. Перевірте, що мікрофон підключений і вибраний у налаштуваннях Chrome та Windows.",
    "not-allowed": "Доступ до мікрофона заборонений для цієї сторінки. Дозвольте мікрофон: значок праворуч в адресному рядку → «Дозволити», потім оновіть сторінку.",
    "service-not-allowed": "Браузер не дозволяє службу розпізнавання мовлення. У Chrome вона працює лише з увімкненим інтернетом і не працює в деяких профілях і режимах.",
    network: "Немає зв’язку зі службою розпізнавання мовлення Chrome — вона працює через інтернет (сервери Google). Перевірте підключення до інтернету, VPN і блокувальники.",
    aborted: "Запис перерваний.",
    "language-not-supported": "Браузер не підтримує розпізнавання російської мови.",
  })[code] || `Помилка розпізнавання (${code || "невідома"}).`;
}

function configureVoiceRecognition() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const hasRecognition = typeof Recognition === "function";
  // The record button stays clickable without consent: a disabled button ignores clicks silently,
  // so the click explains what is missing instead.
  byId("voice-record").disabled = !!voiceRecognition;
  if (!hasRecognition) {
    setVoiceStatus("Розпізнавання мовлення недоступне в цьому браузері. Введіть або виправте текст вручну.");
  } else if (!byId("voice-speech-consent").checked && !voiceRecognition) {
    setVoiceStatus("Для запису ввімкніть згоду на обробку мовлення браузером. Ручне введення доступне без згоди.");
  } else if (byId("voice-speech-consent").checked && !voiceRecognition) {
    setVoiceStatus("Розпізнавання браузера доступне. Перевірте налаштування браузера та натисніть «Почати запис».");
  }
}

function recordVoiceDescription() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (typeof Recognition !== "function") {
    setVoiceStatus("Цей браузер не підтримує розпізнавання мовлення. Відкрийте FURNIX у Google Chrome або введіть текст вручну.", true);
    return;
  }
  if (!byId("voice-speech-consent").checked) {
    setVoiceStatus("Спочатку поставте галочку «Дозволяю браузеру розпізнавати мовлення» над кнопкою, потім знову натисніть «Почати запис».", true);
    const consent = byId("voice-speech-consent");
    consent.closest("label")?.scrollIntoView({ block: "center", behavior: "smooth" });
    consent.focus();
    return;
  }
  if (voiceRecognition) return;
  try {
    const recognition = new Recognition();
    recognition.lang = "ru-RU";
    recognition.interimResults = true;
    // Continuous: a pause between phrases does not end the recording; «Остановить» does.
    recognition.continuous = true;
    let recognitionError = null;
    let heard = "";
    let started = false;
    let speechDetected = false;
    let soundDetected = false;
    // No second microphone stream here (a level meter): with one open, Chrome's recogniser can
    // receive silence and end with «no-speech». Progress comes from the recogniser's own events.
    voiceRecognition = recognition;
    byId("voice-record").disabled = true;
    byId("voice-stop").disabled = false;
    setVoiceStatus("Запускаю запис… Якщо Chrome запитає дозвіл на мікрофон — натисніть «Дозволити».");
    // Chrome may accept start() and never answer (no connection to its speech service): say so after 5 s.
    const startTimer = setTimeout(() => {
      if (started || voiceRecognition !== recognition) return;
      try { recognition.abort(); } catch { /* already finished */ }
      voiceRecognition = null;
      byId("voice-stop").disabled = true;
      configureVoiceRecognition();
      setVoiceStatus("Запис не почався: браузер не відповів за 5 секунд. Розпізнавання в Chrome працює через інтернет — перевірте підключення, VPN і блокувальники; у браузерах на основі Chromium (Opera, Яндекс, Brave) воно може не працювати. Текст можна ввести вручну.", true);
    }, 5000);
    recognition.onstart = () => {
      started = true;
      clearTimeout(startTimer);
      setVoiceStatus("● Запис запущено. Говоріть; коли закінчите — «Зупинити». Текст з’явиться в полі нижче.");
    };
    // Event journal, shown after a recording without text: tells where the browser stopped.
    const journal = [];
    for (const name of ["start", "audiostart", "soundstart", "speechstart", "speechend", "soundend", "audioend", "nomatch"]) {
      recognition.addEventListener?.(name, () => journal.push(name));
    }
    recognition.addEventListener?.("result", (event) => journal.push(`result(${event.results.length})`));
    recognition.addEventListener?.("error", (event) => journal.push(`error:${event.error}`));
    recognition.onaudiostart = () => {
      if (!heard) setVoiceStatus("● Мікрофон увімкнений, говоріть. Коли закінчите — «Зупинити».");
    };
    recognition.onsoundstart = () => {
      soundDetected = true;
      if (!heard) setVoiceStatus("● Звук є, чекаю на мовлення…");
    };
    recognition.onspeechstart = () => {
      speechDetected = true;
      if (!heard) setVoiceStatus("● Чую мовлення, розпізнаю…");
    };
    recognition.onresult = (event) => {
      heard = [...event.results].map((result) => result[0]?.transcript || "").join(" ").replace(/\s+/g, " ").trim();
      setVoiceTranscript(heard);
      setVoiceStatus("● Триває запис. Розпізнається… «Зупинити» — закінчити.");
    };
    recognition.onerror = (event) => {
      recognitionError = event.error || "unknown";
    };
    // onend always follows onerror: the outcome is reported here, so a later status does not hide the error.
    // forced: «Остановить» was pressed and the browser did not send "end" in time (see the stop handler).
    const finish = (forced = false) => {
      clearTimeout(startTimer);
      // After the start timeout this recogniser is already reported and replaced.
      if (voiceRecognition !== recognition) return;
      voiceRecognition = null;
      voiceFinish = null;
      byId("voice-stop").disabled = true;
      configureVoiceRecognition();
      const events = ` Події браузера: ${[...journal, forced ? "end не прийшов — запис зупинено примусово" : "end"].join(" → ")}.`;
      if (!heard && journal.includes("nomatch")) {
        setVoiceStatus(`Служба розпізнавання чула звук, але не розпізнала слова (nomatch). Говоріть чіткіше та ближче до мікрофона.${events}`, true);
        return;
      }
      if (!heard && !recognitionError) {
        const heardSound = soundDetected ? "Звук до розпізнавача дійшов, " : "Розпізнавач Chrome не отримав звуку, ";
        setVoiceStatus(`${heardSound}${speechDetected ? "мовлення виявлено, але служба розпізнавання" : "служба розпізнавання не виявила мовлення та"} текст не повернула. Розпізнавання Chrome працює через інтернет (сервери Google): перевірте підключення, вимкніть VPN і блокувальники реклами для цієї сторінки. Обхідний шлях — диктування Windows: клацніть у полі тексту нижче та натисніть Win+H.${events}`, true);
        return;
      }
      if (heard) {
        // Fill the draft right away; the cabinet is still created only after the draft is confirmed.
        const asSet = parseVoiceSetDescription(heard).modules.length >= 2;
        byId(asSet ? "voice-parse-set" : "voice-parse").click();
        const note = byId("voice-input-status").className === "error" ? "" :
          ` Розпізнано та розібрано ${asSet ? "як комплект" : "як один корпус"}: перевірте поля чернетки нижче та підтвердьте.`;
        if (note) setVoiceStatus(`${byId("voice-input-status").textContent}${note}`.trim());
      } else if (recognitionError && recognitionError !== "aborted") {
        setVoiceStatus(`${voiceRecognitionErrorText(recognitionError)} Текст можна ввести вручну або продиктувати засобами Windows (клацніть у полі тексту та натисніть Win+H).${events}`, true);
      } else if (recognitionError !== "aborted" || forced) {
        setVoiceStatus(`Нічого не розпізнано. Натисніть «Почати запис» і говоріть одразу; перевірте вибраний мікрофон у Chrome. Текст можна ввести вручну.${events}`, true);
      }
    };
    recognition.onend = () => finish(false);
    voiceFinish = finish;
    try {
      recognition.start();
    } catch (error) {
      clearTimeout(startTimer);
      throw error;
    }
  } catch (error) {
    voiceRecognition = null;
    byId("voice-stop").disabled = true;
    configureVoiceRecognition();
    setVoiceStatus(`Не вдалося почати запис: ${error.message}. Введіть текст вручну.`, true);
  }
}

function confirmVoiceDraft() {
  if (!voiceDraft) return;
  updateVoiceDraftStatus();
  if (byId("voice-confirm").disabled) return;
  const values = voiceValuesFromForm();
  const confirmedVoiceParameters = structuredClone(voiceDraft.parameters);
  for (const parameter of Object.values(confirmedVoiceParameters)) {
    if (parameter.status === "recognized") parameter.status = "confirmed";
  }
  const parameters = {
    name: values.name,
    width: values.width,
    height: values.height,
    depth: values.depth,
    thickness: values.thickness,
    shelves: values.shelves,
    divider: values.divider === "yes",
    back: values.back === "yes",
    color: values.color,
    doors: values.doors,
    drawers: values.drawers,
    x: 0,
    z: 0,
  };
  const changedFields = Object.keys(voiceFieldLabels).filter((field) =>
    !sameVoiceValue(voiceDraft.parsed[field], values[field]));
  const sourceInfo = {
    kind: "voice-input",
    name: "Опис голосом",
    transcript: voiceDraft.sourceText,
    confirmedAt: new Date().toISOString(),
    parsedParameters: structuredClone(voiceDraft.parsed),
    confirmedParameters: structuredClone(values),
    voiceParameterSchemaVersion: 1,
    voiceParameters: confirmedVoiceParameters,
    changedFields,
    recognizedHardware: values.hardware,
    hardwareModeled: false,
  };
  const product = addCabinet(parameters, sourceInfo);
  if (!product) {
    setVoiceStatus("Модель не створена: перевірте параметри та повідомлення перевірки FURNIX.", true);
    return;
  }
  voiceDraft.parameters = confirmedVoiceParameters;
  setVoiceStatus(`Створено редаговану модель «${product.name}». З мовлення отримані: ${Object.entries(voiceDraft.parsed)
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(([field, value]) => `${voiceFieldLabels[field]} — ${voiceValueLabel(value)}`).join("; ") || "параметри не розпізнані"}.
Підтверджено або змінено користувачем: ${changedFields.map((field) => voiceFieldLabels[field]).join(", ") || "без змін"}.
${values.hardware ? `Фурнітура (${values.hardware}) збережена як примітка й не додана в модель.` : "Фурнітура не була додана."}`, false);
  byId("voice-input-provenance").textContent = formatVoiceParameterProvenance(confirmedVoiceParameters);
}

const voiceSetFieldLabels = {
  ...voiceFieldLabels,
  order: "порядок",
  purpose: "призначення (примітка)",
};
const voiceSetLedgerFields = [
  "order", "type", "name", "width", "height", "depth", "thickness", "material",
  "color", "shelves", "doors", "drawers", "divider", "back", "purpose", "hardware",
];
const voiceSetSharedFields = [
  "width", "height", "depth", "thickness", "material", "color", "shelves", "doors", "drawers", "divider", "back",
];
const voiceSetCommonFields = ["height", "depth", "thickness", "material", "color", "shelves", "doors", "drawers", "divider", "back"];
const voiceSetModuleFields = [...voiceSetLedgerFields.slice(0, 14), "y", "x", "z", "purpose", "hardware"];
const voiceYesNoOptions = [["", "Не вказано"], ["yes", "Так"], ["no", "Ні"]];
const voiceSetInputs = {
  order: { label: "Порядок", type: "number", min: 1, max: 12, step: 1 },
  type: { label: "Тип", options: [["", "Не вказано"], ["lower-cabinet", "Нижній кухонний корпус"], ["upper-cabinet", "Верхній кухонний корпус"], ["tall-cabinet", "Пенал / високий корпус"], ["cabinet", "Інший корпусний виріб"]] },
  name: { label: "Назва", type: "text", maxLength: 80 },
  width: { label: "Ширина, мм", type: "number", min: 300, max: 3000, step: "any" },
  height: { label: "Висота, мм", type: "number", min: 300, max: 3000, step: "any" },
  depth: { label: "Глибина, мм", type: "number", min: 200, max: 1200, step: "any" },
  thickness: { label: "Товщина плити, мм", type: "number", min: 10, max: 40, step: "any" },
  material: { label: "Матеріал", options: [["", "Не вказано"], ["ldsp", "ЛДСП"], ["unsupported", "Інший / не підтримується"]] },
  color: { label: "Декор / колір", options: [["", "Не вказано"], ["oak", "Дуб натуральний"], ["white", "Білий"], ["graphite", "Графіт"]] },
  shelves: { label: "Полиці, шт.", type: "number", min: 0, max: 12, step: 1 },
  doors: { label: "Двері, шт.", type: "number", min: 0, max: 2, step: 1 },
  drawers: { label: "Шухляди, шт.", type: "number", min: 0, max: 4, step: 1 },
  divider: { label: "Перегородка", options: voiceYesNoOptions },
  back: { label: "Задня стінка", options: voiceYesNoOptions },
  y: { label: "Y основи, мм", type: "number", min: -100000, max: 100000, step: "any" },
  x: { label: "X центра, мм", type: "number", min: -100000, max: 100000, step: "any" },
  z: { label: "Z центра, мм", type: "number", min: -100000, max: 100000, step: "any" },
  purpose: { label: "Призначення (примітка, не змінює конструкцію)", type: "text", maxLength: 200, wide: true },
  hardware: { label: "Фурнітура (примітка, не створюється)", type: "text", maxLength: 300, wide: true },
};
const voiceSetNumberSource = "-?\\d+(?:[.,]\\d+)?";
const voiceSetUnitSource = "(?:\\s*(миллиметр(?:а|ов|ы)?|сантиметр(?:а|ов|ы)?|метр(?:а|ов)?|дюйм(?:а|ов|ы)?|мм|см|mm|cm|м|m|in)(?![а-яёa-z]))?";
const voiceSetPurposeTerms = [
  ["мойка", /мойк[а-яё]*/i, "призначення «мойка» збережене приміткою: виріз під мийку, сантехніка та підсилення не моделюються"],
  ["духовой шкаф", /духов[а-яё]*/i, "призначення «духовой шкаф» збережене приміткою: ніша та вентиляція під техніку не моделюються"],
  ["посудомоечная машина", /посудомо[а-яё]*/i, "призначення «посудомоечная машина» збережене приміткою: ніша під техніку не моделюється"],
  ["варочная панель", /варочн[а-яё]*/i, "призначення «варочная панель» збережене приміткою: виріз і техніка не моделюються"],
  ["холодильник", /холодильн[а-яё]*/i, "призначення «холодильник» збережене приміткою: техніка не моделюється"],
  ["вытяжка", /вытяжк[а-яё]*/i, "призначення «вытяжка» збережене приміткою: техніка та вентиляція не моделюються"],
];

function voiceSetTripleRegex() {
  const n = voiceSetNumberSource;
  const u = voiceSetUnitSource;
  const by = "\\s*(?:на(?![а-яё])|x|х|×|\\*)\\s*";
  return new RegExp(`(${n})${u}${by}(${n})${u}${by}(${n})${u}`, "gi");
}

function parseVoiceSetDescription(text) {
  const source = String(text || "").trim();
  if (!source) throw new Error("Введіть опис вручну або розпізнайте його браузером.");
  const issues = [];
  const addIssue = (message, fields = [], module = null, permanent = false, code = null) =>
    issues.push({ message, fields, module, permanent, code });
  const corrections = [];
  // "не 600, а 800" keeps only the corrected number; the correction is reported as an assumption.
  const corrected = source.replace(
    new RegExp(`не\\s+(${voiceSetNumberSource})${voiceSetUnitSource}\\s*,?\\s*а\\s+(${voiceSetNumberSource})`, "gi"),
    (match, rejected, rejectedUnit, accepted) => {
      corrections.push(match.trim());
      return accepted;
    });
  const hasTriple = (value) => voiceSetTripleRegex().test(value);
  const sentences = corrected.split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.replace(/[.!?]+$/, "").trim())
    .filter(Boolean);
  const colonIndex = sentences.findIndex((sentence) => sentence.includes(":"));
  let header = "";
  const listParts = [];
  const commonParts = [];
  sentences.forEach((sentence, index) => {
    if (index === colonIndex) {
      header = sentence.slice(0, sentence.indexOf(":")).trim();
      listParts.push(sentence.slice(sentence.indexOf(":") + 1).trim());
    } else if (hasTriple(sentence) && index > colonIndex) {
      listParts.push(sentence);
    } else {
      commonParts.push(sentence);
    }
  });
  const moduleMarker = /шкаф|тумб|пенал|корпус|модул|мойк|секци/i;
  const pieces = listParts
    .flatMap((part) => part.split(/\s*;\s*|,(?!\d)\s*|\s+(?:и|затем|потом|далее)\s+/i))
    .map((piece) => piece.trim())
    .filter(Boolean);
  const segments = [];
  let pending = "";
  for (const piece of pieces) {
    const last = segments[segments.length - 1];
    const marker = moduleMarker.test(piece);
    const triple = hasTriple(piece);
    if (last !== undefined && !marker && (!triple || !hasTriple(last))) {
      segments[segments.length - 1] = `${last}, ${piece}`;
    } else if (last === undefined && !marker && !triple) {
      pending = pending ? `${pending}, ${piece}` : piece;
    } else {
      segments.push(pending ? `${pending} ${piece}` : piece);
      pending = "";
    }
  }
  if (pending) segments.push(pending);
  if (segments.length > 12) {
    addIssue("Підтримується не більше 12 модулів за один раз. Розділіть опис на частини.", [], null, true);
  }
  if (segments.length < 2) {
    addIssue("Не вдалося виділити хоча б два модулі. Перелічіть модулі після двокрапки через кому, наприклад: «…: мойка 800 на 720 на 560, тумба 600 на 720 на 560». Для одного корпуса використовуйте «Розібрати текст».", [], null, true, "too-few");
  }

  const firstDigit = corrected.search(/\d/);
  const countText = header || (firstDigit > 0 ? corrected.slice(0, firstDigit) : "");
  const declared = countText
    ? voiceCount(countText, "(?:(?:нижн|верхн|кухонн|высок|навесн|напольн)[а-яё]*\\s+){0,2}(?:шкаф|корпус|модул|тумб|секци|пенал)[а-яё]*", "(?!)")
    : { value: null, conflict: false };
  if (declared.conflict) {
    addIssue("Кількість модулів названа суперечливо. Виправте текст опису.", [], null, true);
  } else if (declared.value !== null) {
    addIssue("count", [], null, false, "count");
  }

  const leftToRight = /слева\s+направо/i.test(corrected);
  const rightToLeft = /справа\s+налево/i.test(corrected);
  const adjacency = /рядом|в\s+ряд|подряд|друг\s+за\s+другом|один\s+за\s+другим/i.test(corrected);
  const direction = {
    value: leftToRight && !rightToLeft ? "left-to-right" : rightToLeft && !leftToRight ? "right-to-left" : "",
    conflict: leftToRight && rightToLeft,
    adjacencyOnly: adjacency && !leftToRight && !rightToLeft,
    sourceValue: (corrected.match(/слева\s+направо|справа\s+налево|рядом|в\s+ряд|подряд/gi) || []).join(" / ") || null,
  };

  const rowSource = countText;
  const rowTypes = [
    /нижн[а-яё]*\s+(?:ряд|модул|шкаф|тумб|корпус|секци)/i.test(rowSource) && "lower-cabinet",
    /верхн[а-яё]*\s+(?:ряд|модул|шкаф|тумб|корпус|секци)/i.test(rowSource) && "upper-cabinet",
  ].filter(Boolean);
  if (rowTypes.length > 1) addIssue("В описі ряду названі і нижні, і верхні модулі. Виберіть тип кожного модуля.", ["type"]);
  const rowType = rowTypes.length === 1 ? rowTypes[0] : "";

  const commonText = [header, ...commonParts].filter(Boolean).join(". ");
  const common = commonText ? parseVoiceDescription(commonText) : null;
  for (const issue of common?.issues || []) {
    if (["type-conflict", "plural"].includes(issue.code)) continue;
    const fields = issue.fields.filter((field) => voiceSetSharedFields.includes(field));
    addIssue(`Спільна частина опису: ${issue.message}`, fields, null, issue.permanent || !fields.length);
  }

  let usedTriple = false;
  let sharedTripleUnit = false;
  const modules = segments.slice(0, 12).map((segmentText, index) => {
    const triples = [...segmentText.matchAll(voiceSetTripleRegex())];
    const single = parseVoiceDescription(segmentText.replace(voiceSetTripleRegex(), " , ") || segmentText);
    for (const issue of single.issues) {
      if (["type-conflict", "plural"].includes(issue.code)) continue;
      addIssue(issue.message, issue.fields, index, issue.permanent);
    }
    let unitsMissing = single.unitsMissing;
    const tripleValues = {};
    if (triples.length > 1) {
      addIssue("в описі модуля кілька наборів розмірів. Укажіть одну ширину, висоту та глибину.", ["width", "height", "depth"], index);
    } else if (triples.length === 1) {
      usedTriple = true;
      const triple = triples[0];
      const shared = !triple[2] && !triple[4] && triple[6] ? triple[6] : "";
      if (shared) sharedTripleUnit = true;
      for (const [field, valueGroup, unitGroup] of [["width", 1, 2], ["height", 3, 4], ["depth", 5, 6]]) {
        const raw = Number(triple[valueGroup].replace(",", "."));
        const unit = triple[unitGroup] || shared;
        if (!unit) unitsMissing = true;
        if (raw < 0) {
          addIssue(`значення поля «${voiceFieldLabels[field]}» від’ємне. Введіть додатне число вручну.`, [field], index);
          continue;
        }
        tripleValues[field] = {
          value: Math.round(voiceUnitToMillimeters(raw, unit) * 1000) / 1000,
          sourceValue: triple[0].trim(),
          sourceUnit: unit || null,
        };
      }
    }
    const parsed = {};
    const evidence = {};
    for (const field of voiceSetSharedFields) {
      const candidates = [];
      if (tripleValues[field]) candidates.push(tripleValues[field]);
      const own = single.parsed[field];
      if (own !== null && own !== "") {
        candidates.push({ value: own, sourceValue: single.evidence[field]?.sourceValue ?? null, sourceUnit: single.evidence[field]?.sourceUnit ?? null });
      }
      const shared = common?.parsed[field];
      if (shared !== null && shared !== undefined && shared !== "") {
        candidates.push({
          value: shared,
          sourceValue: common.evidence[field]?.sourceValue ? `спільне: ${common.evidence[field].sourceValue}` : "спільний опис",
          sourceUnit: common.evidence[field]?.sourceUnit ?? null,
        });
      }
      const unique = [...new Set(candidates.map((candidate) => JSON.stringify(candidate.value)))];
      if (unique.length > 1) {
        addIssue(`для поля «${voiceFieldLabels[field]}» у тексті різні значення (${candidates.map((candidate) => voiceValueLabel(candidate.value)).join(" / ")}). Виберіть одне.`, [field], index);
      }
      parsed[field] = unique.length === 1 ? candidates[0].value : (field === "material" || field === "color" || field === "divider" || field === "back" ? "" : null);
      evidence[field] = {
        sourceValue: candidates.map((candidate) => candidate.sourceValue).filter(Boolean).join(" / ") || null,
        unit: ["width", "height", "depth", "thickness"].includes(field) ? "мм" : ["shelves", "doors", "drawers"].includes(field) ? "шт." : null,
        sourceUnit: [...new Set(candidates.map((candidate) => candidate.sourceUnit).filter(Boolean))].join(", ") || null,
      };
    }
    if (common?.unitsMissing) unitsMissing = true;

    const specificTypes = [...new Set([
      /пенал|высок[а-яё]*\s+(?:шкаф|корпус|тумб)/i.test(segmentText) && "tall-cabinet",
      /верхн/i.test(segmentText) && "upper-cabinet",
      /нижн/i.test(segmentText) && "lower-cabinet",
    ].filter(Boolean))];
    if (specificTypes.length > 1) addIssue("в описі модуля кілька типів. Виберіть тип вручну.", ["type"], index);
    let type = specificTypes.length === 1 ? specificTypes[0] : rowType || (moduleMarker.test(segmentText) ? "cabinet" : "");
    if (specificTypes.length === 1 && rowType && specificTypes[0] !== "tall-cabinet" && specificTypes[0] !== rowType) {
      addIssue(`тип модуля («${voiceTypeNames[specificTypes[0]]}») не збігається з типом ряду («${voiceTypeNames[rowType]}»). Виберіть тип вручну.`, ["type"], index);
      type = "";
    }
    if (specificTypes.length > 1) type = "";
    const prefixEnd = segmentText.search(/-?\d/);
    const prefix = (prefixEnd >= 0 ? segmentText.slice(0, prefixEnd) : segmentText)
      .replace(/^(?:и|а)\s+/i, "")
      .replace(/^(?:создай|сделай|добавь|построй|нужн[а-яё]*)\s+/i, "")
      .replace(/[\s:,;–—-]+$/, "")
      .trim()
      .slice(0, 80);
    const name = prefix.length >= 2 ? prefix[0].toLocaleUpperCase() + prefix.slice(1) : "";
    const notes = [];
    const purposes = [];
    for (const [label, pattern, note] of voiceSetPurposeTerms) {
      if (pattern.test(segmentText)) {
        purposes.push(label);
        notes.push(note);
      }
    }
    if (/ящик|шухляд/i.test(segmentText) && parsed.drawers === null) {
      notes.push("згадані шухляди без кількості — укажіть кількість (0–4); шухляди в моделі умовні блоки");
    }
    if (/двер|фасад/i.test(segmentText) && parsed.doors === null) {
      notes.push("згадані двері без кількості — укажіть кількість (0–2)");
    }
    const hardware = [...new Set([single.parsed.hardware, common?.parsed.hardware]
      .filter(Boolean).flatMap((value) => value.split(", ")))].join(", ");
    Object.assign(parsed, { order: index + 1, type, name, purpose: purposes.join(", "), hardware });
    Object.assign(evidence, {
      order: { sourceValue: `${index + 1}-й у переліку`, unit: null },
      type: { sourceValue: specificTypes.length ? segmentText : rowType ? `ряд: ${rowSource}` : null, unit: null },
      name: { sourceValue: name ? prefix : null, unit: null },
      purpose: { sourceValue: purposes.length ? purposes.join(", ") : null, unit: null },
      hardware: { sourceValue: hardware || null, unit: null },
    });
    for (const field of Object.keys(evidence)) {
      if (evidence[field].sourceValue && evidence[field].sourceValue.length > 500) {
        evidence[field].sourceValue = evidence[field].sourceValue.slice(0, 500);
      }
    }
    return { sourceText: segmentText.slice(0, 500), parsed, evidence, notes, unitsMissing };
  });
  return {
    modules,
    issues,
    direction,
    declaredCount: declared.conflict ? null : declared.value,
    rowType,
    corrections,
    usedTriple,
    sharedTripleUnit,
  };
}

function voiceSetControl(field, value, moduleKey) {
  const spec = voiceSetInputs[field];
  const label = document.createElement("label");
  label.append(spec.label);
  if (spec.wide) label.style.gridColumn = "1/-1";
  let control;
  if (spec.options) {
    control = document.createElement("select");
    for (const [optionValue, text] of spec.options) {
      const option = document.createElement("option");
      option.value = optionValue;
      option.textContent = text;
      control.append(option);
    }
  } else {
    control = document.createElement("input");
    control.type = spec.type;
    for (const key of ["min", "max", "step", "maxLength"]) {
      if (spec[key] !== undefined) control[key] = spec[key];
    }
  }
  control.dataset.voiceSetField = field;
  control.dataset.voiceSetModule = String(moduleKey);
  control.value = value === null || value === undefined ? "" : String(value);
  label.append(control);
  return label;
}

function voiceSetControlFor(moduleKey, field) {
  return document.querySelector(`[data-voice-set-module="${moduleKey}"][data-voice-set-field="${field}"]`);
}

function voiceSetModuleValues(moduleKey) {
  const values = {};
  for (const field of voiceSetModuleFields) {
    const control = voiceSetControlFor(moduleKey, field);
    const raw = control ? control.value : "";
    const spec = voiceSetInputs[field];
    values[field] = spec.type === "number"
      ? (raw === "" ? null : Number(raw))
      : spec.type === "text" ? raw.trim() : raw;
  }
  return values;
}

function renderVoiceSetModules() {
  const container = byId("voice-set-modules");
  container.replaceChildren(...voiceSetDraft.modules.map((module, index) => {
    const fieldset = document.createElement("fieldset");
    fieldset.className = "voice-set-module";
    const legend = document.createElement("legend");
    legend.textContent = `Модуль ${index + 1}${module.sourceText ? ` — «${module.sourceText}»` : " — доданий вручну"}`;
    const grid = document.createElement("div");
    grid.className = "voice-grid";
    for (const field of voiceSetModuleFields) {
      const value = ["x", "y", "z"].includes(field)
        ? module.placementValues[field]
        : module.parameters[field].finalValue;
      grid.append(voiceSetControl(field, value, index));
    }
    fieldset.append(legend, grid);
    if (module.notes.length) {
      const notes = document.createElement("p");
      notes.className = "voice-set-notes";
      notes.textContent = `Увага:\n• ${module.notes.join("\n• ")}`;
      fieldset.append(notes);
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.dataset.voiceSetRemove = String(index);
    remove.textContent = "Видалити модуль із чернетки";
    const actions = document.createElement("div");
    actions.className = "voice-actions";
    actions.append(remove);
    fieldset.append(actions);
    return fieldset;
  }));
  byId("voice-set-add-module").disabled = voiceSetDraft.modules.length >= 12;
}

function voiceSetLedger(parsed, evidence) {
  return Object.fromEntries(voiceSetLedgerFields.map((field) => {
    const recognizedValue = normalizedVoiceValue(parsed[field]);
    return [field, {
      sourceValue: evidence[field]?.sourceValue ?? null,
      recognizedValue,
      finalValue: recognizedValue,
      unit: evidence[field]?.unit ?? null,
      sourceUnit: evidence[field]?.sourceUnit ?? null,
      status: recognizedValue === null && !["hardware", "purpose"].includes(field) ? "needs-clarification" : "recognized",
    }];
  }));
}

function renderVoiceSetParse(result, transcript) {
  const previous = voiceSetDraft;
  const keepEdits = previous && previous.modules.length === result.modules.length;
  if (previous) updateVoiceSetStatus();
  const modules = result.modules.map((module, index) => {
    const parameters = voiceSetLedger(module.parsed, module.evidence);
    const isUpper = module.parsed.type === "upper-cabinet";
    let placementValues = { x: null, y: isUpper ? null : 0, z: null };
    let yEdited = false;
    if (keepEdits) {
      const old = previous.modules[index];
      for (const field of voiceSetLedgerFields) {
        const oldParameter = old.parameters[field];
        if (!sameVoiceValue(oldParameter.recognizedValue, oldParameter.finalValue)) {
          parameters[field].finalValue = oldParameter.finalValue;
          parameters[field].status = "modified";
        }
      }
      if (old.yEdited) {
        placementValues = { ...placementValues, y: old.placementValues.y };
        yEdited = true;
      }
      placementValues = { ...placementValues, x: old.placementValues.x, z: old.placementValues.z };
    }
    return { ...module, parameters, placementValues, yEdited };
  });
  const previousDirection = previous ? byId("voice-set-direction").value : "";
  const keepDirection = keepEdits && previousDirection !== previous.direction.value;
  voiceSetDraft = {
    sourceText: transcript.trim(),
    setId: `voice-set-${Date.now()}`,
    modules,
    issues: result.issues,
    direction: result.direction,
    declaredCount: result.declaredCount,
    corrections: result.corrections,
    usedTriple: result.usedTriple,
    sharedTripleUnit: result.sharedTripleUnit,
  };
  byId("voice-set-direction").value = keepDirection ? previousDirection : result.direction.value;
  if (!keepEdits) {
    byId("voice-set-placement").value = "row";
    byId("voice-set-units-confirm").checked = false;
    byId("voice-set-notes-confirm").checked = false;
  }
  const common = byId("voice-set-common-fields");
  if (!common.children.length) {
    common.append(...voiceSetCommonFields.map((field) => voiceSetControl(field, null, "common")));
  }
  renderVoiceSetModules();
  byId("voice-draft-fields").hidden = true;
  byId("voice-set-draft").hidden = false;
  setVoiceStatus(`Чорновий розбір комплекту правилами без ШІ: виділено модулів — ${modules.length}. Перевірте кожен модуль; нерозпізнані параметри залишені порожніми.`);
  updateVoiceSetStatus();
}

function voiceSetPlacement(modulesValues, direction, mode) {
  if (mode === "manual") {
    return modulesValues.map((values) =>
      Number.isFinite(values.x) && Number.isFinite(values.z) ? { x: values.x, z: values.z } : null);
  }
  const count = modulesValues.length;
  const orders = modulesValues.map((values) => values.order);
  if (!direction || orders.some((order) => !Number.isInteger(order) || order < 1 || order > count) ||
      new Set(orders).size !== count ||
      modulesValues.some((values) => !(values.width > 0) || !(values.depth > 0))) {
    return modulesValues.map(() => null);
  }
  const sequence = modulesValues.map((values, index) => ({ values, index }))
    .sort((left, right) => left.values.order - right.values.order);
  if (direction === "right-to-left") sequence.reverse();
  const total = modulesValues.reduce((sum, values) => sum + values.width, 0);
  const maxDepth = Math.max(...modulesValues.map((values) => values.depth));
  const cabinets = products.filter((item) => item.type === "cabinet");
  let cursor = cabinets.length
    ? Math.max(...cabinets.map((item) => item.x + cabinetFootprint(item).width / 2)) + 100
    : -total / 2;
  const result = [];
  for (const { values, index } of sequence) {
    result[index] = {
      x: Math.round((cursor + values.width / 2) * 10) / 10,
      z: Math.round((-maxDepth / 2 + values.depth / 2) * 10) / 10,
    };
    cursor += values.width;
  }
  return result;
}

function voiceSetCabinetParameters(values, position) {
  return {
    name: values.name,
    width: values.width,
    height: values.height,
    depth: values.depth,
    thickness: values.thickness,
    shelves: values.shelves,
    divider: values.divider === "yes",
    back: values.back === "yes",
    color: values.color,
    doors: values.doors,
    drawers: values.drawers,
    x: position?.x ?? NaN,
    z: position?.z ?? NaN,
  };
}

function voiceSetModuleNotes(module, values) {
  // Count reminders are dropped once the user has entered the count.
  const notes = module.notes.filter((note) =>
    !(note.startsWith("згадані шухляди") && values.drawers !== null) &&
    !(note.startsWith("згадані двері") && values.doors !== null));
  if (values.purpose && !notes.some((note) => note.includes(`«${values.purpose}»`))) {
    notes.push(`призначення: ${values.purpose}`);
  }
  return notes;
}

// Builds every cabinet before anything is added to the project, so an invalid module leaves no partial set.
function buildVoiceSetCabinets({ draft, modulesValues, placement, mode, direction, assumptions }) {
  const errors = [];
  modulesValues.forEach((values, index) => {
    const position = placement[index];
    const parameters = voiceSetCabinetParameters(values, position);
    if (values.material !== "ldsp" || !values.name || !values.type || !position ||
        !validCabinet(parameters) ||
        !validCabinetPlacement({ x: position.x, y: values.y, z: position.z, rotationY: 0 }) ||
        !Number.isFinite(values.y)) {
      errors.push(`Модуль ${index + 1}${values.name ? ` («${values.name}»)` : ""}: параметри або положення не проходять перевірку FURNIX.`);
    }
  });
  if (modulesValues.length < 2) errors.push("Комплект має містити хоча б два модулі.");
  if (errors.length) return { errors, cabinets: [] };
  const confirmedAt = new Date().toISOString();
  const cabinets = modulesValues.map((values, index) => {
    const module = draft.modules[index];
    const position = placement[index];
    const ledger = structuredClone(module.parameters);
    for (const parameter of Object.values(ledger)) {
      if (parameter.status === "recognized") parameter.status = "confirmed";
    }
    const product = newCabinet(voiceSetCabinetParameters(values, position), position.x, position.z);
    product.y = values.y;
    product.sourceInfo = {
      kind: "voice-input",
      name: "Опис голосом — комплект",
      transcript: draft.sourceText.slice(0, 2000),
      confirmedAt,
      parsedParameters: structuredClone(module.parsed),
      confirmedParameters: structuredClone({ ...values, x: position.x, z: position.z }),
      voiceParameterSchemaVersion: 1,
      voiceParameters: ledger,
      changedFields: voiceSetLedgerFields.filter((field) => !sameVoiceValue(module.parsed[field], values[field])),
      recognizedHardware: (values.hardware || "").slice(0, 300),
      hardwareModeled: false,
      voiceSet: {
        schemaVersion: 1,
        setId: draft.setId,
        moduleIndex: values.order,
        moduleCount: modulesValues.length,
        orderDirection: mode === "manual" ? "manual" : direction,
        moduleSourceText: module.sourceText.slice(0, 500),
        notes: voiceSetModuleNotes(module, values).slice(0, 20).map((note) => note.slice(0, 300)),
        assumptions: assumptions.slice(0, 20).map((note) => note.slice(0, 300)),
        placement: { mode, x: position.x, y: values.y, z: position.z, yAssumed: !module.yEdited },
      },
    };
    return product;
  });
  return { errors, cabinets };
}

function updateVoiceSetStatus() {
  if (!voiceSetDraft) return null;
  const draft = voiceSetDraft;
  const mode = byId("voice-set-placement").value;
  const direction = byId("voice-set-direction").value;
  const modulesValues = draft.modules.map((_, index) => voiceSetModuleValues(index));
  draft.modules.forEach((module, index) => {
    for (const field of voiceSetLedgerFields) {
      const parameter = module.parameters[field];
      parameter.finalValue = normalizedVoiceValue(modulesValues[index][field]);
      if (!sameVoiceValue(parameter.finalValue, parameter.recognizedValue)) {
        parameter.status = "modified";
      } else if (parameter.status !== "confirmed") {
        parameter.status = parameter.finalValue === null && !["hardware", "purpose"].includes(field)
          ? "needs-clarification"
          : "recognized";
      }
    }
  });
  const placement = voiceSetPlacement(modulesValues, direction, mode);
  draft.modules.forEach((module, index) => {
    for (const axis of ["x", "z"]) {
      const control = voiceSetControlFor(index, axis);
      if (!control) continue;
      control.readOnly = mode === "row";
      if (mode === "row") control.value = placement[index] ? String(placement[index][axis]) : "";
    }
    modulesValues[index].x = placement[index]?.x ?? null;
    modulesValues[index].z = placement[index]?.z ?? null;
    module.placementValues = { x: modulesValues[index].x, y: modulesValues[index].y, z: modulesValues[index].z };
  });

  const questions = [];
  if (byId("voice-transcript").value.trim() !== draft.sourceText) {
    questions.push("Текст змінено після розбору. Натисніть «Розібрати як комплект» повторно; ручні виправлення збережуться, якщо кількість модулів не зміниться.");
  }
  if (draft.modules.length < 2 && !draft.issues.some((issue) => issue.code === "too-few")) {
    questions.push("Комплект має містити хоча б два модулі. Для одного корпуса використовуйте «Розібрати текст».");
  }
  for (const issue of draft.issues) {
    if (issue.code === "count") {
      if (draft.declaredCount !== null && draft.declaredCount !== draft.modules.length) {
        questions.push(`В описі названо модулів: ${draft.declaredCount}, у чернетці: ${draft.modules.length}. Виправте текст або видаліть/додайте модулі.`);
      }
      continue;
    }
    const targets = issue.module === null ? draft.modules.map((_, index) => index) : [issue.module];
    const resolved = !issue.permanent && issue.fields.length > 0 && targets.length > 0 &&
      targets.every((index) => issue.fields.every((field) => {
        const parameter = draft.modules[index]?.parameters[field];
        return parameter && parameter.status === "modified" && parameter.finalValue !== null;
      }));
    if (!resolved) questions.push(issue.module === null ? issue.message : `Модуль ${issue.module + 1}: ${issue.message}`);
  }
  if (mode === "row" && !direction) {
    questions.push(draft.direction.conflict
      ? "В описі названі обидва напрямки — зліва направо та справа наліво. Виберіть один."
      : draft.direction.adjacencyOnly
        ? "«Рядом» або «в ряд» не задає напрямок. Виберіть порядок розміщення або задайте положення вручну."
        : "Порядок розміщення не вказаний. Виберіть напрямок або задайте положення вручну.");
  }
  const count = modulesValues.length;
  const orders = modulesValues.map((values) => values.order);
  if (orders.some((order) => !Number.isInteger(order) || order < 1 || order > count) || new Set(orders).size !== count) {
    questions.push(`Номери порядку модулів мають бути різними цілими числами від 1 до ${count}.`);
  }
  const required = [
    ["type", "тип"], ["name", "название"], ["width", "ширину"], ["height", "висоту"], ["depth", "глибину"],
    ["thickness", "товщину плити"], ["material", "материал"], ["color", "декор/колір"],
    ["shelves", "кількість полиць"], ["doors", "кількість дверей"], ["drawers", "кількість шухляд"],
    ["divider", "наявність перегородки"], ["back", "наявність задньої стінки"], ["y", "висоту основи Y"],
    ...(mode === "manual" ? [["x", "положення X"], ["z", "положення Z"]] : []),
  ];
  modulesValues.forEach((values, index) => {
    const prefix = `Модуль ${index + 1}${values.name ? ` («${values.name}»)` : ""}`;
    const missing = required.filter(([field]) => values[field] === null || values[field] === "").map(([, label]) => label);
    if (missing.length) questions.push(`${prefix}: уточніть ${missing.join(", ")}.`);
    if (values.material === "unsupported") questions.push(`${prefix}: матеріал не підтримується моделлю корпуса FURNIX; виберіть ЛДСП або змініть опис.`);
    const invalid = voiceSetModuleFields.filter((field) => {
      const control = voiceSetControlFor(index, field);
      return control && control.value !== "" && !control.validity.valid;
    });
    if (invalid.length) {
      questions.push(`${prefix}: перевірте діапазон або ціле значення — ${invalid.map((field) => voiceSetInputs[field].label).join(", ")}.`);
    }
    if (!missing.length && !invalid.length && values.material === "ldsp" &&
        !validCabinet(voiceSetCabinetParameters(values, placement[index] || { x: 0, z: 0 }))) {
      questions.push(`${prefix}: корпус не проходить перевірку параметрів FURNIX (наприклад, ширина та висота мають бути більшими за три товщини плити).`);
    }
  });
  const unitsMissing = draft.modules.some((module) => module.unitsMissing);
  byId("voice-set-units-confirm-label").hidden = !unitsMissing;
  if (unitsMissing && !byId("voice-set-units-confirm").checked) {
    questions.push("Частина розмірів була без одиниць. Перевірте числа та підтвердьте, що вони вказані в міліметрах.");
  }
  const hasNotes = modulesValues.some((values) => values.purpose || values.hardware);
  byId("voice-set-notes-confirm-label").hidden = !hasNotes;
  if (hasNotes && !byId("voice-set-notes-confirm").checked) {
    questions.push("Підтвердьте, що призначення модулів і фурнітура залишаться примітками: конструкція під мийку, техніку чи фурнітуру не створюється.");
  }

  const existingCabinets = products.filter((item) => item.type === "cabinet");
  const assumptions = [];
  if (draft.usedTriple) assumptions.push("Трійка «A на B на C» прочитана як ширина × висота × глибина.");
  if (draft.sharedTripleUnit) assumptions.push("Одиниця після останнього числа трійки віднесена до всіх трьох розмірів цієї трійки.");
  for (const correction of draft.corrections) assumptions.push(`Враховано виправлення «${correction}»: використано друге значення.`);
  if (mode === "row") {
    assumptions.push("Модулі стоять упритул, без зазору, у порядку номерів; задні стінки на одній лінії; фасади повернуті в +Z проєкту; поворот не застосовується.");
    assumptions.push(existingCabinets.length
      ? "Ряд починається на 100 мм правіше наявних корпусів проєкту."
      : "Ряд відцентрований відносно X = 0.");
  } else {
    assumptions.push("Положення X/Z кожного модуля задано вручну; поворот не застосовується.");
  }
  const onFloor = draft.modules
    .map((module, index) => (!module.yEdited && modulesValues[index].y === 0 ? index + 1 : null))
    .filter(Boolean);
  if (onFloor.length) assumptions.push(`Модулі ${onFloor.join(", ")} стоять на підлозі (Y = 0) — це припущення, його можна змінити.`);
  assumptions.push("Призначення та фурнітура зберігаються як примітки й не змінюють конструкцію.");
  byId("voice-set-assumptions").textContent = `Припущення чернетки:\n• ${assumptions.join("\n• ")}`;

  const previewModules = modulesValues
    .map((values, index) => ({ values, index }))
    .filter(({ values }) => [values.width, values.height, values.depth, values.x, values.y, values.z].every(Number.isFinite));
  const asCabinet = ({ values }) => ({
    x: values.x, y: values.y, z: values.z, rotationY: 0,
    parameters: { width: values.width, height: values.height, depth: values.depth },
  });
  const warnings = [];
  for (let left = 0; left < previewModules.length; left++) {
    const a = previewModules[left];
    if (a.values.y < 0) warnings.push(`Модуль ${a.index + 1} нижче рівня підлоги.`);
    for (let right = left + 1; right < previewModules.length; right++) {
      if (cabinetModulesOverlap(asCabinet(a), asCabinet(previewModules[right]))) {
        warnings.push(`Модулі ${a.index + 1} і ${previewModules[right].index + 1} перетинаються.`);
      }
    }
    for (const existing of existingCabinets) {
      if (cabinetModulesOverlap(asCabinet(a), existing)) warnings.push(`Модуль ${a.index + 1} перетинається з корпусом «${existing.name}».`);
    }
  }
  const lines = previewModules
    .sort((left, right) => left.values.x - right.values.x)
    .map(({ values, index }) => `Модуль ${index + 1} «${values.name || "без назви"}»: X ${values.x - values.width / 2}…${values.x + values.width / 2}, Z ${values.z - values.depth / 2}…${values.z + values.depth / 2}, Y ${values.y}…${values.y + values.height} мм`);
  byId("voice-set-preview").textContent = lines.length
    ? `Попереднє розміщення (зліва направо по осі X):\n${lines.join("\n")}${warnings.length ? `\nПопередня перевірка: ${warnings.join(" ")}` : "\nПопередня перевірка перетинів і підлоги зауважень не знайшла."}`
    : "Попереднє розміщення з’явиться після заповнення розмірів, порядку та положення модулів.";
  voiceSetPreviewBoxes = previewModules.map(({ values }) => ({
    center: [values.x, values.y + values.height / 2, values.z],
    size: [values.width, values.height, values.depth],
  }));
  renderModel();

  byId("voice-set-questions").textContent = questions.length
    ? `Потрібно уточнити перед створенням комплекту:\n• ${questions.join("\n• ")}`
    : "Усі модулі заповнені. Перевірте попереднє розміщення та підтвердьте створення комплекту.";
  byId("voice-set-questions").className = questions.length ? "error" : "note";
  byId("voice-set-confirm").disabled = questions.length > 0;
  byId("voice-set-provenance").textContent = draft.modules
    .map((module, index) => `Модуль ${index + 1}:\n${formatVoiceParameterProvenance(module.parameters, voiceSetFieldLabels)}`)
    .join("\n\n");
  return { modulesValues, placement, mode, direction, assumptions, blocked: questions.length > 0 };
}

function confirmVoiceSetDraft() {
  if (!voiceSetDraft) return;
  const state = updateVoiceSetStatus();
  if (!state || state.blocked) return;
  const built = buildVoiceSetCabinets({ draft: voiceSetDraft, ...state });
  if (built.errors.length) {
    setVoiceStatus(`Комплект не створений, проєкт не змінений:\n${built.errors.join("\n")}`, true);
    return;
  }
  voiceSetPreviewBoxes = [];
  const added = new Set(built.cabinets.map((cabinet) => cabinet.id));
  let refusal = "";
  if (!commitEdit((draft) => { draft.products.push(...built.cabinets); },
    (errors) => { refusal = errors.map((error) => error.message).join(" "); })) {
    setVoiceStatus(`Комплект не створений, проєкт не змінений: ${refusal}`, true);
    return;
  }
  try {
    selectItem(built.cabinets[0].id);
    frameAssembly();
  } catch (error) {
    commitEdit((draft) => { draft.products = draft.products.filter((item) => !added.has(item.id)); });
    selected = { productId: products[0]?.id || null, partId: null, connectionId: null, hardwareComponentId: null };
    renderTree();
    renderModel();
    setVoiceStatus(`Комплект не створений: ${error.message}. Проєкт повернуто до попереднього складу.`, true);
    return;
  }
  const notes = built.cabinets
    .map((cabinet) => cabinet.sourceInfo.voiceSet.notes.length
      ? `${cabinet.name}: ${cabinet.sourceInfo.voiceSet.notes.join("; ")}`
      : null)
    .filter(Boolean);
  const hardware = built.cabinets.map((cabinet) => cabinet.sourceInfo.recognizedHardware).filter(Boolean);
  setVoiceStatus(`Створено комплект із ${built.cabinets.length} окремих корпусів: ${built.cabinets.map((cabinet) => `«${cabinet.name}»`).join(", ")}. Їх можна редагувати та переміщувати в панелі «Меблевий комплект».
${notes.length ? `Примітки (у модель не додані): ${notes.join(" | ")}.` : "Приміток про призначення немає."}
${hardware.length ? `Фурнітура (${[...new Set(hardware)].join(", ")}) збережена як примітка й не додана в модель.` : "Фурнітура не була додана."}
Перевірки розміщення попередні; це не підтвердження готовності до виробництва. Збережіть проєкт, щоб записати комплект у JSON та історію.`);
  byId("voice-set-confirm").disabled = true;
  byId("voice-set-questions").className = "note";
  byId("voice-set-questions").textContent = "Комплект створений. Для нового комплекту розберіть текст повторно.";
  voiceSetDraft = null;
  byId("voice-set-draft").hidden = true;
}

function clearVoiceSetDraft() {
  voiceSetDraft = null;
  byId("voice-set-draft").hidden = true;
  byId("voice-set-units-confirm").checked = false;
  byId("voice-set-notes-confirm").checked = false;
  if (voiceSetPreviewBoxes.length) {
    voiceSetPreviewBoxes = [];
    renderModel();
  }
}

byId("voice-parse-set").addEventListener("click", () => {
  try {
    const transcript = byId("voice-transcript").value;
    renderVoiceSetParse(parseVoiceSetDescription(transcript), transcript);
  } catch (error) {
    updateVoiceSetStatus();
    setVoiceStatus(error.message, true);
  }
});
byId("voice-set-draft").addEventListener("input", (event) => {
  const field = event.target.dataset?.voiceSetField;
  const moduleKey = event.target.dataset?.voiceSetModule;
  if (field === "y" && moduleKey !== "common" && voiceSetDraft?.modules[Number(moduleKey)]) {
    voiceSetDraft.modules[Number(moduleKey)].yEdited = true;
  }
  if (moduleKey !== "common") updateVoiceSetStatus();
});
byId("voice-set-draft").addEventListener("change", (event) => {
  if (event.target.dataset?.voiceSetModule !== "common") updateVoiceSetStatus();
});
byId("voice-set-draft").addEventListener("click", (event) => {
  const remove = event.target.closest("[data-voice-set-remove]");
  if (!remove || !voiceSetDraft) return;
  updateVoiceSetStatus();
  const index = Number(remove.dataset.voiceSetRemove);
  voiceSetDraft.modules.splice(index, 1);
  voiceSetDraft.issues = voiceSetDraft.issues
    .filter((issue) => issue.module !== index)
    .map((issue) => issue.module !== null && issue.module > index ? { ...issue, module: issue.module - 1 } : issue);
  renderVoiceSetModules();
  updateVoiceSetStatus();
});
byId("voice-set-add-module").addEventListener("click", () => {
  if (!voiceSetDraft || voiceSetDraft.modules.length >= 12) return;
  updateVoiceSetStatus();
  const parsed = Object.fromEntries(voiceSetLedgerFields.map((field) => [field, null]));
  voiceSetDraft.modules.push({
    sourceText: "",
    parsed,
    evidence: {},
    notes: [],
    unitsMissing: false,
    parameters: voiceSetLedger(parsed, {}),
    placementValues: { x: null, y: null, z: null },
    yEdited: false,
  });
  renderVoiceSetModules();
  updateVoiceSetStatus();
});
byId("voice-set-fill").addEventListener("click", () => {
  if (!voiceSetDraft) return;
  for (const field of voiceSetCommonFields) {
    const value = voiceSetControlFor("common", field)?.value ?? "";
    if (value === "") continue;
    voiceSetDraft.modules.forEach((_, index) => {
      const control = voiceSetControlFor(index, field);
      if (control && control.value === "") control.value = value;
    });
  }
  updateVoiceSetStatus();
});
byId("voice-set-confirm").addEventListener("click", confirmVoiceSetDraft);

byId("voice-speech-consent").addEventListener("change", configureVoiceRecognition);
byId("voice-record").addEventListener("click", recordVoiceDescription);
byId("voice-stop").addEventListener("click", () => {
  const recognition = voiceRecognition;
  if (!recognition) return;
  byId("voice-stop").disabled = true;
  try {
    recognition.stop();
    setVoiceStatus("Зупиняю запис…");
  } catch (error) {
    setVoiceStatus(`Не вдалося зупинити запис: ${error.message}. Текст можна перевірити та виправити вручну.`, true);
  }
  // Chrome sometimes never sends "end" after stop() (its speech service hangs); without this the
  // buttons stay locked. Finish by hand: the text received so far is parsed as usual.
  setTimeout(() => {
    if (voiceRecognition !== recognition) return;
    try { recognition.abort(); } catch { /* already finished */ }
    voiceFinish?.(true);
  }, 4000);
});
byId("voice-clear").addEventListener("click", () => {
  if (voiceRecognition) {
    try {
      voiceRecognition.abort();
    } catch (error) {
      setVoiceStatus(`Не вдалося перервати запис: ${error.message}`, true);
    }
    voiceRecognition = null;
    voiceFinish = null;
  }
  setVoiceTranscript("");
  byId("voice-draft-fields").hidden = true;
  clearVoiceSetDraft();
  byId("voice-units-confirm").checked = false;
  byId("voice-hardware-confirm").checked = false;
  byId("voice-stop").disabled = true;
  configureVoiceRecognition();
});
byId("voice-transcript").addEventListener("input", () => {
  updateVoiceDraftStatus();
  updateVoiceSetStatus();
  setVoiceStatus("Текст змінено. Розберіть його повторно перед створенням моделі.");
});
byId("voice-parse").addEventListener("click", () => {
  try {
    const transcript = byId("voice-transcript").value;
    if (!transcript.trim()) {
      setVoiceStatus("Поле «Розпізнаний текст або ручне введення» порожнє — розбирати нічого. Запишіть фразу або введіть текст вручну.", true);
      byId("voice-transcript").focus();
      return;
    }
    clearVoiceSetDraft();
    renderVoiceParse(parseVoiceDescription(transcript), transcript);
  } catch (error) {
    updateVoiceDraftStatus();
    setVoiceStatus(error.message, true);
  }
});
byId("voice-draft-fields").addEventListener("input", updateVoiceDraftStatus);
byId("voice-draft-fields").addEventListener("change", updateVoiceDraftStatus);
byId("voice-confirm").addEventListener("click", confirmVoiceDraft);
configureVoiceRecognition();

byId("assembly-add").addEventListener("click", () => {
  const parameters = readForm();
  if (products.length) parameters.name = `Виріб ${products.filter((item) => item.type === "cabinet").length + 1}`;
  addCabinet(parameters);
});
byId("source-tab-library").addEventListener("click", () => setInputSourceTab("library"));
byId("source-tab-external").addEventListener("click", () => setInputSourceTab("external"));
byId("source-panel-library").addEventListener("click", (event) => {
  const presetButton = event.target.closest("[data-builtin-module]");
  const templateButton = event.target.closest("[data-use-template]");
  const deleteButton = event.target.closest("[data-delete-template]");
  if (presetButton) {
    const parameters = modulePreset(presetButton.dataset.builtinModule);
    if (parameters) proposeCabinet(parameters, { kind: "builtin-library", name: parameters.name });
    return;
  }
  if (templateButton) {
    try {
      const templates = JSON.parse(localStorage.getItem(libraryStorageKey) || "[]");
      const template = templates.find((item) => item.id === templateButton.dataset.useTemplate);
      if (!template || !validCabinet(template.parameters)) {
        throw new Error("Шаблон не знайдений або містить неприпустимі параметри.");
      }
      proposeCabinet(
        { ...structuredClone(template.parameters), name: template.name },
        { kind: "personal-library", name: template.name },
      );
    } catch (error) {
      setPersonalLibraryStatus(error.message || "Не вдалося відкрити шаблон.", true);
    }
    return;
  }
  if (deleteButton) {
    try {
      const templates = JSON.parse(localStorage.getItem(libraryStorageKey) || "[]");
      const remaining = templates.filter((item) => item.id !== deleteButton.dataset.deleteTemplate);
      localStorage.setItem(libraryStorageKey, JSON.stringify(remaining));
      renderPersonalLibrary();
    } catch (error) {
      setPersonalLibraryStatus(error.message || "Не вдалося видалити шаблон.", true);
    }
  }
});
byId("library-template-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const product = selectedProduct();
  const name = String(new FormData(event.currentTarget).get("name") || "").trim().slice(0, 80);
  if (!product || product.type !== "cabinet") {
    setPersonalLibraryStatus("Виберіть корпус у дереві проєкту, перш ніж зберігати шаблон.", true);
    return;
  }
  if (!name) {
    setPersonalLibraryStatus("Введіть назву шаблону.", true);
    return;
  }
  try {
    const stored = localStorage.getItem(libraryStorageKey);
    const templates = stored === null ? [] : JSON.parse(stored);
    if (!Array.isArray(templates) || templates.length >= 50) {
      throw new Error("Особиста бібліотека заповнена або пошкоджена (максимум 50 шаблонів).");
    }
    if (templates.some((item) => item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      throw new Error("Шаблон із такою назвою вже є в особистій бібліотеці.");
    }
    const parameters = { ...structuredClone(product.parameters), name, x: 0, z: 0 };
    delete parameters.panelIdentity;
    if (!validCabinet(parameters)) throw new Error("Параметри вибраного корпуса неприпустимі.");
    templates.push({ id: `template-${Date.now()}-${++serial}`, name, parameters });
    localStorage.setItem(libraryStorageKey, JSON.stringify(templates));
    event.currentTarget.reset();
    renderPersonalLibrary();
  } catch (error) {
    setPersonalLibraryStatus(error.message || "Не вдалося зберегти шаблон у браузері.", true);
  }
});

function renderHardwareTemplates() {
  const select = byId("hardware-template-select");
  const templates = Array.isArray(projectResources.hardwareTemplates) ? projectResources.hardwareTemplates : [];
  select.replaceChildren(...[
    new Option("Оберіть шаблон фурнітури", ""),
    ...templates.map(template => new Option(template.name, template.id)),
  ]);
  if (!templates.length) byId("hardware-template-status").textContent = "Шаблонів фурнітури ще немає.";
}
renderHardwareTemplates();
byId("hardware-template-save").addEventListener("click", () => {
  try {
    const product = selectedProduct();
    const name = byId("hardware-template-form").elements.namedItem("name").value.trim();
    if (!name) throw new Error("Уведіть назву шаблону.");
    const template = createHardwareTemplate(product, name);
    projectResources.hardwareTemplates = [...(projectResources.hardwareTemplates || []).filter(item => item.name !== name), template];
    editResources(resources => { resources.hardwareTemplates = structuredClone(projectResources.hardwareTemplates); });
    localStorage.setItem(HARDWARE_TEMPLATE_STORAGE_KEY, JSON.stringify(projectResources.hardwareTemplates));
    renderHardwareTemplates();
    byId("hardware-template-select").value = template.id;
    byId("hardware-template-status").textContent =
      `Шаблон «${name}» збережено. Артикули: ${template.articles.join(", ") || "не вказані"}.`;
  } catch (error) {
    byId("hardware-template-status").textContent = error.message;
    byId("hardware-template-status").className = "error";
  }
});
byId("hardware-template-preview").addEventListener("click", () => {
  const template = (projectResources.hardwareTemplates || []).find(item => item.id === byId("hardware-template-select").value);
  if (!template) {
    byId("hardware-template-status").textContent = "Оберіть збережений шаблон фурнітури.";
    return;
  }
  const preview = previewHardwareTemplate(template);
  byId("hardware-template-status").textContent =
    `Комплект «${template.name}»: ${template.articles.join(", ") || "артикулів немає"}. Перед застосуванням будуть оновлені призначені фасади й присадка.`;
});
byId("hardware-template-apply").addEventListener("click", () => {
  try {
    const template = (projectResources.hardwareTemplates || []).find(item => item.id === byId("hardware-template-select").value);
    if (!template) throw new Error("Оберіть шаблон фурнітури.");
    const product = selectedProduct();
    if (!product || product.type !== "cabinet") throw new Error("Виберіть корпус із фасадом.");
    const door = getProductParts(product).find(isDoorPanel);
    if (!door) throw new Error("На вибраному корпусі немає сумісного фасаду-дверей.");
    const preview = previewHardwareTemplate(template);
    const changes = assignFacadeHinges(product, parameters => generatedParts({ ...product, parameters }),
      part => partLocalBox(part, product).center, door.id,
      template.hinges?.mounting === "overlay" ? { side: "left", cupEdgeDistance: template.hinges.cupEdgeDistance ?? 4 } : undefined);
    applyHardwareTemplate(template, product, door, null, () => {
      product.parameters = { ...product.parameters, constructionOptions: {
        ...product.parameters.constructionOptions,
        ...changes,
        hinges: changes,
        hardware: { ...(product.parameters.constructionOptions?.hardware || {}), ...template.hardware },
      }};
    });
    applyParameterForm({ preview: false });
    renderModel();
    byId("hardware-template-status").textContent =
      `Шаблон «${template.name}» застосовано до ${partLabel(door.name)}. Артикули: ${preview.articles.join(", ")}. Присадку перераховано.`;
  } catch (error) {
    byId("hardware-template-status").textContent = `Застосування відхилено. Попереднє призначення збережено. Причина: ${error.message}`;
    byId("hardware-template-status").className = "error";
  }
});
byId("external-csv-file").addEventListener("change", async (event) => {
  pendingExternalCsv = null;
  byId("external-csv-import").disabled = true;
  const file = event.currentTarget.files?.[0];
  if (!file) {
    externalCsvFile = null;
    byId("external-csv-status").textContent = "Імпортовані розміри стануть параметрами FURNIX; 3D-форму корпуса буде побудовано за правилами конструктора.";
    byId("external-csv-status").className = "note";
    return;
  }
  try {
    if (file.size > 1024 * 1024) throw new Error("CSV-файл має бути не більшим за 1 МБ.");
    externalCsvFile = { name: file.name, text: await file.text() };
    prepareExternalCsv();
  } catch (error) {
    externalCsvFile = null;
    byId("external-csv-status").textContent = `Не вдалося прочитати файл: ${error.message}`;
    byId("external-csv-status").className = "error";
  }
});
byId("external-csv-unit").addEventListener("change", prepareExternalCsv);
byId("external-source-reference").addEventListener("input", prepareExternalCsv);
byId("external-source-rights").addEventListener("change", prepareExternalCsv);
byId("external-csv-sample").addEventListener("click", () => {
  downloadFile(
    "furnix-external-modules-template.csv",
    "\ufeffname,width,height,depth,thickness,shelves,divider,back,color,doors,drawers\r\n" +
      "Нижній корпус,600,720,560,18,1,нет,да,white,0,2\r\n" +
      "Верхній корпус,600,720,320,18,2,нет,да,white,2,0\r\n",
    "text/csv;charset=utf-8",
  );
});
byId("external-csv-import").addEventListener("click", () => {
  const sourceReference = byId("external-source-reference").value.trim();
  if (!pendingExternalCsv?.length || !externalCsvFile || !sourceReference ||
      !byId("external-source-rights").checked) {
    byId("external-csv-status").textContent = "Перевірте CSV, укажіть зовнішнє джерело та підтвердьте право використання даних.";
    byId("external-csv-status").className = "error";
    byId("external-csv-import").disabled = true;
    return;
  }
  const sourceInfo = {
    kind: "external-csv",
    name: externalCsvFile.name.slice(0, 160),
    reference: sourceReference.slice(0, 240),
    importedAt: new Date().toISOString(),
    unit: byId("external-csv-unit").value,
  };
  const importedCount = pendingExternalCsv.length;
  if (!addCabinets(pendingExternalCsv, sourceInfo)) {
    byId("external-csv-status").textContent = "Імпорт не виконано, проєкт не змінений: один із корпусів не пройшов перевірку.";
    byId("external-csv-status").className = "error";
    return;
  }
  byId("external-csv-status").textContent =
    `Додано виробів: ${importedCount}. Джерело «${sourceInfo.reference}», файл «${sourceInfo.name}» збережені у властивостях і JSON проєкту. Геометрія побудована за параметрами FURNIX, а не перенесена з вихідної 3D-моделі.`;
  byId("external-csv-status").className = "note";
  byId("external-csv-import").disabled = true;
  pendingExternalCsv = null;
  externalCsvFile = null;
  byId("external-csv-file").value = "";
  byId("external-source-rights").checked = false;
});
renderPersonalLibrary();
mountTechTemplates(byId("tech-template-list"), {validate:validCabinet, add:proposeCabinet, replace:proposeReplacement, replacement:replacementTarget})
  .then((library) => { refreshTechTemplates = library?.refresh ?? null; });
projectStartDialog = createProjectStartDialog(document, {
  onClean: resetProjectForNewProject,
  onContinue: continueCurrentProjectForNewConstruct,
});
const aiCore = createAiCore({
  previewModule: args => ({ token: args }),
  apply: () => { applyWizard(); return { status: 'applied' }; },
});
changeWizard = createChangeWizard(document, {
  apply: () => {
    if (!wizardSession?.aiPreview) return applyWizard();
    if (!wizardSession.candidate) return;
    const result = aiCore.confirm(JSON.stringify(projectInputs()));
    if (result.status === 'rejected') displayGeometryIssues(result.errors);
  },
  cancel: cancelWizard,
  setField: (name, value) => {
    wizardSession.values = { ...wizardSession.values, [name]: value };
    refreshWizard();
  },
  setChoice: (partId, recalculate) => {
    if (recalculate) wizardSession.chosen.add(partId);
    else wizardSession.chosen.delete(partId);
    refreshWizard();
  },
});
sidebar.prepend(changeWizard.root);
mountAiPreview(document, toolbar, sidebar, {
  preview: args => {
    const snapshot = JSON.stringify(projectInputs());
    const result = aiCore.preview(args, snapshot);
    if (result.status !== 'preview') return result;
    const values = { ...readForm(), name: 'Нижня шафа', width: args.width, height: args.height, depth: args.depth, shelves: 0, doors: 0, drawers: 0, divider: false, dividerCount: 0 };
    openWizard({ kind: 'create', aiPreview: true, baseSerial: serial, title: 'AI · попередній перегляд нижньої шафи', moduleTypeLabel: 'нижня шафа', values });
    return result;
  },
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !wizardSession) return;
  event.preventDefault();
  cancelWizard();
});
byId("assembly-add-panel").addEventListener("click", () => {
  const product = selectedProduct();
  if (!product || product.type !== "cabinet") {
    displayGeometryIssues(["Виберіть корпусний виріб, щоб додати в нього деталь."]);
    return;
  }
  const part = newPanel(product.id);
  if (editProduct(product.id, (target) => { target.customParts.push(part); })) selectItem(product.id, part.id);
});
byId("assembly-duplicate").addEventListener("click", () => {
  const product = selectedProduct();
  if (!product) return;
  if (selected.hardwareComponentId) {
    const component = product.hardwareComponents?.find((item) => item.id === selected.hardwareComponentId);
    if (!component) return;
    const copy = { ...structuredClone(component), id: `hardware-${++serial}`, model: `${component.model} · копія` };
    if (editProduct(product.id, (target) => { target.hardwareComponents.push(copy); })) selectItem(product.id, null, null, copy.id);
    return;
  }
  if (selected.connectionId) {
    const connection = product.connections?.find((item) => item.id === selected.connectionId);
    if (!connection) return;
    const copy = {
      ...connection,
      id: `connection-${++serial}`,
      name: `${connection.name} · копія`,
      componentIds: [],
    };
    const sourceComponents = (product.hardwareComponents || [])
      .filter((component) => connection.componentIds?.includes(component.id));
    const components = sourceComponents.map((component) => {
      const id = `hardware-${++serial}`;
      copy.componentIds.push(id);
      return {
        ...structuredClone(component),
        id,
        installationPoint: {
          ...component.installationPoint,
          partAId: copy.partA,
          partBId: copy.partB,
        },
      };
    });
    const applied = editProduct(product.id, (target) => {
      target.hardwareComponents.push(...components);
      target.connections.push(copy);
    });
    if (applied) selectItem(product.id, null, copy.id);
    return;
  }
  if (selected.partId) {
    const chosen = selectedGeneratedOrCustom();
    if (!chosen?.value) return;
    const copy = chosen.kind === "custom"
      ? { ...chosen.value, id: newDetailId(), name: `${chosen.value.name} копія`, x: chosen.value.x + 40 }
      : (() => {
          const box = partBox(chosen.value, product);
          return {
            id: newDetailId(),
            name: `${chosen.value.name} копія`,
            length: box.size[0],
            width: box.size[2],
            thickness: box.size[1],
            x: box.center[0] - product.x,
            y: box.center[1],
            z: box.center[2] - product.z,
          };
        })();
    const added = {
      id: copy.id,
      name: copy.name,
      length: copy.length,
      width: copy.width,
      thickness: copy.thickness,
      x: copy.x,
      y: copy.y,
      z: copy.z,
      material: product.parameters.color,
    };
    if (editProduct(product.id, (target) => { target.customParts.push(added); })) selectItem(product.id, copy.id);
    return;
  }
  if (product.type !== "cabinet") return;
  const footprint = cabinetFootprint(product);
  const offset = nextPlacement(footprint.width, footprint.depth);
  const clone = newCabinet({ ...product.parameters, name: `${product.name} копія` }, offset.x, offset.z);
  clone.y = product.y || 0;
  clone.rotationY = product.rotationY || 0;
  clone.overrides = structuredClone(product.overrides);
  const copiedDetailIds = product.parameters.panelIdentity ? copyPanelIdentity(product, clone) : new Map();
  clone.customParts = product.customParts.map((part) => {
    const id = newDetailId();
    copiedDetailIds.set(part.id, id);
    return { ...part, id };
  });
  const copiedComponentIds = new Map();
  remapReferenceLinks(product, clone, copiedDetailIds);
  clone.hardwareComponents = (product.hardwareComponents || []).map((component) => {
    const id = `hardware-${++serial}`;
    copiedComponentIds.set(component.id, id);
    return {
      ...structuredClone(component),
      id,
      installationPoint: {
        ...component.installationPoint,
        partId: copiedDetailIds.get(component.installationPoint?.partId) || component.installationPoint?.partId,
        partAId: copiedDetailIds.get(component.installationPoint?.partAId) || component.installationPoint?.partAId,
        partBId: copiedDetailIds.get(component.installationPoint?.partBId) || component.installationPoint?.partBId,
      },
    };
  });
  clone.connections = (product.connections || []).map((connection) => ({
    ...connection,
    id: `connection-${++serial}`,
    partA: copiedDetailIds.get(connection.partA) || connection.partA,
    partB: copiedDetailIds.get(connection.partB) || connection.partB,
    componentIds: (connection.componentIds || []).map((id) => copiedComponentIds.get(id)).filter(Boolean),
  }));
  const copiedOperations = copyProductOperations(projectResources.assemblyPlan.operations, product.id, clone.id,
    copiedDetailIds, () => `operation-${Date.now()}-${++serial}`);
  if (copiedOperations.length &&
      !validAssemblyPlan({ operations: [...projectResources.assemblyPlan.operations, ...copiedOperations] })) {
    displayGeometryIssues(["Виріб не скопійований: план складання перевищив би обмеження в 500 операцій."]);
    return;
  }
  if (product.extensions) clone.extensions = structuredClone(product.extensions);
  const applied = commitEdit((draft) => {
    draft.products.push(clone);
    draft.resources.assemblyPlan.operations.push(...copiedOperations);
    draft.diagnostics.push(...externalDependencies(copiedOperations, product.id));
  });
  if (!applied) return;
  selectItem(clone.id);
  frameAssembly();
});
byId("assembly-delete").addEventListener("click", () => {
  const product = selectedProduct();
  if (!product) return;
  if (jointDraft || hardwareDraft) {
    jointDraft = false;
    hardwareDraft = false;
    selectItem(product.id);
    return;
  }
  if (selected.partId && product.type === "cabinet") {
    const partId = selected.partId;
    const applied = editProduct(product.id, (target) => {
      const customIndex = target.customParts.findIndex((part) => part.id === partId);
      if (customIndex < 0) {
        delete target.overrides[partId];
        return;
      }
      target.customParts.splice(customIndex, 1);
      target.connections = (target.connections || []).filter((connection) =>
        connection.partA !== partId && connection.partB !== partId);
      target.hardwareComponents = (target.hardwareComponents || []).filter((component) =>
        component.installationPoint?.partId !== partId &&
        component.installationPoint?.partAId !== partId &&
        component.installationPoint?.partBId !== partId);
    });
    if (!applied) return;
    selected.partId = null;
  } else if (selected.hardwareComponentId) {
    const componentId = selected.hardwareComponentId;
    if (!editProduct(product.id, (target) => {
      target.hardwareComponents = (target.hardwareComponents || []).filter((component) => component.id !== componentId);
    })) return;
    selected.hardwareComponentId = null;
  } else if (selected.connectionId) {
    const connectionId = selected.connectionId;
    if (!editProduct(product.id, (target) => {
      const connection = target.connections.find((item) => item.id === connectionId);
      const removed = new Set(connection?.componentIds || []);
      target.hardwareComponents = (target.hardwareComponents || []).filter((component) => !removed.has(component.id));
      target.connections = (target.connections || []).filter((item) => item.id !== connectionId);
    })) return;
    selected.connectionId = null;
  } else {
    if (products.length === 1) {
      displayGeometryIssues(["У проєкті має залишитися хоча б один виріб."]);
      return;
    }
    if (!commitEdit((draft) => { draft.products = draft.products.filter((item) => item.id !== product.id); })) return;
    selected = { productId: products[0].id, partId: null, connectionId: null, hardwareComponentId: null };
  }
  selectItem(selected.productId);
});

byId("furniture-set-controls").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const move = button.dataset.setMove;
  if (move) {
    const offsets = {
      left: [-100, 0],
      right: [100, 0],
      front: [0, 100],
      back: [0, -100],
    };
    const [dx, dz] = offsets[move];
    updateSelectedCabinet((product) => {
      product.x += dx;
      product.z += dz;
    });
  } else if (button.hasAttribute("data-set-floor")) {
    updateSelectedCabinet((product) => { product.y = 0; });
  } else if (button.hasAttribute("data-set-rotate")) {
    updateSelectedCabinet((product) => {
      product.rotationY = ((product.rotationY || 0) + 90) % 360;
    });
  } else if (button.hasAttribute("data-set-duplicate")) {
    const product = selectedProduct();
    if (!product || product.type !== "cabinet") {
      byId("furniture-set-warnings").className = "error";
      byId("furniture-set-warnings").textContent = "Виберіть корпус, який потрібно дублювати.";
      return;
    }
    selectItem(product.id);
    byId("assembly-duplicate").click();
  } else if (button.hasAttribute("data-set-delete")) {
    const product = selectedProduct();
    if (!product || product.type !== "cabinet") {
      byId("furniture-set-warnings").className = "error";
      byId("furniture-set-warnings").textContent = "Виберіть корпус, який потрібно видалити.";
      return;
    }
    selectItem(product.id);
    byId("assembly-delete").click();
  } else if (button.hasAttribute("data-set-spec-export")) {
    byId("assembly-spec-csv").click();
  }
});

function applyParameterForm({ preview }) {
  if (preview && !products.length) return !!addCabinet();
  const product = selectedProduct();
  if (!product || product.type !== "cabinet") return false;
  if (product.parameters.constructionOptions?.wallShelf) {
    syncInputs(product);
    renderModel();
    return true;
  }
  const parameters = readForm();
  if (product.parameters.construction) parameters.construction = structuredClone(product.parameters.construction);
  if (product.parameters.constructionOptions) parameters.constructionOptions = structuredClone(product.parameters.constructionOptions);
  if (product.parameters.hardwareSystem) parameters.hardwareSystem = structuredClone(product.parameters.hardwareSystem);
  if (product.parameters.hardwareRuleSet) parameters.hardwareRuleSet = structuredClone(product.parameters.hardwareRuleSet);
  if (!validCabinet(parameters)) {
    byId("errors").textContent = "Модель не оновлена: перевірте параметри. Ширина та висота 300–3000 мм, глибина 200–1200 мм, товщина 10–40 мм, полиць 0–12, шухляд 0–4, дверей 0–2.";
    return false;
  }
  byId("errors").textContent = "";
  const settings = readSheetSettings();
  const change = {
    productId: product.id,
    title: `Зміна: ${product.name}`,
    mutate: (draft) => {
      draft.settings = settings ?? draft.settings;
      const target = draft.products.find((item) => item.id === product.id);
      target.name = parameters.name;
      target.parameters = {
        ...unknownParameters(target.parameters),
        ...structuredClone(parameters),
        x: target.x,
        z: target.z,
        ...(target.parameters.layout ? { layout: target.parameters.layout } : {}),
        ...(target.parameters.panelIdentity ? { panelIdentity: target.parameters.panelIdentity } : {}),
        ...(target.parameters.construction ? { construction: structuredClone(target.parameters.construction) } : {}),
      };
    },
    refuse: () => { byId("errors").textContent = "Модель не оновлена: зміна порушує цілісність проєкту."; },
    after: () => {
      syncInputs(product);
      renderTree();
      buildEditor();
      renderModel();
    },
  };
  if (preview) proposeChange(change);
  else if (commitEdit(change.mutate, change.refuse)) change.after();
  else return false;
  return true;
}
byId("update").addEventListener("click", () => applyParameterForm({ preview: true }));

function downloadFile(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function resolveImportedPartId(product, detailIds, id) {
  if (typeof id !== "string") return id;
  const cleanedId = id.trim();
  const mappedId = detailIds.get(cleanedId);
  if (mappedId) return mappedId;
  const parts = [...generatedParts(product), ...product.customParts];
  if (parts.some((part) => part.id === cleanedId)) return cleanedId;
  if (cleanedId.startsWith("part-")) {
    try {
      const decodedName = decodeURIComponent(cleanedId.slice(5));
      const matchingPart = parts.find((part) => !part.id.startsWith("p1:") && part.name === decodedName);
      if (matchingPart) return matchingPart.id;
    } catch (error) {
      if (!(error instanceof URIError)) throw error;
    }
  }
  return cleanedId;
}

function liveParts() {
  return new Map(products.map((product) => [product.id, new Set(getProductParts(product).map((part) => part.id))]));
}

function projectDocument(snapshot = projectSnapshot()) {
  const operations = projectResources.assemblyPlan.operations;
  const extra = (list) => (list?.length ? { extensions: list } : {});
  return {
    format: "furnix.project",
    version: 5,
    projectId: projectResources.id,
    revision: projectResources.revision,
    history: projectResources.history,
    resources: {
      cutSettings: projectResources.cutSettings,
      collisionSettings: projectResources.collisionSettings,
      environmentZones: projectResources.environmentZones,
      assemblyPlan: { ...projectResources.assemblyPlan, ...extra(projectResources.planExtensions) },
      materials: projectResources.materials,
      remnants: projectResources.remnants,
      supplierProfile: projectResources.supplierProfile,
      liftCalculations: projectResources.liftCalculations,
      liftSpecificationItems: projectResources.liftSpecificationItems,
      drawerSelections: projectResources.drawerSelections,
      estimates: projectResources.estimates,
      supplierProfiles: projectResources.supplierProfiles,
      importedPrices: projectResources.importedPrices,
      hardwareTemplates: projectResources.hardwareTemplates,
      ...extra(projectResources.resourceExtensions),
    },
    activeProductId: selected.productId,
    activeConnectionId: selected.connectionId,
    settings: { ...snapshot.settings, ...extra(projectResources.settingsExtensions) },
    products,
    ...(snapshot.countertop ? { countertop: snapshot.countertop } : {}),
    diagnostics: [...activeExternal(projectResources.diagnostics, operations), ...lostTargets(operations, liveParts())],
    ...extra(projectResources.extensions),
  };
}

byId("save").onclick = () => {
  try {
    const resources = readResourceForm();
    const collision = readCollisionForm();
    editResources((draft, whole) => {
      Object.assign(draft, {
        cutSettings: resources.cutSettings, materials: resources.materials, remnants: resources.remnants,
        collisionSettings: collision.collisionSettings, environmentZones: collision.environmentZones,
      });
      whole.settings = readSheetSettings() ?? whole.settings;
    });
    projectResources.revision++;
    const snapshot = projectSnapshot();
    projectResources.history.push({
      revision: projectResources.revision,
      savedAt: new Date().toISOString(),
      ...snapshot,
    });
    projectResources.history = projectResources.history.slice(-10);
    updateRevisionOptions();
    downloadFile("furnix-project.json", JSON.stringify(projectDocument(snapshot), null, 2), "application/json");
    byId("resource-status").textContent = `Проєкт збережений як редакція ${projectResources.revision}. В історію включений повний знімок складу та налаштувань.`;
  } catch (error) {
    byId("resource-status").textContent = error.message;
    byId("resource-status").className = "error";
  }
};
function startNewProject() {
  if (typeof projectStartDialog !== "undefined" && projectStartDialog) {
    projectStartDialog.requestStart(products.length > 0);
    return false;
  }
  if (!window.confirm("Створити порожній проєкт? Незбережені зміни поточного проєкту буде втрачено.")) return false;
  resetProjectForNewProject();
  return true;
}

function resetProjectForNewProject() {
  closeWizard();
  products.splice(0, products.length);
  projectResources = createProjectResources();
  if (typeof countertopPanel !== "undefined") countertopPanel.refresh(true);
  writeSheetSettings({ sheet: "2800x2070", kerf: 4, edgeThickness: 2 });
  focusedDrilling = null;
  cutPlanResult = [];
  cutPlanSignature = "";
  byId("resource-cut").replaceChildren();
  byId("resource-status").textContent = "";
  clearProductForm();
  voiceDraft = null;
  byId("voice-draft-fields").hidden = true;
  clearVoiceSetDraft();
  undoHistory.reset();
  renderResourceControls();
  liftControls.refreshStorage();
  selectItem(null);
}

function continueCurrentProjectForNewConstruct() {
  closeWizard();
  clearProductForm();
  setMenuOpen(byId("product-parameters"), true);
  byId("name").focus();
  byId("resource-status").textContent = "Поточний проєкт збережено. Введіть параметри нового конструктиву.";
}

byId("load").onclick = () => byId("file").click();
byId("file").onchange = async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    let imported;
    const importedIds = new Map();
    const importedPartIds = new Map();
    const importedConnectionIds = new Map();
    if (data.format !== "furnix.project") throw new Error("Невідомий формат проєкту.");
    if ([2, 3, 4, 5].includes(data.version) && Array.isArray(data.products)) {
      if (data.settings !== undefined && (
        !["2800x2070", "2750x1830", "2440x1220"].includes(data.settings.sheet) ||
        !Number.isFinite(data.settings.kerf) || data.settings.kerf < 0 || data.settings.kerf > 12 ||
        ![0.4, 2].includes(data.settings.edgeThickness)
      )) throw new Error("Параметри листа або пропилу неприпустимі.");
      const historyRevisions = Array.isArray(data.history)
        ? data.history.map((revision) => revision?.revision)
        : [];
      if ([4, 5].includes(data.version) && (!validResourceBundle(data.resources) ||
          !Array.isArray(data.history) || data.history.length > 10 ||
          !Number.isInteger(data.revision) || data.revision < 0 ||
          new Set(historyRevisions).size !== historyRevisions.length ||
          historyRevisions.some((revision) => !Number.isInteger(revision) || revision <= 0 || revision > data.revision) ||
          !data.history.every((revision) => Number.isInteger(revision.revision) &&
            revision.revision > 0 && typeof revision.savedAt === "string" &&
            validVersionSnapshot(revision)))) {
        throw new Error("Історія редакцій або каталог ресурсів пошкоджені.");
      }
      imported = data.products.map((item) => {
        const x = Number(item?.x);
        const z = Number(item?.z);
        const y = item?.y === undefined ? 0 : Number(item.y);
        const rotationY = item?.rotationY === undefined ? 0 : Number(item.rotationY);
        const parameters = item?.parameters && { ...item.parameters, x, z };
        if (item?.type === "cabinet" && parameters && validCabinet(parameters) &&
            validCabinetPlacement({ x, y, z, rotationY })) {
          if (!validSourceInfo(item.sourceInfo)) {
            throw new Error("У проєкті пошкоджені відомості про джерело виробу.");
          }
          if (item.customParts !== undefined &&
              (!Array.isArray(item.customParts) || !item.customParts.every(validPart))) {
            throw new Error("У проєкті є деталь із неприпустимими властивостями.");
          }
          const overrides = {};
          if (item.overrides !== undefined) {
            if (!item.overrides || typeof item.overrides !== "object" || Array.isArray(item.overrides)) {
              throw new Error("У проєкті пошкоджені правки базових деталей.");
            }
            for (const [partId, value] of Object.entries(item.overrides)) {
              if (!/^(part-|p1:)/.test(partId) || !validPart(value)) {
                throw new Error("У проєкті є правка деталі з неприпустимими властивостями.");
              }
              overrides[partId] = {
                ...overrideFinish(value),
                ...withExtensions(value, KNOWN_KEYS.override, data.version),
                name: value.name.trim().slice(0, 80),
                length: value.length,
                width: value.width,
                thickness: value.thickness,
                x: value.x,
                y: value.y,
                z: value.z,
              };
            }
          }
          const detailIds = new Map();
          const customParts = (item.customParts || []).map((part) => {
            const id = importedDetailId(part.id, new Set(detailIds.values()));
            detailIds.set(part.id ?? id, id);
            return {
              ...withExtensions(part, KNOWN_KEYS.part, data.version),
              id,
              name: part.name.trim().slice(0, 80),
              length: part.length,
              width: part.width,
              thickness: part.thickness,
              x: part.x,
              y: part.y,
              z: part.z,
              material: typeof part.material === "string" && materialCodePattern.test(part.material) && part.material !== "hdf"
                ? part.material : parameters.color,
            };
          });
          const id = `product-${++serial}`;
          importedIds.set(item.id, id);
          const importedProduct = {
            ...withExtensions(item, KNOWN_KEYS.product, data.version),
            id,
            type: "cabinet",
            name: String(item.name || "Виріб").slice(0, 80),
            x,
            z,
            y,
            rotationY,
            parameters,
            overrides,
            customParts,
            connections: [],
            hardwareComponents: [],
            ...(item.sourceInfo ? { sourceInfo: structuredClone(item.sourceInfo) } : {}),
          };
          // Derived BOM from the file is never trusted: rebuild from validated selection/rules.
          if (typeof syncHardwareBom === "function") syncHardwareBom(importedProduct);
          const partIdMap = new Map();
          importedPartIds.set(item.id, partIdMap);
          for (const sourcePart of [...generatedParts(item), ...(item.customParts || [])]) {
            const mappedId = detailIds.get(sourcePart.id) || sourcePart.id;
            const targetPart = findPartById(getProductParts(importedProduct), mappedId) ||
              getProductParts(importedProduct).find((part) => part.name === sourcePart.name);
            if (targetPart) partIdMap.set(sourcePart.id, targetPart.id);
          }
          const hardwareIds = new Map();
          if (item.parameters.referenceLinks) remapReferenceLinks(item, importedProduct, partIdMap);
          if ([3, 4, 5].includes(data.version)) {
            if (!Array.isArray(item.hardwareComponents) || item.hardwareComponents.length > 2000 ||
                !item.hardwareComponents.every(validHardwareComponent)) {
              throw new Error("Список компонентів кріплення пошкоджений або занадто великий.");
            }
            if (new Set(item.hardwareComponents.map((component) => component.id)).size !== item.hardwareComponents.length) {
              throw new Error("У проєкті виявлені повторювані ідентифікатори компонентів.");
            }
            importedProduct.hardwareComponents = item.hardwareComponents.map((component) => {
              const componentId = `hardware-${++serial}`;
              hardwareIds.set(component.id, componentId);
              return {
                ...structuredClone(component),
                id: componentId,
                installationPoint: {
                  ...component.installationPoint,
                  partId: resolveImportedPartId(importedProduct, detailIds, component.installationPoint.partId),
                  partAId: resolveImportedPartId(importedProduct, detailIds, component.installationPoint.partAId),
                  partBId: resolveImportedPartId(importedProduct, detailIds, component.installationPoint.partBId),
                },
              };
            });
          }
          if (item.connections !== undefined &&
              (!Array.isArray(item.connections) || item.connections.length > 200)) {
            throw new Error("Список з’єднань у проєкті пошкоджений або занадто великий.");
          }
          importedProduct.connections = (item.connections || []).map((connection) => {
            const isLegacyConnection = data.version === 2 && connection?.type === "confirmat-6.4x50";
            if (!isLegacyConnection && (![3, 4, 5].includes(data.version) || connection?.type !== "confirmat-joint")) {
              throw new Error("У проєкті є непідтримуваний тип з’єднання.");
            }
            const candidate = {
              ...withExtensions(connection, KNOWN_KEYS.connection, data.version),
              id: `connection-${++serial}`,
              name: "Конфірмат 6,4×50",
              type: "confirmat-joint",
              partA: resolveImportedPartId(importedProduct, detailIds, connection.partA),
              partB: resolveImportedPartId(importedProduct, detailIds, connection.partB),
              edgeInset: Number(connection.edgeInset),
              componentIds: isLegacyConnection
                ? []
                : Array.isArray(connection.componentIds)
                  ? connection.componentIds.map((componentId) => hardwareIds.get(componentId)).filter(Boolean)
                  : [],
            };
            if (isLegacyConnection) {
              const legacyCount = Number(connection.count);
              const validation = connectionPositions(importedProduct, { ...candidate, count: legacyCount });
              if (validation.error) throw new Error(`Неможливо відновити з’єднання: ${validation.error}`);
              createConfirmatComponents(importedProduct, candidate, legacyCount, candidate.edgeInset);
            } else {
              if (!candidate.componentIds.length ||
                  candidate.componentIds.some((componentId) => {
                    const component = importedProduct.hardwareComponents.find((item) => item.id === componentId);
                    return !component || component.category !== "case-joint" || component.type !== "confirmat" ||
                      component.model !== "6.4x50" || component.dimensions.diameter !== 6.4 ||
                      component.dimensions.length !== 50 ||
                      component.installationPoint.kind !== "joint-edge" ||
                      component.installationPoint.partAId !== candidate.partA ||
                      component.installationPoint.partBId !== candidate.partB ||
                      component.installationPoint.distribution.count !== candidate.componentIds.length ||
                      component.installationPoint.edgeInset !== candidate.edgeInset;
                  })) {
                throw new Error("У з’єднання відсутні сумісні компоненти конфірмата.");
              }
              const indices = candidate.componentIds.map((componentId) =>
                importedProduct.hardwareComponents.find((item) => item.id === componentId)
                  .installationPoint.distribution.index);
              if (new Set(indices).size !== indices.length ||
                  indices.some((index) => index >= indices.length)) {
                throw new Error("У компонентів з’єднання пошкоджені точки встановлення.");
              }
            }
            // A joint that no longer fits its panels is kept: the project check reports it and blocks production.
            importedConnectionIds.set(connection.id, candidate.id);
            return candidate;
          });
          return importedProduct;
        }
        throw new Error("Проєкт містить непідтримуваний тип або неприпустимі параметри виробу.");
      });
    } else if (data.version === 1 && data.parameters) {
      const p = { ...data.parameters, x: 0, z: 0 };
      if (!validCabinet(p)) throw new Error("Неприпустимі параметри виробу.");
      imported = [newCabinet(p)];
      if (["2800x2070", "2750x1830", "2440x1220"].includes(data.parameters.sheet)) {
        byId("sheet").value = data.parameters.sheet;
      }
      if (Number.isFinite(data.parameters.kerf) && data.parameters.kerf >= 0 && data.parameters.kerf <= 12) {
        byId("kerf").value = data.parameters.kerf;
      }
      if ([0.4, 2].includes(data.parameters.edgeThickness)) {
        byId("edgeThickness").value = data.parameters.edgeThickness;
      }
    } else {
      throw new Error("Версія файлу не підтримується.");
    }
    const identities = imported.map((product) => product.parameters.panelIdentity).filter(Boolean);
    if (new Set(identities.map((identity) => identity.productKey)).size !== identities.length ||
        imported.some((product) => product.parameters.panelIdentity &&
          !identityMatchesParameters(product.parameters))) {
      throw new Error("У проєкті пошкоджені стійкі ідентифікатори панелей.");
    }
    if (data.version === 5 && !validDiagnostics(data.diagnostics)) {
      throw new Error("У проєкті пошкоджений список діагностики.");
    }
    // Collected before anything is assigned: a malformed value rejects the whole file.
    const preserved = {
      extensions: collectExtensions(data, KNOWN_KEYS.project, data.version),
      resourceExtensions: collectExtensions(data.resources, KNOWN_KEYS.resources, data.version),
      planExtensions: collectExtensions(data.resources?.assemblyPlan, KNOWN_KEYS.plan, data.version),
      settingsExtensions: collectExtensions(data.settings, KNOWN_KEYS.settings, data.version),
    };
    const countertop = data.version === 5
      ? structuredClone(data.countertop ?? preserved.extensions.find(([key]) => key === "countertop")?.[1])
      : undefined;
    if (countertop !== undefined) {
      const error = countertopError(countertop);
      if (error) throw new Error(`Стільниця: ${error}`);
      if (countertop.installation?.mode === "supports") {
        for (const support of countertop.installation.supports) {
          support.productId = importedIds.get(support.productId) ?? null;
        }
        updateCountertopElevation(countertop, imported);
      }
      preserved.extensions = preserved.extensions.filter(([key]) => key !== "countertop");
    }
    // A preview of the previous project must not survive into the opened one.
    if (typeof wizardSession !== "undefined") closeWizard();
    products.splice(0, products.length, ...imported);
    if ([2, 3, 4, 5].includes(data.version) && data.settings) {
      byId("sheet").value = data.settings.sheet;
      byId("kerf").value = data.settings.kerf;
      byId("edgeThickness").value = data.settings.edgeThickness;
    }
    if ([4, 5].includes(data.version)) {
      projectResources = {
        id: typeof data.projectId === "string" && data.projectId ? data.projectId : `project-${Date.now()}`,
        revision: Number.isInteger(data.revision) && data.revision >= 0 ? data.revision : 0,
        history: structuredClone(data.history),
        cutSettings: structuredClone(data.resources.cutSettings),
        collisionSettings: structuredClone(data.resources.collisionSettings || defaultCollisionSettings()),
        environmentZones: structuredClone(data.resources.environmentZones || []),
        assemblyPlan: structuredClone(data.resources.assemblyPlan || defaultAssemblyPlan()),
        materials: withRequiredMaterials(structuredClone(data.resources.materials), defaultMaterialCatalog()),
        remnants: structuredClone(data.resources.remnants),
        supplierProfile: structuredClone(data.resources.supplierProfile || defaultSupplierProfile()),
        estimates: structuredClone(data.resources.estimates || []),
        liftCalculations: structuredClone(data.resources.liftCalculations || []),
        liftSpecificationItems: (data.resources.liftSpecificationItems || []).map(item => ({
          ...structuredClone(item),
          productId: importedIds.get(item.productId) || item.productId,
        })),
        drawerSelections: (data.resources.drawerSelections || []).map(selection => ({
          ...structuredClone(selection),
          productId: importedIds.get(selection.productId) || selection.productId,
        })),
        supplierProfiles: structuredClone(data.resources.supplierProfiles || []),
        importedPrices: structuredClone(data.resources.importedPrices || {}),
        hardwareTemplates: structuredClone(data.resources.hardwareTemplates || []),
      };
      projectResources.assemblyPlan = { operations: projectResources.assemblyPlan.operations };
      projectResources.assemblyPlan.operations = projectResources.assemblyPlan.operations.map((operation) => ({
        ...operation,
        productId: importedIds.get(operation.productId) || operation.productId,
        targetPartId: importedPartIds.get(operation.productId)?.get(operation.targetPartId) || operation.targetPartId,
      }));
    } else {
      projectResources = createProjectResources();
    }
    Object.assign(projectResources, preserved, {
      countertop: structuredClone(countertop),
      diagnostics: (data.version === 5 ? data.diagnostics : [])
        .filter((item) => item.code === "EXTERNAL_DEPENDENCY")
        .map((item) => ({ ...item, productId: importedIds.get(item.productId) || item.productId })),
    });
    if (typeof countertopPanel !== "undefined") countertopPanel.refresh(true);
    selected = {
      productId: importedIds.get(data.activeProductId) ?? products[0]?.id ?? null,
      partId: null,
      connectionId: importedConnectionIds.get(data.activeConnectionId) || null,
      hardwareComponentId: null,
    };
    cutPlanResult = [];
    cutPlanSignature = "";
    byId("resource-cut").replaceChildren();
    jointDraft = false;
    hardwareDraft = false;
    renderResourceControls();
    liftControls.refreshStorage();
    syncInputs(selectedProduct());
    // The scene is rebuilt even when the form cannot be applied, so nothing of the previous project stays.
    if (!applyParameterForm({ preview: false })) renderModel();
    renderTree();
    buildEditor();
    frameAssembly();
    projectResources.sheetSettings = readSheetSettings();
    undoHistory.reset();
    renderUndoControls();
  } catch (error) {
    alert(`Не вдалося відкрити проєкт: ${error.message}`);
  } finally {
    event.target.value = "";
  }
};

const selfCheckLabels = {
  "assembly-plan": "Граф складальних операцій проходить перевірку формату",
  "resource-bundle": "Каталог матеріалів і налаштування розкрою проходять перевірку формату",
  "snapshot": "Знімок поточного проєкту проходить перевірку формату",
  "csv-export": "Формується CSV для ViyarPro (потрібна хоча б одна деталь)",
  "save-open-cycle": "Доступна історія редакцій проєкту",
  "estimate-limit-asks-before-removal": "Кошториси: при 50 версіях перед видаленням найстарішої ставиться запитання",
  "estimate-archive-single-and-project": "Архів кошторисів: один кошторис і кілька кошторисів проєкту в одному файлі, запитання перед архівуванням",
  "menu-bar-single-open": "Меню: відкрито не більше одного, повторне клацання, клацання поза меню, Escape і вибір команди закривають, підменю закривається з батьківським",
  "fixed-views-front-top-left":"Види спереду, зверху, зліва: напрямки осей на екрані та весь об’єкт у кадрі",
  "undo-redo-history":"Скасування та повтор: крок на кожну зміну, повтор скидається новою дією, ліміт кроків, скидання історії",
  "voice-speech-without-commas": "Голосове введення: мовлення без ком («шириною 800 высотой 720 и глубиной 560 мм лдсп 18 мм») розбирається без хибного конфлікту",
  "sketch-voice-commands":"Ескіз: голосові команди — габарит, полиця посередині, ділення прорізу, полиця на висоті від підлоги до центра, двері поки не підтримуються",
  "sketch-move-and-remove-panel":"Ескіз: перенесення панелі змінює лише сусідні прорізи, видалення об’єднує прорізи, при діленнях з обох боків видалення відхиляється",
  "sketch-drawing-snaps-and-insert":"Ескіз: прив’язки (середина, по сусідній полиці), вставка панелі, сусідні прорізи не змінюються, біля краю панель не ставиться",
  "sketch-layout-parts-0-90-180-270":"Ескіз: прорізи та панелі з дерева з урахуванням товщин, без перетинів, неправильне дерево відхиляється (0/90/180/270°)",
  "facade-sketch-all-cabinets-0-90-180-270":"Ескіз фасадів: усі корпуси проєкту, двері поверх корпуса, повернутий корпус видно збоку (0/90/180/270°)",
  "material-catalog-custom-code": "Каталог матеріалів: свій код, товщина, формат листа, текстура та колір; неправильний код відхиляється",
  "material-thickness-mismatch-reported": "Товщина деталі, що не збігається з товщиною матеріалу, відзначається зауваженням",
  "legacy-placement-defaults":"Корпус без Y і повороту отримує значення за замовчуванням",
  "placement-rejects-invalid-coordinates": "Неприпустимі координати корпуса відхиляються",
  "quarter-turn-oriented-box": "Об’єм деталі повертається разом із корпусом на 90°",
  "custom-panel-default-axes-0-90-180-270": "Користувацька деталь повертається з корпусом (0/90/180/270°)",
  "coordinate-round-trip-0-90-180-270": "Пряме та зворотне перетворення координат (0/90/180/270°)",
  "cabinet-side-faces-0-90-180-270": "Положення та орієнтація боковини корпуса (0/90/180/270°)",
  "door-swing-local-front-0-90-180-270": "Двері відчиняються назовні навколо петель (0/90/180/270°)",
  "drawer-extension-local-front-0-90-180-270": "Шухляда висувається в бік фасаду (0/90/180/270°)",
  "drawer-sides-along-depth-inside-cabinet-0-90-180-270": "Боковини шухляди йдуть по глибині й не зачіпають корпус (0/90/180/270°)",
  "drawers-inside-divider-section-0-90-180-270": "Шухляди стоять в одній секції й не зачіпають перегородку (0/90/180/270°)",
  "shelves-above-drawer-zone-0-90-180-270": "Полиці над зоною шухляд, шухляди не впираються в кришку (0/90/180/270°)",
  "doors-with-drawers-warning-0-90-180-270": "Двері та шухляди в одному корпусі дають попередження (0/90/180/270°)",
  "confirmat-points-0-90-180-270": "Точки та напрямок конфірматів (0/90/180/270°)",
  "tool-access-corridor-0-90-180-270": "Коридор доступу інструмента до кріплення (0/90/180/270°)",
  "assembly-front-approach-rotates": "Монтажна зона підходу спереду повертається з корпусом",
  "module-intersection": "Перетин корпусів під різними кутами",
  "floor-check": "Перевірка виходу нижче рівня підлоги",
  "complete-specification": "Специфікація формується з однаковою кількістю стовпців",
  "specification-product-source": "У специфікації в кожної деталі вказаний виріб",
  "sheet-fit-directional-part-fits": "Деталь 2200×600 мм зі спрямованою текстурою вміщається на лист 2800×2070 мм",
  "sheet-fit-oversized-part-reported": "Деталь 2900×600 мм відзначається як така, що не вміщається на лист",
  "sheet-fit-rotation-only-without-grain": "Поворот деталі на листі дозволений лише без спрямованої текстури",
  "sheet-fit-machine-limit-reported": "Лист, більший за габарит верстата, відзначається зауваженням",
  "price-list-search-and-assignment": "Прайс-лист: пошук за розміром з «х» і підстановка ціни та формату плити в матеріал",
  "price-list-index-rejects-unsafe-path": "Прайс-лист: індекс зі шляхом поза папкою prices/ відхиляється",
  "voice-set-example-three-modules": "Голосовий комплект: приклад із трьох модулів розбирається на три корпуси",
  "voice-set-conflict-negative-correction": "Голосовий комплект: конфлікт розмірів, від’ємне значення та виправлення «не …, а …»",
  "voice-set-count-order-hardware": "Голосовий комплект: невідповідність кількості, неоднозначний порядок, фурнітура як примітка",
  "voice-set-needs-two-modules": "Голосовий комплект: опис одного корпуса не приймається як комплект",
  "voice-set-atomic-creation": "Голосовий комплект: при помилці в модулі не створюється жоден корпус",
};

byId("project-self-check").addEventListener("click", () => {
  const report = byId("project-self-check-report");
  try {
    const { ok, results } = runSelfChecks();
    const failed = results.filter(([, passed]) => !passed);
    report.className = ok ? "valid" : "error";
    report.textContent = [
      ok
        ? `Самоперевірки пройдені: ${results.length} з ${results.length}.`
        : `Самоперевірки не пройдені: ${failed.length} з ${results.length}.`,
      ...results.map(([name, passed]) => `${passed ? "✓" : "✗"} ${selfCheckLabels[name] || name}`),
      "Самоперевірки контролюють розрахунки FURNIX на типових прикладах і не підтверджують виробничу придатність проєкту.",
    ].join("\n");
  } catch (error) {
    report.className = "error";
    report.textContent = `Самоперевірки перервалися з помилкою: ${error.message}`;
  }
});

byId("assembly-spec-csv").onclick = async () => {
  if (products.some(product => /^3860-[12]SB$/.test(product.parameters?.construction?.id))) {
    try { await precisionPanel.ensureSources(); }
    catch(error) { byId("errors").textContent=error.message;return; }
  }
  downloadFile("furnix-full-specification.csv", csvText(specificationRows()), "text/csv;charset=utf-8");
};
byId("viyar-export-csv").addEventListener("click", () => {
  const status = byId("viyar-export-status");
  try {
    renderViyarExportGroups();
    const result = viyarExportCsv();
    downloadFile(result.filename, result.csv, "text/csv;charset=utf-8");
    status.className = "note";
    const edgeThickness = Number(byId("edgeThickness").value);
    const hasEdgedParts = viyarMaterialGroups().some((group) =>
      group.parts.some(({ part }) => part.edges?.some(Boolean)));
    status.textContent = `Підготовлено CSV: ${result.count} деталей. Файл передає довжину та ширину як є; перевірте, що це пильні розміри. Виберіть у ViyarPro матеріал «${projectResources.materials.find((item) => item.code === byId("viyar-export-group").value.split("|")[0])?.name || "за списком"}» товщиною ${byId("viyar-export-group").value.split("|")[1]} мм і звірте крайки. ${
      hasEdgedParts && edgeThickness === 0.4
        ? "Індекс 1 за документацією ВІЯР означає 0,5 мм за замовчуванням, тому призначте фактичну крайку вручну."
        : ""
    }`;
    status.textContent += " Перевірте орієнтацію крайок контрольним імпортом; присадка, пази та інші операції в CSV не передаються.";
  } catch (error) {
    status.className = "error";
    status.textContent = error.message;
  }
});
byId("assembly-parts-svg").onclick = () => {
  downloadFile("furnix-part-drawings.svg", partsDrawingSvg(), "image/svg+xml;charset=utf-8");
};
byId("assembly-assembly-svg").onclick = () => {
  downloadFile("furnix-assembly-scheme.svg", assemblyDrawingSvg(), "image/svg+xml;charset=utf-8");
};
byId("facade-svg").onclick = () => {
  downloadFile("furnix-facades.svg", facadeSketchSvg(), "image/svg+xml;charset=utf-8");
};
byId("assembly-dxf").onclick = () => {
  downloadFile("furnix-part-outlines.dxf", dxfDocument(), "application/dxf;charset=utf-8");
};

byId("csv").onclick = async () => {
  try {
    if (products.some(product => /^3860-[12]SB$/.test(product.parameters?.construction?.id))) {
      await precisionPanel.ensureSources();
    }
  } catch (error) {
    byId("errors").textContent = error.message;
    return;
  }
  const rows = [["Виріб", "Деталь", "Довжина_X_мм", "Ширина_Z_мм", "Товщина_Y_мм", "Матеріал",
    "Кількість", "Позиція", "Крайка_L1", "Крайка_L2", "Крайка_W1", "Крайка_W2", "Текстура", "Статус", "Джерело"]];
  for (const product of products) {
    if (product.type !== "cabinet") continue;
    const precision = /^3860-[12]SB$/.test(product.parameters?.construction?.id);
    if (precision) {
      const bom = buildPrecisionBom([product], getProductParts, projectResources.materials, precisionPanel.getMountingSource(product));
      for (const part of bom.panels) {
        const edgeNames = ["L1", "L2", "W1", "W2"];
        const edgeThickness = part.edgeBands.map((band, index) => band ? `${edgeNames[index]}:${band.thickness ?? "не підтверджена"}мм` : "");
        const material = projectResources.materials.find(item => item.code === part.material);
        rows.push([product.name, partLabel(part.name), part.length, part.width, part.thickness, part.material,
          part.quantity, part.position, ...edgeThickness, material?.grain || "не задано", part.status,
          part.source?.assembly || "контрольний профіль"]);
      }
      continue;
    }
    for (const part of [...getProductParts(product), ...product.customParts]) {
      const code = projectMaterialCode(product, part);
      const material = projectResources.materials.find(item => item.code === code);
      const edgeNames = ["L1", "L2", "W1", "W2"];
      const edgeThickness = (part.edges || [false, false, false, false]).map((on, index) => on
        ? `${edgeNames[index]}:не підтверджена`
        : "");
      rows.push([product.name, partLabel(part.name), part.length, part.width, part.thickness,
        code, part.quantity || 1, part.position || part.id,
        ...edgeThickness, material?.grain || "directional", part.verification || "UNVERIFIED",
        part.source || "параметрична генерація"]);
    }
  }
  const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(";")).join("\r\n");
  downloadFile("furnix-project-parts.csv", `\ufeff${csv}`, "text/csv;charset=utf-8");
};

byId("hardware-csv").textContent = "CSV Hardware BOM";
byId("hardware-csv").onclick = () => hardwareBomPanel.exportHardware();
const hardwareCsvStatus = document.createElement("p");
hardwareCsvStatus.id = "hardware-csv-status";
hardwareCsvStatus.className = "note";
hardwareCsvStatus.setAttribute("role", "status");
byId("hardware-csv").setAttribute("aria-describedby", hardwareCsvStatus.id);
byId("hardware-csv").parentElement.after(hardwareCsvStatus);
const csvDescription = document.createElement("p");
csvDescription.className = "note";
csvDescription.textContent = "Деталі CSV — розміри та матеріали панелей. Hardware BOM — фурнітура. Drill Operations — діагностика обробок, зокрема свердління.";
hardwareCsvStatus.after(csvDescription);
const drillOperationsCsv = document.createElement("button");
drillOperationsCsv.id = "drill-operations-csv";
drillOperationsCsv.textContent = "CSV Drill Operations · діагностика";
drillOperationsCsv.title = "Діагностичний звіт щодо присадки. Не завантажуйте в ЧПК.";
drillOperationsCsv.type = "button";
byId("hardware-csv").parentElement.append(drillOperationsCsv);
drillOperationsCsv.onclick = async () => {
  try {
    if (products.some(product => /^3860-[12]SB$/.test(product.parameters?.construction?.id))) {
      await precisionPanel.ensureSources();
    }
  } catch (error) {
    byId("errors").textContent = error.message;
    return;
  }
  const rows = [["Виріб", "Деталь", "Екземпляр", "№", "Тип", "Сторона", "Прив’язка",
    "X_мм", "Y_мм", "Діаметр_мм", "Глибина_мм", "Примітка", "Джерело", "Статус"]];
  const skipped = [];
  for (const product of products) {
    if (product.type === "cabinet") {
      for (const groove of drawerBottomGrooves(getProductParts(product))) {
        rows.push([product.name, partLabel(groove.partName), "", "", "drawer-bottom-groove", "внутрішня",
          "від нижньої кромки", groove.valid ? 0 : "", groove.valid ? groove.offset : "", "",
          groove.valid ? groove.depth : "", describeGroove(groove), "параметрична генерація", "UNVERIFIED"]);
      }
      const wallShelf = getWallShelfInstallation(product);
      if (wallShelf) {
        for (const [index, op] of wallShelf.operations.entries()) {
          rows.push([product.name, op.partId, op.instance, index + 1, op.type, `${op.face} · ${op.side}`, op.anchor,
            op.x, op.y, op.diameter, op.depth,
            `${op.kind} ${op.article} · U/V/N ${op.local.join(" / ")} · вісь ${op.axis.join(" / ")}` +
              (op.type === "routing" ? ` · ${op.length} × ${op.height} мм · R${op.radius}` : ""),
            `${op.source.document} · ${op.source.version} · ${op.source.locator}`, op.status]);
        }
        skipped.push(...wallShelf.errors.map(reason => `${product.name}: ${reason}`));
      }
      const aventos = getAventosInstallation(product);
      if (aventos) {
        const parts = generatedParts(product);
        for (const [index, op] of aventos.operations.entries()) {
          rows.push([product.name, op.partId, op.instance, index + 1, "drilling", `${op.face} · ${op.side}`,
            parts.find(part => part.id === op.partId)?.aventosRole ? "X від лівої, Y від верхньої крайки" : "X від передньої, Y від верхньої крайки",
            op.x, op.y, op.diameter, op.depth, `${op.kind} ${op.article} · U/V/N ${op.local.join("/")} · вісь ${op.axis.join("/")}`,
            `${op.source.document} · ${op.source.version} · ${op.source.locator}`, op.status]);
        }
        for (const item of aventos.unverified) rows.push([product.name,item.partId,"AVENTOS","","drilling","",
          "X від лівої, Y від верхньої крайки",item.x,item.y,"","",
          `${item.article || ""} · ${item.reason}`,aventos.series?.source?.locator || "",verification.UNVERIFIED]);
        skipped.push(...aventos.errors.map(reason => `${product.name}: ${reason}`));
      }
      if (product.parameters.constructionOptions?.shelfSupports) {
        const shelves = getShelfInstallation(product);
        for (const [index, op] of shelves.operations.entries()) {
          rows.push([product.name, op.partId, op.shelfIds.join(" / "), index + 1, "drilling", `${op.face} · ${op.side}`, op.anchor,
            op.x, op.y, op.diameter, op.depth,
            `${op.kind} ${op.article} · U/V/N ${op.local.join(" / ")} · ${op.reason || "відступи й глибина: параметри проєкту"}`,
            `${op.source.document} · ${op.source.version} · ${op.source.locator}`, op.status]);
        }
        for (const entry of shelves.entries) if (!entry.operations.length) {
          skipped.push(...entry.reasons.map(reason => `${product.name} · ${partLabel(entry.shelf.name)}: ${partLabel(reason)}`));
        }
      }
    }
    if (product.type === "cabinet" && product.parameters?.constructionOptions?.hinges?.article) {
      const installation = getHingeInstallation(product);
      if (installation.reason) skipped.push(`${product.name}: ${installation.reason}`);
      else skipped.push(...hingeProblems(installation, (id) => `${product.name} · ${partLabel(findPartById(getProductParts(product), id)?.name || id)}`));
      installation.operations.forEach((op, index) => {
        rows.push([product.name, op.partId, op.instance, index + 1, "drilling", op.face, op.anchor,
          op.x, op.y, op.diameter, op.depth,
          op.conflict ? `${op.kind} · глибина: ${op.conflict.evidence.map(item =>
            `${item.document} ${item.locator} — ${item.value} мм`).join(" / ")}` : op.discrepancy
            ? `${op.kind} · у ${op.discrepancy.document}, ${op.discrepancy.locator}: ${op.discrepancy.depth} мм` : op.kind,
          `${op.source.document} · ${op.source.version} · ${op.source.locator}`, op.status]);
      });
    }
    if (!/^3860-[12]SB$/.test(product.parameters?.construction?.id)) continue;
    const bom = buildPrecisionBom([product], getProductParts, projectResources.materials, precisionPanel.getMountingSource(product));
    for (const operation of bom.operations) {
      rows.push([product.name, operation.part_id, operation.instance ?? "", operation.number ?? "",
        operation.type, operation.face_source || operation.face || "", operation.anchor_source || "",
        operation.x_mm ?? "", operation.y_mm ?? "", operation.diameter_mm ?? "",
        operation.depth_source_mm ?? operation.depth_mm ?? "", operation.note_source || "",
        operation.sourceVersion || operation.source || "контрольний профіль", operation.status || "UNVERIFIED"]);
    }
    for (const operation of bom.derivedOperations) {
      rows.push([product.name, operation.partId, "", "", operation.type, "", "",
        "", "", "", operation.depth_mm ?? "", operation.basis || "", "виведено з розмірів",
        operation.status || "UNVERIFIED"]);
    }
  }
  const csv = rows.map((row) => row.map((value) =>
    `"${String(value ?? "").replaceAll('"', '""')}"`).join(";")).join("\r\n");
  if (rows.length === 1) {
    byId("errors").textContent = ["Немає операцій свердління та пазування для експорту.", ...skipped].join(" ");
    return;
  }
  byId("errors").textContent = ["CSV присадки та пазів призначений для звірки. Не завантажуйте його в ЧПК.", ...skipped].join(" ");
  downloadFile("furnix-drill-operations.csv", `\ufeff${csv}`, "text/csv;charset=utf-8");
};
const manualHardwareCsv = document.createElement("button");
manualHardwareCsv.id = "manual-hardware-csv";
manualHardwareCsv.textContent = "CSV ручного кріплення";
manualHardwareCsv.type = "button";
byId("hardware-csv").parentElement.append(manualHardwareCsv);
manualHardwareCsv.onclick = () => {
  const rows = [[
    "Виріб", "Група", "Тип", "Модель", "Довжина_мм", "Діаметр_мм", "Ширина_мм", "Висота_мм",
    "Посилання_на_установку", "Деталь_A", "Деталь_B", "Відступ_мм", "Позиція", "Позицій_у_наборі",
  ]];
  for (const product of products) {
    for (const component of product.hardwareComponents || []) {
      const point = component.installationPoint;
      const distribution = point.distribution;
      rows.push([
        product.name,
        component.category,
        component.type,
        component.model,
        component.dimensions.length ?? "",
        component.dimensions.diameter ?? "",
        component.dimensions.width ?? "",
        component.dimensions.height ?? "",
        point.kind === "joint-edge" ? "спільне ребро деталей" : point.reference || point.kind,
        point.partAId || point.partId || "",
        point.partBId || "",
        point.edgeInset ?? "",
        distribution ? distribution.index + 1 : "",
        distribution?.count ?? "",
      ]);
    }
  }
  const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(";")).join("\r\n");
  downloadFile("furnix-hardware-components.csv", `\ufeff${csv}`, "text/csv;charset=utf-8");
};

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let sketchMode = null;
let cornerDrag = null;
const cornerDragControls = document.createElement("div");
cornerDragControls.id = "corner-drag-controls";
cornerDragControls.innerHTML = `
  <button type="button" id="corner-drag-cancel" aria-describedby="corner-drag-status" disabled>Скасувати перетягування</button>
  <span id="corner-drag-status" role="status">Почніть перетягувати кут корпуса.</span>`;
viewport.append(cornerDragControls);
const cornerCancelButton = byId("corner-drag-cancel");
cornerCancelButton.addEventListener("click", () => finishCornerDrag(null, true));
cornerCancelButton.addEventListener("keydown", (event) => {
  if (!cornerDrag || (event.key !== "Enter" && event.key !== " ")) return;
  event.preventDefault();
  finishCornerDrag(null, true);
});

function syncCornerDragControls(message) {
  cornerCancelButton.disabled = !cornerDrag;
  byId("corner-drag-status").textContent = message;
}

const cornerHandles = cabinetCornerSigns.map(signs => {
  const handle = document.createElement("button");
  handle.type = "button";
  handle.className = "resize-corner";
  handle.hidden = true;
  handle.tabIndex = -1;
  handle.title = "Перетягніть кут: ширина та висота. Shift: глибина та висота.";
  handle.setAttribute("aria-label", "Змінити розміри за кут корпуса");
  handle.addEventListener("pointerdown", event => beginCornerDrag(event, handle, signs));
  handle.addEventListener("pointermove", queueCornerResize);
  handle.addEventListener("pointerup", event => finishCornerDrag(event));
  handle.addEventListener("pointercancel", event => finishCornerDrag(event, true));
  handle.addEventListener("lostpointercapture", event => finishCornerDrag(event, true));
  viewport.append(handle);
  return { handle, signs };
});

function projectResizePoint(product, local, width, height) {
  const point = new THREE.Vector3(...cabinetLocalToWorldPoint(product, local)).multiplyScalar(0.001).project(activeCamera);
  return { x: (point.x + 1) * width / 2, y: (1 - point.y) * height / 2, depth: point.z };
}

function positionCornerHandles() {
  const product = selectedProduct();
  // A preview shows a draft, so the handles of the cabinet still in the project are hidden.
  const visible = !countertopPanel.is3d && activeView === "3d" && product?.type === "cabinet" && !sketchMode?.isDrawing() && !wizardSession;
  cornerDragControls.hidden = !visible && !cornerDrag;
  const width = viewport.clientWidth, height = viewport.clientHeight;
  const shown = cornerDrag?.preview && cornerDrag.product === product ? { ...product, ...cornerDrag.preview } : product;
  for (const { handle, signs } of cornerHandles) {
    const point = visible ? projectResizePoint(shown, cabinetCorner(shown.parameters, signs), width, height) : null;
    handle.hidden = !point || point.depth < -1 || point.depth > 1 || point.x < 0 || point.x > width || point.y < 0 || point.y > height;
    if (!handle.hidden) {
      handle.style.left = `${point.x}px`;
      handle.style.top = `${point.y}px`;
    }
  }
}

function beginCornerDrag(event, handle, signs) {
  const product = selectedProduct();
  if (event.button !== 0 || cornerDrag || activeView !== "3d" || product?.type !== "cabinet" || sketchMode?.isDrawing()) return;
  event.preventDefault();
  const before = { parameters: product.parameters, x: product.x, y: product.y, z: product.z };
  const start = cabinetCorner(before.parameters, signs);
  const width = viewport.clientWidth, height = viewport.clientHeight;
  const projected = projectResizePoint(product, start, width, height);
  const screenAxis = axis => {
    const end = [...start];
    end[axis] += 100;
    const point = projectResizePoint(product, end, width, height);
    return [(point.x - projected.x) / 100, (point.y - projected.y) / 100];
  };
  const horizontalAxis = event.shiftKey ? 2 : 0;
  cornerDrag = {
    product, before, signs, handle, horizontalAxis, pointerId: event.pointerId,
    horizontal: screenAxis(horizontalAxis), vertical: screenAxis(1),
    startX: event.clientX, startY: event.clientY, controlsEnabled: controls.enabled,
    frame: null, pending: null,
  };
  handle.setPointerCapture(event.pointerId);
  controls.enabled = false;
  syncCornerDragControls("Відпустіть вказівник над кнопкою або натисніть Enter.");
  cornerCancelButton.focus({ preventScroll: true });
}

function applyCornerResize(drag, event) {
  if (selectedProduct() !== drag.product) return;
  const offset = [event.clientX - drag.startX, event.clientY - drag.startY];
  const [horizontal, vertical] = projectedResizeDelta(offset, drag.horizontal, drag.vertical);
  const delta = [0, vertical, 0];
  delta[drag.horizontalAxis] = horizontal;
  const base = drag.before.parameters;
  const dividers = cabinetDividerCount(base);
  const minimumWidth = Math.max(300, (dividers + 2) * base.thickness + (dividers + 1) * 100);
  const { dimensions, shift } = resizeFromCorner(base, drag.signs, delta, minimumWidth);
  const shown = drag.preview ?? drag.before;
  if (Object.entries(dimensions).every(([key, value]) => shown.parameters[key] === value)) return;
  const [x, y, z] = cabinetLocalToWorldPoint({ ...drag.before, rotationY: drag.product.rotationY }, shift);
  const parameters = { ...base, ...dimensions, x, z };
  if (!validCabinet(parameters) || !validCabinetPlacement({ x, y, z, rotationY: drag.product.rotationY })) return;
  drag.preview = { parameters, x, y, z };
  drawPreview(drag);
}

// Shows a draft cabinet without keeping it in the project: it is put in place only while drawing.
function drawPreview(drag) {
  const { parameters, x, y, z } = drag.product;
  Object.assign(drag.product, drag.preview);
  try {
    drawModel();
  } finally {
    Object.assign(drag.product, { parameters, x, y, z });
  }
}

function queueCornerResize(event) {
  const drag = cornerDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;
  drag.pending = event;
  if (drag.frame !== null) return;
  drag.frame = requestAnimationFrame(() => {
    drag.frame = null;
    applyCornerResize(drag, drag.pending);
  });
}

function finishCornerDrag(event, cancelled = false) {
  const drag = cornerDrag;
  if (!drag || (event && drag.pointerId !== event.pointerId)) return;
  if (event?.type === "pointerup" && cornerCancelButton.contains(document.elementFromPoint(event.clientX, event.clientY))) {
    cancelled = true;
  }
  if (drag.frame !== null) cancelAnimationFrame(drag.frame);
  if (!cancelled) applyCornerResize(drag, event);
  cornerDrag = null;
  syncCornerDragControls(cancelled ? "Зміну розмірів скасовано." : "Почніть перетягувати кут корпуса.");
  controls.enabled = drag.controlsEnabled;
  if (drag.handle.hasPointerCapture(drag.pointerId)) drag.handle.releasePointerCapture(drag.pointerId);
  let refusal = null;
  if (!cancelled && drag.preview) commitEdit((draft) => {
    Object.assign(draft.products.find((item) => item.id === drag.product.id), structuredClone(drag.preview));
  }, (errors) => { refusal = errors; });
  // An accepted drag is one undo step; a cancelled or refused one only redraws the unchanged project.
  if (drag.preview) renderModel();
  if (selectedProduct() === drag.product) {
    syncInputs(drag.product);
    renderTree();
    buildEditor();
  }
  if (refusal) displayGeometryIssues(refusal.map((error) => `Зміну не застосовано. ${error.message}`));
  renderUndoControls();
}

document.addEventListener("keydown", event => {
  if (!cornerDrag || event.key !== "Escape") return;
  event.preventDefault();
  finishCornerDrag(null, true);
});
// A click selects; a drag that turns or pans the camera does not.
let scenePress = null;
renderer.domElement.addEventListener("pointerdown", (event) => {
  scenePress = event.button === 0 && !sketchMode?.isDrawing()
    ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
});
renderer.domElement.addEventListener("pointercancel", () => { scenePress = null; });
renderer.domElement.addEventListener("pointerup", (event) => {
  const press = scenePress;
  scenePress = null;
  if (!press || press.id !== event.pointerId || Math.hypot(event.clientX - press.x, event.clientY - press.y) > 4) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointer, activeCamera);
  selectFromScene(pickSceneSelection(raycaster.intersectObjects(modelGroup.children, false)));
});

// The nearest visible object of a product. Layers hidden by X-Ray and overlays without an owner are skipped.
function pickSceneSelection(hits) {
  return hits.find((item) => item.object.visible !== false && item.object.userData.selection)?.object.userData.selection ?? null;
}

// While a draft is previewed the scene shows objects the project does not have, so clicks are ignored.
function selectFromScene(selection) {
  if (!selection || (typeof wizardSession !== "undefined" && wizardSession)) return false;
  if (!products.some((product) => product.id === selection.productId)) return false;
  selectItem(selection.productId, selection.partId ?? null, selection.connectionId ?? null);
  if (typeof rightSidebar !== "undefined" && rightSidebar.classList.contains("is-hidden")) {
    menuBar.querySelector('[data-panel="right"]').click();
  }
  // The tree is brought forward without changing which side panels are shown.
  if (typeof workspaceNavigation !== "undefined") workspaceNavigation.select("project", false);
  byId("assembly-tree").querySelector?.(".assembly-node.selected")?.scrollIntoView({ block: "nearest" });
  return true;
}

function resize() {
  const width = Math.max(1, viewport.clientWidth);
  const height = Math.max(1, viewport.clientHeight);
  renderer.setSize(width, height);
  camera.aspect = countertopCamera.aspect = width / height;
  camera.updateProjectionMatrix();
  countertopCamera.updateProjectionMatrix();
  fitOrthoCamera();
}
new ResizeObserver(resize).observe(viewport);
function animate() {
  if (countertopPanel.is3d) {
    countertopControls.update();
    renderer.render(countertopScene, countertopCamera);
  } else {
    controls.update();
    renderer.render(scene, activeCamera);
  }
  positionCornerHandles();
  requestAnimationFrame(animate);
}

let cutPlanResult = [];
let cutPlanSignature = "";
byId("resource-save").addEventListener("click", () => {
  try {
    const resources = readResourceForm();
    const collision = readCollisionForm();
    editResources((draft) => Object.assign(draft, {
      cutSettings: resources.cutSettings, materials: resources.materials, remnants: resources.remnants,
      collisionSettings: collision.collisionSettings, environmentZones: collision.environmentZones,
    }));
    refreshMaterialSelects();
    buildEditor();
    renderModel();
    byId("resource-status").className = "note";
    byId("resource-status").textContent = "Параметри матеріалів, розкрою, руху та сервісних зон збережені в проєкті. JSON-знімок створюється кнопкою «Зберегти JSON».";
  } catch (error) {
    byId("resource-status").className = "error";
    byId("resource-status").textContent = error.message;
  }
});
byId("material-catalog").addEventListener("click", (event) => {
  const status = byId("resource-status");
  const remove = event.target.closest("[data-material-remove]");
  if (remove) {
    const code = remove.dataset.materialRemove;
    remove.closest("tr").remove();
    status.className = "note";
    status.textContent = `Матеріал «${code}» прибраний із таблиці. Натисніть «Зберегти ресурси та налаштування», щоб видалити його з каталогу; матеріал, який використовується в проєкті, видалити не можна.`;
    return;
  }
  if (event.target.id !== "material-add-button") return;
  try {
    const value = (id) => byId(id).value;
    const material = newCatalogMaterial({
      code: value("material-new-code"),
      name: value("material-new-name"),
      thickness: value("material-new-thickness").trim(),
      sheetWidth: value("material-new-sheet-width").trim(),
      sheetLength: value("material-new-sheet-length").trim(),
      grain: value("material-new-grain"),
      color: value("material-new-color"),
    }, [...byId("material-catalog").querySelectorAll("tbody tr")].map((row) => row.dataset.material));
    const body = byId("material-catalog").querySelector("tbody");
    body.insertAdjacentHTML("beforeend", materialRowHtml(material));
    setMaterialRowSelects(body.lastElementChild, material);
    for (const id of ["material-new-code", "material-new-name", "material-new-thickness", "material-new-sheet-width", "material-new-sheet-length"]) {
      byId(id).value = "";
    }
    status.className = "note";
    status.textContent = `Матеріал «${material.name}» (${material.code}) доданий у таблицю. Натисніть «Зберегти ресурси та налаштування» — після цього він з’явиться в списку матеріалів корпуса.`;
  } catch (error) {
    status.className = "error";
    status.textContent = error.message;
  }
});
document.querySelectorAll("[data-collision-setting]").forEach((input) => {
  input.addEventListener("change", () => {
    try {
      const collision = readCollisionForm();
      editResources((resources) => Object.assign(resources, {
        collisionSettings: collision.collisionSettings, environmentZones: collision.environmentZones,
      }));
      renderModel();
    } catch (error) {
      byId("collision-report").className = "error";
      byId("collision-report").textContent = error.message;
    }
  });
});
byId("environment-zone-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const zone = {
    id: `zone-${Date.now()}-${++serial}`,
    name: String(values.get("name") || "").trim(),
    type: String(values.get("type") || ""),
    x: Number(values.get("x")),
    y: Number(values.get("y")),
    z: Number(values.get("z")),
    width: Number(values.get("width")),
    height: Number(values.get("height")),
    depth: Number(values.get("depth")),
  };
  if (!validEnvironmentZone(zone)) {
    byId("collision-report").className = "error";
    byId("collision-report").textContent = "Перевірте назву, тип, координати та додатні розміри зони (до 100 000 мм).";
    return;
  }
  if (projectResources.environmentZones.length >= 200) {
    byId("collision-report").className = "error";
    byId("collision-report").textContent = "У проєкті дозволено не більше 200 об’ємних зон.";
    return;
  }
  if (!commitEdit((draft) => { draft.resources.environmentZones.push(zone); })) return;
  form.reset();
  renderCollisionControls();
  renderModel();
});
byId("environment-zone-list").addEventListener("click", (event) => {
  const remove = event.target.closest("[data-remove-zone]");
  if (!remove) return;
  if (!commitEdit((draft) => {
    draft.resources.environmentZones = draft.resources.environmentZones.filter((zone) => zone.id !== remove.dataset.removeZone);
  })) return;
  renderCollisionControls();
  renderModel();
});
byId("collision-check").addEventListener("click", () => {
  try {
    const collision = readCollisionForm();
    editResources((resources) => Object.assign(resources, {
      collisionSettings: collision.collisionSettings, environmentZones: collision.environmentZones,
    }));
    renderModel();
  } catch (error) {
    byId("collision-report").className = "error";
    byId("collision-report").textContent = error.message;
  }
});
byId("assembly-operation-form").elements.namedItem("productId").addEventListener("change", (event) => {
  const target = byId("assembly-operation-form").elements.namedItem("targetPartId");
  addSelectOptions(target, operationPartOptions(event.target.value), "");
});
byId("assembly-operation-form").addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    addAssemblyPlanOperation(operationFromForm(event.currentTarget, `operation-${Date.now()}-${++serial}`));
    event.currentTarget.elements.namedItem("name").value = "";
    event.currentTarget.elements.namedItem("dependsOn").selectedIndex = -1;
    renderModel();
  } catch (error) {
    showAssemblyPlanError(error.message);
  }
});
byId("assembly-plan-generate").addEventListener("click", () => {
  try {
    if (projectResources.assemblyPlan.operations.length &&
        !window.confirm("Замінити поточний граф операцій чорновим планом?")) return;
    generateDraftAssemblyPlan();
    renderModel();
  } catch (error) {
    showAssemblyPlanError(error.message);
  }
});
byId("assembly-plan-operations").addEventListener("click", (event) => {
  const save = event.target.closest("[data-save-operation]");
  const remove = event.target.closest("[data-remove-operation]");
  try {
    if (save) {
      const card = save.closest(".assembly-operation");
      const updated = operationFromForm(card, save.dataset.saveOperation);
      if (!validAssemblyOperation(updated) || !operationTarget(updated)) {
        throw new Error("Перевірте параметри операції та вибрану деталь.");
      }
      const operations = projectResources.assemblyPlan.operations.map((operation) =>
        operation.id === updated.id ? { ...operation, ...updated } : operation);
      const nextPlan = { operations };
      if (!validAssemblyPlan(nextPlan)) {
        throw new Error("Операція містить повторювані або неприпустимі залежності.");
      }
      let map = new Map();
      commitEdit((draft) => {
        draft.resources.assemblyPlan = structuredClone(nextPlan);
        draft.diagnostics = draft.diagnostics.filter((item) => item.operationId !== updated.id);
        map = bindInDraft(draft, updated);
      }, refuseByThrowing);
      followPanelKeys(map);
      renderTree();
      renderModel();
    } else if (remove) {
      const removedId = remove.dataset.removeOperation;
      commitEdit((draft) => {
        draft.resources.assemblyPlan.operations = draft.resources.assemblyPlan.operations
          .filter((operation) => operation.id !== removedId)
          .map((operation) => ({
            ...operation,
            dependsOn: operation.dependsOn.filter((dependencyId) => dependencyId !== removedId),
          }));
      }, refuseByThrowing);
      renderModel();
    }
  } catch (error) {
    showAssemblyPlanError(error.message);
  }
});
byId("assembly-plan-operations").addEventListener("change", (event) => {
  if (event.target.name !== "productId") return;
  const card = event.target.closest(".assembly-operation");
  const partSelect = card?.elements.namedItem("targetPartId");
  if (partSelect) addSelectOptions(partSelect, operationPartOptions(event.target.value), "");
});
byId("assembly-plan-check").addEventListener("click", () => {
  latestAssemblyAnalysis = analyzeAssemblyPlan();
  renderAssemblyPlan();
  renderModel();
});
byId("assembly-change-options").addEventListener("click", (event) => {
  const apply = event.target.closest("[data-apply-construction-change]");
  if (!apply) return;
  try {
    applyConstructionChange(Number(apply.dataset.applyConstructionChange));
  } catch (error) {
    showAssemblyPlanError(error.message);
  }
});
byId("assembly-plan").addEventListener("toggle", () => {
  if (byId("assembly-plan").open) renderModel();
});
byId("resource-optimize").addEventListener("click", () => {
  try {
    cutPlanResult = optimizeCutPlan();
    byId("resource-form").elements.namedItem("remnants").value = projectResources.remnants
      .map((item) => `${item.material},${item.thickness},${item.width},${item.length}`).join("\n");
    cutPlanSignature = currentCutSignature();
    byId("resource-status").className = "note";
  } catch (error) {
    cutPlanSignature = "";
    byId("resource-status").className = "error";
    byId("resource-status").textContent = error.message;
  }
});
byId("estimate-create").addEventListener("click", () => {
  const status = byId("estimate-status");
  try {
    let removalNote = "";
    const estimate = makeEstimate((removed) => {
      const versions = removed.map((item) => `v${item.revision}`).join(", ");
      if (confirm(estimateRemovalMessage(removed))) {
        const file = estimateArchiveFile(removed);
        downloadFile(file.name, file.data, "application/json");
        removalNote = ` Видалено з історії: ${versions}; скачано файлом ${file.name}.`;
      } else {
        removalNote = ` Видалено з історії без скачування: ${versions}.`;
      }
    });
    renderEstimateHistory();
    status.className = "note";
    status.textContent = `Додано версію ${estimate.revision} (${estimate.status === "materials-priced"
      ? "оцінені лише листові матеріали за вказаними вручну цінами"
      : "оцінка неповна; перевірте ціни та винятки"}).${removalNote} Це не повний розрахунок замовлення ВІЯР. Збережіть проєкт JSON, щоб записати історію кошторисів на диск.`;
  } catch (error) {
    status.className = "error";
    status.textContent = error.message;
  }
});
function runEstimateArchive(ids) {
  const status = byId("estimate-status");
  try {
    const result = archiveEstimates(ids, byId("estimate-archive-remove").checked);
    renderEstimateHistory();
    status.className = "note";
    status.textContent = result || "Архівування скасовано, кошториси не змінилися.";
  } catch (error) {
    status.className = "error";
    status.textContent = error.message;
  }
}
byId("estimate-select-all").addEventListener("click", () => {
  for (const estimate of projectResources.estimates) selectedEstimateIds.add(estimate.id);
  renderEstimateHistory();
});
byId("estimate-select-none").addEventListener("click", () => {
  selectedEstimateIds.clear();
  renderEstimateHistory();
});
byId("estimate-archive-selected").addEventListener("click", () => runEstimateArchive([...selectedEstimateIds]));
byId("estimate-history").addEventListener("change", (event) => {
  const box = event.target.closest("[data-select-estimate]");
  if (!box) return;
  if (box.checked) selectedEstimateIds.add(box.dataset.selectEstimate);
  else selectedEstimateIds.delete(box.dataset.selectEstimate);
  renderEstimateHistory();
});
byId("estimate-history").addEventListener("click", (event) => {
  const archive = event.target.closest("[data-archive-estimate]");
  if (archive) {
    runEstimateArchive([archive.dataset.archiveEstimate]);
    return;
  }
  const button = event.target.closest("[data-export-estimate]");
  if (!button) return;
  const estimate = projectResources.estimates.find((item) => item.id === button.dataset.exportEstimate);
  if (!estimate) {
    byId("estimate-status").className = "error";
    byId("estimate-status").textContent = "Вибрана версія кошторису не знайдена.";
    return;
  }
  const file = estimateFile(estimate);
  downloadFile(file.name, file.data, "application/json");
});
byId("resource-cut-csv").addEventListener("click", () => {
  if (!cutPlanResult.length || !cutPlanSignature) {
    byId("resource-status").className = "error";
    byId("resource-status").textContent = "Спочатку розрахуйте розкрій.";
    return;
  }
  try {
    if (cutPlanSignature !== currentCutSignature()) {
      cutPlanSignature = "";
      throw new Error("Склад проєкту або налаштування змінилися. Перерахуйте розкрій перед експортом.");
    }
  } catch (error) {
    byId("resource-status").className = "error";
    byId("resource-status").textContent = error.message;
    return;
  }
  const rows = [["Джерело", "Тип", "Матеріал", "Товщина_мм", "Лист_ширина_мм", "Лист_довжина_мм", "Виріб", "Деталь", "X_мм", "Y_мм", "Ширина_мм", "Довжина_мм", "Поворот"]];
  for (const sheet of cutPlanResult) {
    for (const placement of sheet.placements) {
      rows.push([
        sheet.id, sheet.kind, sheet.material, sheet.thickness, sheet.width, sheet.length,
        placement.product, placement.part, placement.x, placement.y, placement.width,
        placement.length, placement.rotated ? "так" : "ні",
      ]);
    }
  }
  downloadFile("furnix-cut-plan.csv", csvText(rows), "text/csv;charset=utf-8");
});
byId("resource-restore").addEventListener("click", () => {
  const revision = Number(byId("resource-form").elements.namedItem("revision").value);
  const snapshot = projectResources.history.find((item) => item.revision === revision);
  if (!snapshot || !validVersionSnapshot(snapshot)) {
    byId("resource-status").className = "error";
    byId("resource-status").textContent = "Вибрана редакція відсутня або пошкоджена.";
    return;
  }
  const restored = commitEdit((draft) => {
    draft.products = structuredClone(snapshot.products).map((product) => ({
      ...product,
      y: product.y ?? 0,
      rotationY: product.rotationY ?? 0,
    }));
    const saved = structuredClone(snapshot.resources);
    Object.assign(draft.resources, {
      cutSettings: saved.cutSettings,
      collisionSettings: saved.collisionSettings || defaultCollisionSettings(),
      environmentZones: saved.environmentZones || [],
      assemblyPlan: saved.assemblyPlan || defaultAssemblyPlan(),
      materials: withRequiredMaterials(saved.materials, defaultMaterialCatalog()),
      remnants: saved.remnants,
      supplierProfile: saved.supplierProfile || defaultSupplierProfile(),
      liftCalculations: saved.liftCalculations || [],
      liftSpecificationItems: saved.liftSpecificationItems || [],
      drawerSelections: saved.drawerSelections || [],
    });
    draft.diagnostics = [];
    draft.countertop = snapshot.countertop ?? null;
    draft.settings = structuredClone(snapshot.settings);
  }, (errors) => {
    byId("resource-status").className = "error";
    byId("resource-status").textContent = `Редакція не відновлена. ${errors.map((error) => error.message).join(" ")}`;
  });
  if (!restored) return;
  projectResources.revision = Math.max(projectResources.revision, revision);
  const numericIds = products.flatMap((product) => [
    product.id, ...product.customParts.map((part) => part.id),
    ...product.connections.map((connection) => connection.id),
    ...product.hardwareComponents.map((component) => component.id),
  ]).map((id) => Number(id.match(/^[a-z]+-(\d+)$/)?.[1]) || 0);
  serial = Math.max(serial, ...numericIds);
  selected = { productId: products[0]?.id ?? null, partId: null, connectionId: null, hardwareComponentId: null };
  cutPlanResult = [];
  cutPlanSignature = "";
  byId("resource-cut").replaceChildren();
  renderResourceControls();
  liftControls.refreshStorage();
  syncInputs(selectedProduct());
  renderTree();
  buildEditor();
  renderModel();
  frameAssembly();
  byId("resource-status").className = "note";
  byId("resource-status").textContent = `Відновлено редакцію ${revision}. Проєкт можна редагувати та зберегти новою редакцією.`;
});

// Sketch preview lives outside modelGroup, which is rebuilt on every render.
const sketchGroup = new THREE.Group();
scene.add(sketchGroup);
const sketchPreviewStyles = {
  opening: { color: 0x7ad8ff, opacity: 0.14 },
  selected: { color: 0xffcc66, opacity: 0.22 },
  panel: { color: 0x35c9ff, opacity: 0.55 },
  hoverPanel: { color: 0x7ad8ff, opacity: 0.45 },
  selectedPanel: { color: 0xffcc66, opacity: 0.7 },
};
function showSketchPreview(product, boxes) {
  disposeGroup(sketchGroup);
  if (!product) return;
  const p = product.parameters;
  for (const box of boxes) {
    const style = sketchPreviewStyles[box.kind];
    // Openings are drawn as a thin plate just in front of the cabinet, panels through the full depth.
    const flat = box.kind === "opening" || box.kind === "selected";
    const local = {
      size: [box.x1 - box.x0, box.y1 - box.y0, flat ? 1 : p.depth],
      center: [(box.x0 + box.x1) / 2 - p.width / 2, (box.y0 + box.y1) / 2, flat ? p.depth / 2 + 2 : 0],
    };
    const world = transformCabinetBox(local, product);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(...world.size.map((value) => Math.max(value, 1) / 1000)),
      new THREE.MeshBasicMaterial({ color: style.color, transparent: true, opacity: style.opacity, depthWrite: false, depthTest: !flat }),
    );
    mesh.position.set(...world.center.map((value) => value / 1000));
    mesh.renderOrder = 2;
    sketchGroup.add(mesh);
  }
}
// Pointer → cabinet mm (X from the left side, Y from the floor) on the plane of the cabinet front.
function pointerToCabinet(event, product) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointer, activeCamera);
  const frontZ = cabinetLocalToWorldPoint(product, [0, 0, product.parameters.depth / 2])[2] / 1000;
  const hit = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -frontZ), new THREE.Vector3());
  if (!hit) return null;
  const local = cabinetWorldToLocalPoint(product, hit.toArray().map((value) => value * 1000));
  return { x: local[0] + product.parameters.width / 2, y: local[1] };
}
function sketchMmPerPixel() {
  const width = Math.max(1, renderer.domElement.clientWidth);
  return activeCamera === orthoCamera ? (orthoCamera.right - orthoCamera.left) / orthoCamera.zoom / width * 1000 : 2;
}
const sketchHost = document.createElement("div");
byId("assembly-editor").before(sketchHost);
function applySketchLayout(product, layout, movedShelf) {
  let newShelfId;
  commitEdit((draft) => {
    const target = draft.products.find((item) => item.id === product.id);
    target.parameters = { ...target.parameters, layout };
    if (movedShelf?.setup) {
      activateInDraft(target, draft);
      reconcilePanels(target);
      newShelfId = panelIdForName(target.parameters.panelIdentity, movedShelf.name, target.parameters.layout);
      if (!newShelfId) throw new Error("Не вдалося визначити нову полицю в ескізі.");
      setShelfSupportSetup(target, newShelfId, movedShelf.setup);
    } else if (movedShelf && target.overrides[movedShelf.partId]) target.overrides[movedShelf.partId].y = movedShelf.y;
  }, refuseByThrowing);
  if (newShelfId) {
    selectItem(product.id, newShelfId);
    return;
  }
  renderTree();
  buildEditor();
  renderModel();
}
sketchMode = mountSketchMode(sketchHost, {
  canvas: renderer.domElement,
  selectedCabinet: () => {
    const product = selectedProduct();
    return product?.type === "cabinet" ? product : null;
  },
  createCabinet: (size) => {
    const sketches = products.filter((product) => product.parameters?.layout).length;
    return addCabinet({
      ...readForm(), ...size, name: `Ескіз ${sketches + 1}`,
      shelves: 0, divider: false, doors: 0, drawers: 0, layout: newLayout(),
    });
  },
  // A refusal is thrown so the sketch mode reports it instead of a success message.
  applyLayout: applySketchLayout,
  setView,
  pointerToCabinet,
  mmPerPixel: sketchMmPerPixel,
  showPreview: showSketchPreview,
  formDefaults: () => ({ width: byId("width").value, height: byId("height").value, depth: byId("depth").value }),
  resizeCabinet: (product, size) => {
    const next = { ...product.parameters, ...size };
    if (!validCabinet(next) || !editProduct(product.id, (target) => { target.parameters = next; })) return false;
    syncInputs(product);
    renderTree();
    buildEditor();
    renderModel();
    setView("front", product);
    return true;
  },
  voiceHelpers: { number: voiceNumber, toMm: voiceUnitToMillimeters, errorText: voiceRecognitionErrorText },
  speechAllowed: () => !!byId("voice-speech-consent")?.checked,
});

menuBar.addEventListener("click", (event) => {
  const view = event.target.closest("button[data-view]");
  if (!view) return;
  closeCalculatorPanels();
  setView(view.dataset.view);
  byId("view-menu-summary").focus();
});
byId("undo").onclick = () => stepUndoHistory(-1);
byId("redo").onclick = () => stepUndoHistory(1);
document.addEventListener("keydown", (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
  // Text fields keep their own undo; event.code works in any keyboard layout.
  if (event.target.closest?.("input, textarea, select, [contenteditable]")) return;
  const redo = event.code === "KeyY" || (event.code === "KeyZ" && event.shiftKey);
  if (event.code !== "KeyZ" && !redo) return;
  event.preventDefault();
  stepUndoHistory(redo ? 1 : -1);
});

const initialProduct = newCabinet(readForm());
products.push(initialProduct);
selected.productId = initialProduct.id;
renderResourceControls();
syncInputs(initialProduct);
renderTree();
buildEditor();
renderModel();
projectResources.sheetSettings = readSheetSettings();
undoHistory.reset();
renderUndoControls();
frameAssembly();
resize();
animate();
