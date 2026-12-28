/*
 * Deterministic text-command library.
 * It parses an already supplied string and never mutates a Furnix project.
 */

export const COMMAND_SCHEMA_VERSION = '1.0.0';

export const INTENTS = Object.freeze([
  'create_product', 'set_product_type', 'set_dimension', 'add_part',
  'remove_part', 'set_material', 'set_thickness', 'add_lighting',
  'set_mounting', 'show_specification', 'show_conflicts', 'add_hardware', 'trim_panel',
  'set_edge',
]);

export const PARAMETERS = Object.freeze([
  'product_type', 'width', 'height', 'depth', 'wall_width', 'part_width',
  'part_height', 'part_thickness', 'quantity', 'material', 'edge_process',
  'lighting_type', 'lighting_length', 'color_temperature', 'mounting_type',
  'panel_type', 'assembly_unit', 'decor', 'panel_thickness', 'metal_part',
  'mounting_rail', 'mounting_hardware', 'hole_diameter', 'hole_depth', 'cutout_type',
  'site_trim',
]);

const SOURCES = Object.freeze({
  template: 'reports/hall-mirror-library-analysis.md#сопоставление-с-текущими-структурами-furnix',
  cad: 'reports/hall-mirror-cad-validation.md#подтверждённые-данные',
  materials: 'reports/hall-mirror-library-analysis.md#материалы-и-кромки',
  lighting: 'reports/hall-mirror-library-analysis.md#крепёж-и-покупные-изделия',
  restrictions: 'reports/hall-mirror-cad-validation.md#правила-которые-можно-добавить-в-библиотеку-furnix',
  girl_spec: 'reports/3916.52-command-library-extension.md#provenance',
  girl_cut: 'reports/3916.52-command-library-extension.md#provenance',
  girl_cad: 'reports/3916.52-command-library-extension.md#provenance',
  girl_assembly: 'reports/3916.52-command-library-extension.md#provenance',
  girl_hardware: 'reports/3916.52-command-library-extension.md#provenance',
  wall_panel: 'reports/3916.53-command-library-extension.md#provenance',
  bathroom_cabinet: 'reports/3916.62-command-library-extension.md#provenance',
  dining_panel: 'reports/3916.68-96-command-library-extension.md#provenance',
});

export const PRODUCT_TYPES = Object.freeze({
  wall_mirror: {
    canonical: 'wall_mirror',
    synonyms: ['wall_mirror', 'wall mirror', 'hall mirror', 'настенное зеркало', 'настенное зеркальное панно', 'зеркальный комплект'],
    source: SOURCES.template,
  },
  girl_room_corner: {
    canonical: 'girl_room_corner',
    synonyms: ['girl_room_corner', "girl's room corner", 'girl room corner', '\u0443\u0433\u043e\u043b\u043e\u043a \u043a\u043e\u043c\u043d\u0430\u0442\u044b \u0434\u0435\u0432\u043e\u0447\u043a\u0438', '\u0443\u0433\u043e\u043b\u043a\u0430 \u043a\u043e\u043c\u043d\u0430\u0442\u044b \u0434\u0435\u0432\u043e\u0447\u043a\u0438', '\u0443\u0433\u043e\u043b \u043a\u043e\u043c\u043d\u0430\u0442\u044b \u0434\u0435\u0432\u043e\u0447\u043a\u0438', '\u0434\u0435\u0432\u0438\u0447\u044c\u044f \u043a\u043e\u043c\u043d\u0430\u0442\u0430'],
    source: 'reports/3916.52-command-library-extension.md#provenance',
    provenance: { file: '3916.52_Спецификация материалов.pdf', page: 1, locator: "Изделие Girl's Room Corner, Идент. 3916.52" },
  },
  // Listed before wall_panel_system: "стеновые панели для столовой" names this product.
  dining_panel: {
    canonical: 'dining_panel',
    synonyms: ['dining_panel', 'dining panel', 'dining panels', 'панель для столовой', 'панели для столовой', 'панелей для столовой', 'панелям для столовой', 'панель в столовую', 'панели в столовую', 'панель в столовой', 'панели в столовой', 'стеновая панель для столовой', 'стеновую панель для столовой', 'стеновые панели для столовой', 'стеновых панелей для столовой'],
    default_parameters: { height: 3613 },
    source: SOURCES.dining_panel,
    provenance: { file: 'DINING PANEL в2.pdf', page: 6, locator: 'DINING PANEL, высота 3613 = 2540 + 1073 (поз. 2.1-41 и 2.2-47)' },
  },
  wall_panel_system: {
    canonical: 'wall_panel_system',
    synonyms: ['wall_panel_system', 'wall panel system', 'cabinet panels', 'система стеновых панелей', 'систему стеновых панелей', 'системы стеновых панелей', 'системе стеновых панелей', 'комплект стеновых панелей', 'стеновые панели'],
    source: SOURCES.wall_panel,
    provenance: { file: '3916.53_Спецификация материалов.pdf', page: 1, locator: 'Изделие Cabinet panels, Идент. 3916.53', xpath: "/project/good[@typeId='product'][@name='Cabinet panels'][@code='3916.53']" },
  },
  bathroom_cabinet: {
    canonical: 'bathroom_cabinet',
    synonyms: ['bathroom_cabinet', 'bathroom cabinet', 'шкаф для ванной', 'шкафа для ванной', 'шкафу для ванной', 'шкафом для ванной', 'шкаф в ванную', 'шкаф в ванной'],
    default_parameters: { width: 1063, height: 1499, depth: 209 },
    source: SOURCES.bathroom_cabinet,
    provenance: { file: '3916.62_Сборочные чертежи.pdf', page: 1, locator: "GIRL'S ROOM BATHROOM CABINET, 3916.62, размеры 1063 / 1499 / 209" },
  },
});

const BATHROOM_DETAIL = Object.freeze({ file: '3916.62_Деталировка на модель.xlsx', sheet: '3916.62_Деталировка на модель' });

function bathroomMaterial(canonical, thickness, decor, finish, row) {
  return {
    canonical, synonyms: [], thickness, decor, finish,
    product_types: ['bathroom_cabinet'], source: SOURCES.bathroom_cabinet, provenance: { ...BATHROOM_DETAIL, row },
  };
}

const DINING_DETAIL = Object.freeze({ file: '3916.68,96_Деталировка на модель.xlsx', sheet: '3916.68,96_Деталировка на модел' });

function diningMaterial(canonical, thickness, finish, row, decor = null) {
  return { canonical, synonyms: [], thickness, finish, ...(decor ? { decor } : {}), product_types: ['dining_panel'], source: SOURCES.dining_panel, provenance: { ...DINING_DETAIL, row } };
}

/* synonyms are specific to the project; product_synonyms are used only when the product is named. */
function diningPart(canonical, synonyms, productSynonyms, row, extra = {}) {
  return { canonical, synonyms, product_synonyms: productSynonyms, product_types: ['dining_panel'], ...extra, source: SOURCES.dining_panel, provenance: { ...DINING_DETAIL, row } };
}

const WALL_PANEL_DECOR = 'WOOD 8пр. 4-1';
const WALL_PANEL_DETAIL = Object.freeze({ file: '3916.53_Деталировка на модель.xlsx', sheet: '3916.53_Деталировка на модель' });
const WALL_PANEL_XML = '3916.53 Гіб лаб шпон+МДФ.project.xml';

function wallPanelMaterial(canonical, thickness, finish, row, sheetId) {
  const veneer = finish === 'veneer_one_side';
  return {
    canonical,
    synonyms: veneer
      ? [`mdf ${thickness} шпонированный ${WALL_PANEL_DECOR}`, `мдф ${thickness} мм, шпонир., односторонн., ${WALL_PANEL_DECOR}`]
      : [`mdf ${thickness} шлифованный`, `мдф ${thickness}мм шлифованный`],
    thickness,
    finish,
    ...(veneer ? { decor: WALL_PANEL_DECOR, decor_reference: 'по утв. образцу к заказу № 3916.11' } : {}),
    product_types: ['wall_panel_system'],
    source: SOURCES.wall_panel,
    provenance: { ...WALL_PANEL_DETAIL, row, xml: WALL_PANEL_XML, xpath: `/project/good[@typeId='sheet'][@id='${sheetId}']` },
  };
}

export const MATERIALS = Object.freeze({
  mirror_4mm: { canonical: 'mirror_4mm', synonyms: ['зеркало', 'mirror', 'серебряное зеркало'], thickness: 4, source: SOURCES.materials },
  mdf_16: { canonical: 'mdf_16', synonyms: ['mdf 16', 'мдф 16', 'мдф 16 мм'], thickness: 16, source: SOURCES.materials },
  mdf_19: { canonical: 'mdf_19', synonyms: ['mdf 19', 'мдф 19', 'мдф 19 мм'], thickness: 19, source: SOURCES.materials },
  mdf_22_ral3015: { canonical: 'mdf_22_ral3015', synonyms: ['mdf 22', '\u043c\u0434\u0444 22', '\u043c\u0434\u0444 22 \u043c\u043c', 'ral 3015 22'], thickness: 22, decor: 'RAL 3015', source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Спецификация раскроя на модель.xlsx', sheet: '3916.52_Деталировка на модель', row: 'МДФ 22 мм, RAL 3015' } },
  mdf_19_ral3015: { canonical: 'mdf_19_ral3015', synonyms: ['mdf 19 ral 3015', '\u043c\u0434\u0444 19 ral 3015', 'ral 3015'], thickness: 19, decor: 'RAL 3015', source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Спецификация раскроя на модель.xlsx', sheet: '3916.52_Деталировка на модель', row: 'МДФ 19 мм, RAL 3015' } },
  mdf_19_wallpaper_primer: { canonical: 'mdf_19_wallpaper_primer', synonyms: ['\u0433\u0440\u0443\u043d\u0442 \u043f\u043e\u0434 \u043f\u043e\u043a\u043b\u0435\u0439\u043a\u0443 \u043e\u0431\u043e\u044f\u043c\u0438', 'mdf 19 primer'], thickness: 19, finish: 'primer_for_wallpaper', source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Спецификация раскроя на модель.xlsx', sheet: '3916.52_Деталировка на модель', row: 'МДФ 19 мм, ГРУНТ под поклейку обоями' } },
  lmdf_16_korosten: { canonical: 'lmdf_16_korosten', synonyms: ['\u043b\u043c\u0434\u0444 16', '\u043a\u043e\u0440\u043e\u0441\u0442\u0435\u043d\u044c 16', '\u043b\u0430\u043c \u043c\u0434\u0444 \u043a\u043e\u0440\u043e\u0441\u0442\u0435\u043d\u044c'], thickness: 16, decor: 'Коростень', source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Чертежи на дополнительные обработки.pdf', page: 1, locator: 'Шаблон_1/Шаблон_2' } },
  steel_s235jr_2mm: { canonical: 'steel_s235jr_2mm', synonyms: ['\u0441\u0442\u0430\u043b\u044c 1.0037', 's235jr', '\u0441\u0442\u0430\u043b\u044c \u043b\u0438\u0441\u0442\u043e\u0432\u0430\u044f 2 \u043c\u043c'], thickness: 2, source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Монтажная шина.pdf', page: 1, locator: 'Материал 1.0037 (S235JR), толщина 2 мм' } },
  neon_8x4_24v_3000k: { canonical: 'neon_8x4_24v_3000k', synonyms: ['neon 8x4', 'led neon 8x4', '\u043d\u0435\u043e\u043d-\u043b\u0435\u043d\u0442\u0430 8x4'], thickness: 4, source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Спецификация раскроя на модель.xlsx', sheet: '3916.52_Деталировка на модель', row: 'Neon-лента SMD 2835, 10W, 24V, IP20, 3000К' } },
  mdf_20_veneer_wood_8_4_1: wallPanelMaterial('mdf_20_veneer_wood_8_4_1', 20, 'veneer_one_side', 'A6', 5),
  mdf_10_sanded: wallPanelMaterial('mdf_10_sanded', 10, 'sanded', 'A27', 7),
  mdf_5_sanded: wallPanelMaterial('mdf_5_sanded', 5, 'sanded', 'A37', 11),
  mdf_4_veneer_wood_8_4_1: wallPanelMaterial('mdf_4_veneer_wood_8_4_1', 4, 'veneer_one_side', 'A50', 3),
  mdf_3_sanded: wallPanelMaterial('mdf_3_sanded', 3, 'sanded', 'A44', 9),
  ldsp_18_egger_w1100_st9: { ...bathroomMaterial('ldsp_18_egger_w1100_st9', 18, 'Egger W1100 ST9', 'laminated', 'A6'), article: '34022' },
  mdf_10_painted_ral3015: bathroomMaterial('mdf_10_painted_ral3015', 10, 'RAL 3015', 'painted_two_sides', 'A29'),
  mdf_16_painted_ral3015: bathroomMaterial('mdf_16_painted_ral3015', 16, 'RAL 3015', 'painted_two_sides', 'A18'),
  mdf_19_painted_ral3015: bathroomMaterial('mdf_19_painted_ral3015', 19, 'RAL 3015', 'painted_two_sides', 'A23'),
  mdf_19_sanded: diningMaterial('mdf_19_sanded', 19, 'sanded', 'A16'),
  mdf_19_painted_ral0808005: diningMaterial('mdf_19_painted_ral0808005', 19, 'painted_matt_one_side', 'A58', 'RAL 080-80-05'),
  mdf_30_painted_ral0808005: diningMaterial('mdf_30_painted_ral0808005', 30, 'painted_matt_one_side', 'A81', 'RAL 080-80-05'),
});

/** Edge bands of project 3916.62. length is the metres listed in the specification. */
export const EDGES = Object.freeze({
  abs_w1100_st9_23x04: { canonical: 'abs_w1100_st9_23x04', article: '120970', thickness: 0.4, width: 23, decor: 'Egger W1100 ST9', length_m: 10.342, product_types: ['bathroom_cabinet'], source: SOURCES.bathroom_cabinet, provenance: { ...BATHROOM_DETAIL, row: 'A15', order_file: '3916.62_VIYARPRO_БК КАБІНЕТС ТОВ_2026-05-12.xlsx', order_row: 4 } },
  abs_w1100_st9_23x08: { canonical: 'abs_w1100_st9_23x08', article: '120855', thickness: 0.8, width: 23, decor: 'Egger W1100 ST9', length_m: 10.692, product_types: ['bathroom_cabinet'], source: SOURCES.bathroom_cabinet, provenance: { ...BATHROOM_DETAIL, row: 'A16', order_file: '3916.62_VIYARPRO_БК КАБІНЕТС ТОВ_2026-05-12.xlsx', order_row: 3 } },
});

function bathroomPart(canonical, synonyms, row) {
  return { canonical, synonyms, product_types: ['bathroom_cabinet'], source: SOURCES.bathroom_cabinet, provenance: { ...BATHROOM_DETAIL, row } };
}

export const PARTS = Object.freeze({
  main_panel: { canonical: 'main_panel', synonyms: ['\u043e\u0441\u043d\u043e\u0432\u043d\u0430\u044f \u043f\u0430\u043d\u0435\u043b\u044c', 'main panel'], source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Сборочные чертежи.pdf', page: 3, locator: '1.0.0.СБ Основная панель' } },
  ava_panel: { canonical: 'ava_panel', synonyms: ['\u043f\u0430\u043d\u0435\u043b\u044c ava', 'ava panel', 'ava'], source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Сборочные чертежи.pdf', page: 8, locator: '2.0.0.СБ Панель AVA' } },
  insert: { canonical: 'insert', synonyms: ['\u0432\u0441\u0442\u0430\u0432\u043a\u0430', '\u0433\u043d\u0443\u0442\u0430\u044f \u0432\u0441\u0442\u0430\u0432\u043a\u0430', 'insert'], source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Спецификация раскроя на модель.xlsx', sheet: '3916.52_Деталировка на модель', row: '1.0.0.2–2.0.0.2 Вставка' } },
  mounting_rail: { canonical: 'mounting_rail', synonyms: ['\u043c\u043e\u043d\u0442\u0430\u0436\u043d\u0430\u044f \u0448\u0438\u043d\u0430', '\u043c\u043e\u043d\u0442\u0430\u0436\u043d\u0443\u044e \u0448\u0438\u043d\u0443', '\u0448\u0438\u043d\u0430 \u043c\u043e\u043d\u0442\u0430\u0436\u043d\u0430\u044f', 'mounting rail'], source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Монтажная шина.pdf', page: 1, locator: '3916.52-6.0.0.1' } },
  metal_angle: { canonical: 'metal_angle', synonyms: ['\u043c\u0435\u0442\u0430\u043b\u043b \u0443\u0433\u043e\u043b', '\u043c\u0435\u0442\u0430\u043b\u043b\u0438\u0447\u0435\u0441\u043a\u0438\u0439 \u0443\u0433\u043e\u043b', '\u0443\u0433\u043e\u043b \u043e\u0441\u043d\u043e\u0432\u0430\u043d\u0438\u0435 \u043c\u0435\u0442\u0430\u043b\u043b'], source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Спецификация материалов.pdf', page: 1, locator: 'Металл Угол' } },
  metal_front: { canonical: 'metal_front', synonyms: ['\u043c\u0435\u0442\u0430\u043b\u043b \u0444\u0440\u043e\u043d\u0442', '\u043c\u0435\u0442\u0430\u043b\u043b\u0438\u0447\u0435\u0441\u043a\u0438\u0439 \u0444\u0440\u043e\u043d\u0442', 'front metal'], source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Спецификация материалов.pdf', page: 1, locator: 'Металл Фронт' } },
  template_1: { canonical: 'template_1', synonyms: ['\u0448\u0430\u0431\u043b\u043e\u043d 1', '\u0448\u0430\u0431\u043b\u043e\u043d_1'], source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Чертежи на дополнительные обработки.pdf', page: 1, locator: '0.0.0.1 Шаблон_1, 500×500' } },
  template_2: { canonical: 'template_2', synonyms: ['\u0448\u0430\u0431\u043b\u043e\u043d 2', '\u0448\u0430\u0431\u043b\u043e\u043d_2'], source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Чертежи на дополнительные обработки.pdf', page: 1, locator: '0.0.0.2 Шаблон_2, 361×531' } },
  wall_panel: { canonical: 'wall_panel', synonyms: ['стеновая панель', 'стеновую панель', 'стеновые панели', 'стен.пн.', 'wall panel'], product_types: ['wall_panel_system'], source: SOURCES.wall_panel, provenance: { ...WALL_PANEL_DETAIL, row: 'A9:I15' } },
  false_panel: { canonical: 'false_panel', synonyms: ['фальш-панель', 'фальш-панели', 'фальш панель', 'фальшпанель', 'фальш для шкафа', 'ф.пан.', 'false panel'], product_types: ['wall_panel_system'], source: SOURCES.wall_panel, provenance: { ...WALL_PANEL_DETAIL, row: 'A16:I17' } },
  embedded_rail: { canonical: 'embedded_rail', synonyms: ['закладная шина', 'закладную шину', 'закладные шины', 'закладная', 'закладную'], product_types: ['wall_panel_system'], source: SOURCES.wall_panel, provenance: { ...WALL_PANEL_DETAIL, row: 'A30:H35, A40:H42, A47:H48' } },
  aluminum_insert: { canonical: 'aluminum_insert', synonyms: ['алюминиевая вставка', 'алюминиевую вставку', 'алюминиевая полоса', 'алюминиевую полосу', 'алюмінієва смуга', '25-0095'], article: '25-0095', section: '20x3', finish: 'Metal: 2060 BM (по утв. образцу к заказу № 3916.11)', stock_length: 2000, product_types: ['wall_panel_system'], source: SOURCES.wall_panel, provenance: { ...WALL_PANEL_DETAIL, row: 'A22:H25' } },
  veneer_overlay: { canonical: 'veneer_overlay', synonyms: ['шпонированная накладка', 'шпонированную накладку', 'накладка', 'накладку', 'накл.'], product_types: ['wall_panel_system'], source: SOURCES.wall_panel, provenance: { ...WALL_PANEL_DETAIL, row: 'A53:G53' } },
  cabinet_bottom: bathroomPart('cabinet_bottom', ['дно', 'дна', 'дну'], 'A9:I9'),
  cabinet_side: bathroomPart('cabinet_side', ['боковина', 'боковину', 'боковины', 'боковину шкафа', 'переб.', 'перегородка', 'перегородку', 'перегородки'], 'A10:I11'),
  cabinet_top: bathroomPart('cabinet_top', ['верх', 'верха', 'верхнюю панель', 'верхняя панель'], 'A12:I12'),
  cabinet_back: bathroomPart('cabinet_back', ['задняя стенка', 'заднюю стенку', 'задней стенки', 'зад.стен.'], 'A13:I13'),
  cabinet_shelf: bathroomPart('cabinet_shelf', ['полка', 'полку', 'полки', 'полок', 'shelf'], 'A14:I14'),
  cabinet_door: bathroomPart('cabinet_door', ['фасад', 'фасада', 'фасады', 'фасадов', 'дверь', 'двери', 'дверцу', 'дверца'], 'A27:H27'),
  cabinet_false_panel: bathroomPart('cabinet_false_panel', ['филлер', 'филлера', 'фальш-панель', 'фальш-панели', 'фальш панель', 'фальшпанель', 'ф.пан.'], 'A21:H21, A26:H26, A32:H33'),
  hanging_rail: diningPart('hanging_rail', ['шина для навески', 'шину для навески', 'шины для навески', 'шин для навески'], [], 'A19:H56'),
  dining_wall_panel: diningPart('dining_wall_panel', [], ['стеновая панель', 'стеновую панель', 'стеновой панели', 'стеновые панели', 'стеновых панелей', 'wall panel'], 'A61:J64, A71:J79'),
  slope_panel: diningPart('slope_panel', ['откос', 'откоса', 'откосы', 'откосов', 'панель откоса'], [], 'A65:J70'),
  fluted_panel: diningPart('fluted_panel', ['фрезерованная панель', 'фрезерованную панель', 'фрезерованной панели', 'фрезерованные панели', 'фрез панель', 'фрез-панель'], ['декоративная панель', 'декоративную панель', 'декоративной панели', 'декоративные панели'], 'A84:J85'),
  shadow_plinth: diningPart('shadow_plinth', ['плинтус теневого шва', 'плинтуса теневого шва', 'плинтус sintezal', 'p-121т(20)в', 'плинтус p-121т(20)в', 'плинтус теневого шва sintezal p-121т(20)в'], ['плинтус', 'плинтуса'], 'A9:G14', { article: 'P-121т(20)В', stock_length: 2500 }),
  led_strip_2835: diningPart('led_strip_2835', ['197173', '84718'], ['led', 'led-лента', 'led-ленту', 'led-ленты', 'led лента', 'led ленту', 'led ленты', 'светодиодная лента', 'светодиодную ленту', 'светодиодные ленты', 'подсветка', 'подсветку'], 'A90:G91', { article: '197173' }),
  led_profile_inside: diningPart('led_profile_inside', ['профиль inside', 'профіль inside', 'профиль декоративный inside', 'декоративный профиль inside', 'профиль led inside', '151933'], [], 'A96:G97', { article: '151933', stock_length: 3000 }),
  led_heatsink: diningPart('led_heatsink', ['алюминиевая полоса 10x2', 'алюминиевую полосу 10x2', 'алюминиевые полосы 10x2', 'алюмінієва смуга 10x2', '215778'], ['радиатор led', 'радиатор', 'радиаторы led'], 'A102:G103', { article: '215778', section: '10x2', stock_length: 3000 }),
});

/*
 * Project 3916.62 cutting list, finished L x W. axes says which cabinet
 * direction L and W take in the assembly drawing. edges are band thicknesses
 * on the two long and the two short edges; null means no band is documented.
 */
function bathroomPosition(position, part, length, width, axes, quantity, thickness, material, row, extra = {}) {
  return Object.freeze({ position, part, length, width, axes, quantity, thickness, material, edges: null, ...extra, provenance: { ...BATHROOM_DETAIL, row } });
}

const LDSP_18 = 'ldsp_18_egger_w1100_st9';
const EDGE_FRONT = Object.freeze({ long: [0.4, 0.8], short: [0.4, 0.4] });
export const BATHROOM_CABINET_POSITIONS = Object.freeze([
  bathroomPosition('1.1', 'cabinet_bottom', 1007, 167.5, ['width', 'depth'], 1, 18, LDSP_18, 'A9:I9', { edges: EDGE_FRONT }),
  bathroomPosition('1.2', 'cabinet_side', 1480, 186, ['height', 'depth'], 1, 18, LDSP_18, 'A10:I10', { side: 'right', edges: { long: [0.8, 0.8], short: [0.8, 0.8] } }),
  bathroomPosition('1.3', 'cabinet_side', 1480, 186, ['height', 'depth'], 1, 18, LDSP_18, 'A11:I11', { side: 'left', edges: { long: [0.8, 0.8], short: [0.8, 0.8] } }),
  bathroomPosition('1.4', 'cabinet_top', 1007, 167.5, ['width', 'depth'], 1, 18, LDSP_18, 'A12:I12', { edges: EDGE_FRONT }),
  bathroomPosition('1.5', 'cabinet_back', 1480, 1007, ['height', 'width'], 1, 18, LDSP_18, 'A13:I13', { edges: { long: [0.4, 0.4], short: [0.4, 0.4] } }),
  bathroomPosition('1.6', 'cabinet_shelf', 1007, 167.5, ['width', 'depth'], 2, 18, LDSP_18, 'A14:I14', { edges: EDGE_FRONT }),
  bathroomPosition('0.2', 'cabinet_false_panel', 1043, 100, ['width', 'depth'], 1, 16, 'mdf_16_painted_ral3015', 'A21:H21', { role: 'spare_top_filler' }),
  bathroomPosition('0.3', 'cabinet_false_panel', 1043, 100, ['width', 'depth'], 1, 19, 'mdf_19_painted_ral3015', 'A26:H26', { role: 'top_filler' }),
  bathroomPosition('0.4', 'cabinet_false_panel', 1499, 209, ['height', 'depth'], 1, 10, 'mdf_10_painted_ral3015', 'A32:H32', { side: 'right', finish_note: 'фаски по периметру ≤ 0,8мм' }),
  bathroomPosition('0.5', 'cabinet_false_panel', 1499, 209, ['height', 'depth'], 1, 10, 'mdf_10_painted_ral3015', 'A33:H33', { side: 'left', finish_note: 'фаски по периметру ≤ 0,8мм' }),
  bathroomPosition('0.6', 'cabinet_door', 1474, 517, ['height', 'width'], 2, 19, 'mdf_19_painted_ral3015', 'A27:H27', { hinges_per_part: 3 }),
]);

/*
 * quantities: specification = PDF p.1 and XLS, order = supplier XLSX,
 * assembly = assembly drawing pages 3 and 5 (null: not listed there).
 * product_synonyms are too general to use unless the product is named.
 */
function bathroomHardware(canonical, article, name, synonyms, productSynonyms, specification, order, assembly, supplier, orderRow, extra = {}) {
  return {
    canonical, article, name, synonyms: [...synonyms, article], product_synonyms: productSynonyms,
    quantities: { specification, order, assembly }, product_types: ['bathroom_cabinet'], ...extra, source: SOURCES.bathroom_cabinet,
    provenance: { file: '3916.62_Спецификация материалов.pdf', page: 1, locator: article, order_file: `3916.62_${supplier}_БК КАБІНЕТС ТОВ_2026-05-12.xlsx`, order_sheet: 'Лист1', order_row: orderRow },
  };
}

export const BATHROOM_CABINET_HARDWARE = Object.freeze({
  blum_hinge_70t3550: bathroomHardware('blum_hinge_70t3550', '09001883', '70T3550.TLMB V50 N CLIP top 110°', ['70t3550.tlmb', '70t3550', 'петля blum clip top', 'петлю blum clip top', 'петли blum clip top', 'петель blum clip top'], ['петля', 'петлю', 'петли', 'петель', 'петля blum', 'петлю blum', 'петли blum', 'петель blum'], 6, 6, 6, 'BLUM', 7, { opening_angle: 110 }),
  blum_plate_177h3100e: bathroomHardware('blum_plate_177h3100e', '04787251', '177H3100E CLIP 0 мм EXPANDO', ['177h3100e', 'планка blum clip', 'планку blum clip', 'планки blum clip'], ['монтажная планка', 'монтажную планку', 'монтажные планки', 'опорная планка', 'опорную планку', 'опорные планки'], 6, 6, 6, 'BLUM', 5),
  blum_arm_cap_70_1503: bathroomHardware('blum_arm_cap_70_1503', '03445333', '70.1503.BP', ['70.1503.bp', '70.1503'], ['заглушка на плечо петли', 'заглушку на плечо петли', 'заглушки на плечо петли'], 6, 6, 6, 'BLUM', 3),
  blum_cup_cap_70t3504: bathroomHardware('blum_cup_cap_70t3504', '09003173', '70T3504', ['70t3504'], ['заглушка на чашку петли', 'заглушку на чашку петли', 'заглушки на чашку петли'], 6, 6, 6, 'BLUM', 8),
  blum_angle_stop_70t3553: bathroomHardware('blum_angle_stop_70t3553', '09048274', '70T3553 86°', ['70t3553'], ['ограничитель открывания', 'ограничители открывания', 'ограничитель угла', 'ограничители угла'], 3, 3, null, 'BLUM', 9, { unresolved: 'Angle stop 70T3553: 3 pcs are ordered for 6 hinges and the assembly drawing does not list it' }),
  blum_tip_on_956_1002: bathroomHardware('blum_tip_on_956_1002', '03728955', '956.1002 TIP-ON', ['956.1002', 'tip-on blum', 'blum tip-on'], ['tip-on', 'толкатель', 'толкатели'], 2, 2, 2, 'BLUM', 4),
  blum_tip_on_plate_955_1008s: bathroomHardware('blum_tip_on_plate_955_1008s', '07855329', '955.1008S', ['955.1008s', '955.1008', 'пластина tip-on', 'пластину tip-on', 'пластины tip-on'], [], 2, 2, 2, 'BLUM', 6),
  confirmat_64x50: bathroomHardware('confirmat_64x50', '190258', 'Конфирмат 6,4х50', ['конфирмат 6.4x50', 'конфирматы 6.4x50', 'конфирматов 6.4x50'], ['конфирмат', 'конфирматы', 'конфирматов'], 50, 50, 36, 'ВиЯр', 3),
  screw_4x30_muller: bathroomHardware('screw_4x30_muller', '190259', 'Саморез 4,0х30 Muller', [], ['саморез 4x30', 'саморезы 4x30', 'саморезов 4x30'], 10, 10, 3, 'ВиЯр', 4, { unresolved: 'Screw 4x30: the specification and the order use article 190259, the assembly drawing uses 11364', assembly_article: '11364' }),
  screw_4x16_190247: bathroomHardware('screw_4x16_190247', '190247', 'Саморез 4,0х16 Muller', [], ['саморез 4x16', 'саморезы 4x16', 'саморезов 4x16', 'саморезы 4x16 muller', 'саморезы 4x16 мм muller'], 20, 20, 12, 'ВиЯр', 5),
  hettich_muff_43_d5: bathroomHardware('hettich_muff_43_d5', '87919', 'Муфта №43 D5 Hettich', [], ['муфта hettich №43', 'муфту hettich №43', 'муфты hettich №43', 'муфт hettich №43', 'муфта №43', 'муфту №43', 'муфты №43'], 20, 20, 12, 'ВиЯр', 6, { diameter: 5 }),
});

/** Open questions between the documents of project 3916.62; none is decided here. */
export const BATHROOM_CABINET_CONFLICTS = Object.freeze([
  { parameter: 'decor', item: 'painted_mdf', values: ['RAL 3015', 'RAL 1034'], sources: ['3916.62_Деталировка на модель.xlsx', 'Аналіз моделі.xlsx: image1 (эскиз)'] },
  { parameter: 'top_filler', item: 'cabinet_false_panel', values: ['0.3: 19 mm', '0.2: 16 mm (spare)'], sources: ['3916.62_Сборочные чертежи.pdf, стр. 1', '3916.62_Деталировка на модель.xlsx, A21 / A26'] },
  { parameter: 'article', item: 'screw_4x30_muller', values: ['190259', '11364'], sources: ['3916.62_Спецификация материалов.pdf', '3916.62_Сборочные чертежи.pdf, стр. 3'] },
  { parameter: 'quantity', item: 'blum_angle_stop_70t3553', values: [3, null], sources: ['3916.62_Спецификация материалов.pdf', '3916.62_Сборочные чертежи.pdf, стр. 3'] },
]);

/*
 * Project 3916.68,96 cutting list, finished L x W. axes says which direction L
 * and W take in the assembly drawing. blank is the larger CNC size left for
 * on-site trimming; cnc_width is a wider strip that the CNC cuts to size itself.
 */
function diningPosition(position, part, module, length, width, axes, quantity, thickness, material, row, extra = {}) {
  return Object.freeze({ position, part, module, length, width, axes, quantity, thickness, material, site_trim: [], blank: null, ...extra, provenance: { ...DINING_DETAIL, row: `A${row}:J${row}` } });
}

const HEIGHT_WIDTH = Object.freeze(['height', 'width']);
const WIDTH_HEIGHT = Object.freeze(['width', 'height']);
const HEIGHT_DEPTH = Object.freeze(['height', 'depth']);
const WIDTH_DEPTH = Object.freeze(['width', 'depth']);
const diningRail = (position, module, length, width, axes, row, quantity = 1) => diningPosition(position, 'hanging_rail', module, length, width, axes, quantity, 19, 'mdf_19_sanded', row, width === 44.5 ? { cnc_width: 114.5 } : {});
const diningPanel = (position, part, module, length, width, axes, row, extra = {}, quantity = 1) => diningPosition(position, part, module, length, width, axes, quantity, 19, 'mdf_19_painted_ral0808005', row, extra);
const diningLinear = (position, part, module, length, row, quantity = 1) => diningPosition(position, part, module, length, null, null, quantity, null, null, row);
const trimmed = (axes, length, width) => ({ site_trim: axes, blank: { length, width } });

export const DINING_PANEL_POSITIONS = Object.freeze([
  diningRail('1.1.1-15', 'М1', 2200, 44.5, HEIGHT_DEPTH, 19),
  diningRail('1.1.1-16', 'М1', 2200, 257, HEIGHT_WIDTH, 20),
  diningRail('1.1.1-17', 'М1', 2200, 44.5, HEIGHT_DEPTH, 21),
  diningRail('1.1.2-18', 'М2', 1403, 44.5, HEIGHT_DEPTH, 22),
  diningRail('1.1.2-19', 'М2', 1403, 257, HEIGHT_WIDTH, 23),
  diningRail('1.1.2-20', 'М2', 1403, 44.5, HEIGHT_DEPTH, 24),
  diningRail('1.1.3-21', 'М3', 2200, 44.5, HEIGHT_DEPTH, 25),
  diningRail('1.1.3-22', 'М3', 2200, 562, HEIGHT_WIDTH, 26),
  diningRail('1.1.3-23', 'М3', 2200, 44.5, HEIGHT_DEPTH, 27),
  diningRail('1.1.4-24', 'М4', 1403, 562, HEIGHT_WIDTH, 28),
  diningRail('1.1.4-25', 'М4', 1403, 44.5, HEIGHT_DEPTH, 29),
  diningRail('1.1.4-26', 'М4', 1358, 44.5, HEIGHT_DEPTH, 30),
  diningRail('1.1.5-27', 'М5', 2200, 44.5, HEIGHT_DEPTH, 31),
  diningRail('1.1.5-28', 'М5', 2200, 141, HEIGHT_WIDTH, 32),
  diningRail('1.1.5-29', 'М5', 2200, 44.5, HEIGHT_DEPTH, 33),
  diningRail('1.1.6-30', 'М6', 1353, 44.5, HEIGHT_DEPTH, 34),
  diningRail('1.1.6-31', 'М6', 1403, 141, HEIGHT_WIDTH, 35),
  diningRail('1.1.6-32', 'М6', 1353, 44.5, HEIGHT_DEPTH, 36),
  diningRail('1.1.7-33', 'М7', 2268, 44.5, WIDTH_DEPTH, 37),
  diningRail('1.1.7-34', 'М7', 2268, 299, WIDTH_HEIGHT, 38),
  diningRail('1.1.7-35', 'М7', 2268, 44.5, WIDTH_DEPTH, 39),
  diningRail('1.1.8-36', 'М8', 2268, 44.5, WIDTH_DEPTH, 40),
  diningRail('1.1.8-37', 'М8', 2268, 360, WIDTH_HEIGHT, 41),
  diningRail('1.1.8-38', 'М8', 2268, 44.5, WIDTH_DEPTH, 42),
  diningRail('1-1', 'каркас', 1773, 600, HEIGHT_WIDTH, 43),
  diningRail('1-2', 'каркас', 220, 398, WIDTH_HEIGHT, 44),
  diningRail('1-3', 'каркас', 200, 398, WIDTH_HEIGHT, 45, 2),
  diningRail('1-4', 'каркас', 267, 398, WIDTH_HEIGHT, 46),
  diningRail('1-5', 'каркас', 219, 398, WIDTH_HEIGHT, 47),
  diningRail('1-6', 'каркас', 1803, 295, HEIGHT_WIDTH, 48),
  diningRail('1-7', 'каркас', 219, 337, WIDTH_HEIGHT, 49),
  diningRail('1-8', 'каркас', 200, 337, WIDTH_HEIGHT, 50, 2),
  diningRail('1-9', 'каркас', 267, 337, WIDTH_HEIGHT, 51),
  diningRail('1-10', 'каркас', 220, 337, WIDTH_HEIGHT, 52),
  diningRail('1-11', 'каркас', 1800, 600, HEIGHT_WIDTH, 53),
  diningRail('1-12', 'каркас', 1800, 295, HEIGHT_WIDTH, 54),
  diningRail('1-13', 'каркас', 1753, 179, HEIGHT_WIDTH, 55),
  diningRail('1-14', 'каркас', 1800, 179, HEIGHT_WIDTH, 56),
  diningPanel('2.1-39', 'dining_wall_panel', 'фрез панель низ', 2519, 83, HEIGHT_DEPTH, 61),
  diningPanel('2.1-40', 'dining_wall_panel', 'фрез панель низ', 2519, 83, HEIGHT_DEPTH, 62),
  diningPanel('2.2-45', 'dining_wall_panel', 'фрез панель верх', 1073, 83, HEIGHT_DEPTH, 63),
  diningPanel('2.2-46', 'dining_wall_panel', 'фрез панель верх', 1073, 83, HEIGHT_DEPTH, 64),
  diningPanel('3-54', 'slope_panel', 'откосы горизонт', 2266, 216, WIDTH_DEPTH, 65, trimmed(['depth'], 2266, 242)),
  diningPanel('3-55', 'slope_panel', 'откосы горизонт', 2266, 216, WIDTH_DEPTH, 66, trimmed(['depth'], 2266, 242)),
  diningPanel('3-56', 'slope_panel', 'откосы горизонт', 2266, 188, WIDTH_DEPTH, 67, trimmed(['depth'], 2266, 214)),
  diningPanel('4-57', 'slope_panel', 'откосы верт', 503, 216, HEIGHT_DEPTH, 68, trimmed(['depth'], 503, 242), 2),
  diningPanel('4-58', 'slope_panel', 'откосы верт', 2365, 188, HEIGHT_DEPTH, 69, trimmed(['depth'], 2365, 214)),
  diningPanel('4-59', 'slope_panel', 'откосы верт', 2365, 188, HEIGHT_DEPTH, 70, trimmed(['depth'], 2365, 214)),
  diningPanel('5.1-69', 'dining_wall_panel', 'панели горизонтальные', 175, 2266, HEIGHT_WIDTH, 71),
  diningPanel('5.1-70', 'dining_wall_panel', 'панели горизонтальные', 162, 2266, HEIGHT_WIDTH, 72),
  diningPanel('5.1-71', 'dining_wall_panel', 'панели горизонтальные', 408, 2266, HEIGHT_WIDTH, 73, trimmed(['height'], 438, 2266)),
  diningPanel('5-60', 'dining_wall_panel', 'панели вертикальные', 306, 2519, WIDTH_HEIGHT, 74),
  diningPanel('5-61', 'dining_wall_panel', 'панели вертикальные', 306, 1073, WIDTH_HEIGHT, 75, trimmed(['height'], 306, 1103)),
  diningPanel('5-62', 'dining_wall_panel', 'панели вертикальные', 1073, 621, HEIGHT_WIDTH, 76, trimmed(['height'], 1103, 621)),
  diningPanel('5-63', 'dining_wall_panel', 'панели вертикальные', 2519, 621, HEIGHT_WIDTH, 77),
  diningPanel('5-64', 'dining_wall_panel', 'панели вертикальные', 1073, 200, HEIGHT_WIDTH, 78, trimmed(['height', 'width'], 1103, 230)),
  diningPanel('5-65', 'dining_wall_panel', 'панели вертикальные', 2519, 200, HEIGHT_WIDTH, 79, trimmed(['width'], 2519, 230)),
  diningPosition('2.1-41', 'fluted_panel', 'фрез панель низ', 2540, 820, HEIGHT_WIDTH, 1, 30, 'mdf_30_painted_ral0808005', 84),
  // The detailing sheet has no trim note for 2.2-47 although its CNC blank is 30 mm longer.
  diningPosition('2.2-47', 'fluted_panel', 'фрез панель верх', 1073, 820, HEIGHT_WIDTH, 1, 30, 'mdf_30_painted_ral0808005', 85, { blank: { length: 1103, width: 820 } }),
  diningLinear('2.1-42', 'shadow_plinth', 'фрез панель низ', 859, 9),
  diningLinear('2.1-43', 'shadow_plinth', 'фрез панель низ', 66, 10),
  diningLinear('2.1-44', 'shadow_plinth', 'фрез панель низ', 66, 11),
  diningLinear('5-66', 'shadow_plinth', 'панели вертикальные', 612.5, 12),
  diningLinear('5-67', 'shadow_plinth', 'панели вертикальные', 191.5, 13),
  diningLinear('5-68', 'shadow_plinth', 'панели вертикальные', 306, 14),
  diningLinear('2-48', 'led_strip_2835', 'фрез панель', 1073, 90, 2),
  diningLinear('2-51', 'led_strip_2835', 'фрез панель', 2519, 91, 2),
  diningLinear('2-49', 'led_profile_inside', 'фрез панель', 1073, 96, 2),
  diningLinear('2-52', 'led_profile_inside', 'фрез панель', 2519, 97, 2),
  diningLinear('2-50', 'led_heatsink', 'фрез панель', 1073, 102, 2),
  diningLinear('2-53', 'led_heatsink', 'фрез панель', 2519, 103, 2),
]);

/** Cutter centre spacing across the 820 mm width of 2.1-41 and 2.2-47, edge to edge. Reference data only. */
export const DINING_PANEL_FLUTING = Object.freeze({
  positions: ['2.1-41', '2.2-47'], cutters: ['Сансет 24', 'Сансет 64'],
  spacing: [26, 24, 24, 24, 24, 44, 64, 44, 24, 24, 44, 44, 44, 44, 24, 24, 44, 64, 44, 24, 24, 24, 24, 26],
  source: SOURCES.dining_panel, provenance: { file: 'фрезерування деталей.pdf', page: 1, locator: 'Фрезеровка деталей 2.1-41 и 2.2-47' },
});

/*
 * quantities: specification = PDF p.1 and XLS, order = supplier XLSX,
 * assembly = sum over assembly drawing pages 2-18.
 */
function diningHardware(canonical, article, name, synonyms, productSynonyms, specification, order, assembly, supplier, orderRow, extra = {}) {
  return {
    canonical, article, name, synonyms: article ? [...synonyms, article] : synonyms, product_synonyms: productSynonyms,
    quantities: { specification, order, assembly }, product_types: ['dining_panel'], ...extra, source: SOURCES.dining_panel,
    provenance: { file: '3916.68,96_Спецификация материалов.pdf', page: 1, locator: article ?? name, order_file: `3916.68,96_${supplier}_БК КАБІНЕТС ТОВ_2026-09-26.xlsx`, order_sheet: 'Аркуш1', order_row: orderRow },
  };
}

export const DINING_PANEL_HARDWARE = Object.freeze({
  confirmat_64x50_zinc: diningHardware('confirmat_64x50_zinc', '60837', 'Конфирмат 6,4х50мм, оцинкованный', [], ['конфирмат', 'конфирматы', 'конфирматов', 'конфирмат 6.4x50', 'конфирматы 6.4x50', 'конфирматов 6.4x50', '190258'], 220, 220, 207, 'ВиЯр', 8, { assembly_article: '190258' }),
  dowel_8x30_muller: diningHardware('dowel_8x30_muller', '190212', 'Шкант деревяний Бук 8х30 мм Muller', ['шкант 8x30', 'шканты 8x30', 'шкантов 8x30', 'шкант muller 8x30', 'шканты muller 8x30'], ['шкант', 'шканты', 'шкантов'], 170, 170, 153, 'ВиЯр', 4),
  rastex_15_18: diningHardware('rastex_15_18', '61281', 'Эксцентриковая стяжка Rastex 15/18, цинк (9056599) Hettich', ['эксцентриковая стяжка rastex', 'эксцентриковую стяжку rastex', 'эксцентриковые стяжки rastex', 'стяжка rastex', 'стяжку rastex', 'стяжки rastex', 'rastex 15/18', '9056599'], ['эксцентриковая стяжка', 'эксцентриковую стяжку', 'эксцентриковые стяжки'], 20, 20, 15, 'ВиЯр', 9),
  twister_du232: diningHardware('twister_du232', '57722', 'Дюбель ввинчиваемый Twister под Rastex DU232 (9047644) Hettich', ['дюбель twister', 'дюбели twister', 'дюбелей twister', 'дюбель ввинчиваемый twister', 'дюбель twister под rastex', 'дюбели twister под rastex', 'twister du232', '9047644'], [], 20, 20, 15, 'ВиЯр', 7),
  wago_221_412: diningHardware('wago_221_412', '8641', 'Клема WAGO 221-412', ['wago 221-412', 'клема wago', 'клемма wago', 'клемму wago', 'клеммы wago', 'клемм wago', 'клемма wago 221-412', 'клемму wago 221-412', 'клеммы wago 221-412'], ['клемма', 'клемму', 'клеммы'], 4, 4, 4, 'Склад- офис', 4),
  quick_mount_dowel: diningHardware('quick_mount_dowel', null, 'Дюбель быстрого монтажа (заказать относительно стены)', ['дюбель быстрого монтажа', 'дюбели быстрого монтажа', 'дюбелей быстрого монтажа'], [], 79, 79, 67, 'Склад- офис', 3),
});

/** Open questions between the documents of project 3916.68,96; none is decided here. */
export const DINING_PANEL_CONFLICTS = Object.freeze([
  { parameter: 'width', item: 'dining_panel', values: [4226, 4401], question: 'Overall width is not settled: the measured wall is 4226 mm, the sketch says 4401 mm', sources: ['DINING PANEL в2.pdf, стр. 2', 'DINING PANEL в2.pdf, стр. 6'] },
  { parameter: 'article', item: 'confirmat_64x50_zinc', values: ['60837', '190258'], question: 'Confirmat 6.4x50: the specification and the order use article 60837, the assembly drawing uses 190258', sources: ['3916.68,96_Спецификация материалов.pdf', '3916.68,96_Схема сборки.pdf'] },
  { parameter: 'unit', item: 'confirmat_64x50_zinc', values: ['220 тыс.', '207 шт'], question: 'Confirmat 6.4x50: the order lists 220 with the unit "тыс.", the assembly drawing needs 207 pcs', sources: ['3916.68,96_ВиЯр_БК КАБІНЕТС ТОВ_2026-09-26.xlsx, A8:D8', '3916.68,96_Схема сборки.pdf'] },
  { parameter: 'lighting_type', item: 'led_strip_2835', values: ['197173: 140 LEDs/m, 24V', '84718: 120 LEDs/m, 12V'], question: 'LED strip: the order says 197173 (24V, 140 LEDs/m), the part name says 84718 (12V, 120 LEDs/m)', sources: ['3916.68,96_Деталировка на модель.xlsx, A87', '3916.68,96_Деталировка на модель.xlsx, D90:D91'] },
  { parameter: 'mounting_hardware', item: 'quick_mount_dowel', values: [null], question: 'Quick-mount dowel: article and size are not given, it is ordered to suit the wall', sources: ['3916.68,96_Спецификация материалов.pdf'] },
  { parameter: 'finish', item: 'slope_panel', values: ['одностор.', 'покраска двухсторонняя'], question: 'Slope panels: the material is painted on one side, the painting note asks for two sides', sources: ['3916.68,96_Деталировка на модель.xlsx, A58', '3916.68,96_Деталировка на модель.xlsx, J65:J70'] },
  { parameter: 'finish', item: 'shadow_plinth', positions: ['5-66'], values: ['Чёрный', 'пофарбувати'], question: 'Plinth 5-66: the profile is black, the PDF adds a painting note without a colour', sources: ['3916.68,96_Деталировка на модель.xlsx, A6', '3916.68,96_Таблица дополнительных обработок.pdf'] },
  { parameter: 'cutout_type', item: 'dining_wall_panel', positions: ['5-60', '5-63'], values: ['вывести на панель', null], question: 'Sockets and switches must come out on panels 5-60 and 5-63, but the CNC sheets have no cutouts', sources: ['DINING PANEL в2.pdf, стр. 5', '3916.68,96_VP_МДФ 19мм, краш. матовый, одностор., RAL 080-80-05 (Светло-Серая Слюда).pdf, стр. 11, 14'] },
  { parameter: 'hole_depth', item: 'fluted_panel', positions: ['2.1-41'], values: [28, 18], question: 'Fluted panel 2.1-41: VIYARPRO rejects the 28 mm deep groove, the allowed maximum is 18 mm', sources: ['3916.68,96_VP_МДФ 30мм, краш. матовый, одностор., RAL 080-80-05 (Светло-Серая Слюда).pdf, стр. 1'] },
]);

/*
 * Project 3916.53 cutting list. length/width are the finished L x W of the
 * detailing sheet; blank is the larger size sent to CNC when it differs.
 */
function wallPanelPosition(position, part, module, length, width, quantity, thickness, material, row, extra = {}) {
  return Object.freeze({
    position, part, module, length, width, quantity, thickness, material,
    site_trim: [], blank: null, ...extra,
    provenance: { ...WALL_PANEL_DETAIL, row, ...(part === 'aluminum_insert' ? {} : { xml: WALL_PANEL_XML, xpath: `/project/good[@typeId='product']/part[@part.designation='${position}']` }) },
  });
}

const VENEER_20 = 'mdf_20_veneer_wood_8_4_1';
export const WALL_PANEL_POSITIONS = Object.freeze([
  wallPanelPosition('3-12', 'wall_panel', 'панели вход', 1182, 542, 1, 20, VENEER_20, 'A9:I9', { site_trim: ['width', 'height'], blank: { length: 1222, width: 572 } }),
  wallPanelPosition('3-13', 'wall_panel', 'панели вход', 982, 683, 1, 20, VENEER_20, 'A10:I10', { site_trim: ['height'], blank: { length: 1022, width: 683 } }),
  wallPanelPosition('3-14', 'wall_panel', 'панели вход', 982, 379, 1, 20, VENEER_20, 'A11:I11', { site_trim: ['width', 'height'], blank: { length: 1022, width: 409 } }),
  wallPanelPosition('3-15', 'wall_panel', 'панели вход', 2417, 379, 1, 20, VENEER_20, 'A12:I12', { site_trim: ['width'], blank: { length: 2417, width: 409 } }),
  wallPanelPosition('3-16', 'wall_panel', 'панели вход', 2417, 542, 1, 20, VENEER_20, 'A13:I13', { site_trim: ['width'], blank: { length: 2417, width: 572 } }),
  wallPanelPosition('4-19', 'wall_panel', 'панели возле шкаф', 982, 944, 1, 20, VENEER_20, 'A14:I14', { site_trim: ['height'], blank: { length: 1022, width: 944 } }),
  wallPanelPosition('4-20', 'wall_panel', 'панели возле шкаф', 2417, 944, 1, 20, VENEER_20, 'A15:H15'),
  wallPanelPosition('5-22', 'false_panel', 'фальш для шкафа', 982, 50, 1, 20, VENEER_20, 'A16:I16'),
  wallPanelPosition('5-23', 'false_panel', 'фальш для шкафа', 2417, 50, 1, 20, VENEER_20, 'A17:I17'),
  wallPanelPosition('3-17', 'aluminum_insert', 'панели вход', 542, null, 1, 3, null, 'A22:H22'),
  wallPanelPosition('3-18', 'aluminum_insert', 'панели вход', 379, null, 1, 3, null, 'A23:H23'),
  wallPanelPosition('4-21', 'aluminum_insert', 'панели возле шкаф', 944, null, 1, 3, null, 'A24:H24'),
  wallPanelPosition('5-24', 'aluminum_insert', 'фальш для шкафа', 50, null, 1, 3, null, 'A25:H25'),
  wallPanelPosition('1-1', 'embedded_rail', 'закладные вход', 200, 532, 5, 10, 'mdf_10_sanded', 'A30:H30'),
  wallPanelPosition('1-4', 'embedded_rail', 'закладные вход', 200, 672, 2, 10, 'mdf_10_sanded', 'A31:H31'),
  wallPanelPosition('1-5', 'embedded_rail', 'закладные вход', 200, 364, 6, 10, 'mdf_10_sanded', 'A32:H32'),
  wallPanelPosition('1-8', 'embedded_rail', 'закладные вход', 200, 517, 1, 10, 'mdf_10_sanded', 'A33:H33'),
  wallPanelPosition('2-10', 'embedded_rail', 'закладные возле шкафа', 200, 934, 2, 10, 'mdf_10_sanded', 'A34:H34'),
  wallPanelPosition('2-11', 'embedded_rail', 'закладные возле шкафа', 200, 934, 4, 10, 'mdf_10_sanded', 'A35:H35'),
  wallPanelPosition('1-2', 'embedded_rail', 'закладные вход', 200, 110, 1, 5, 'mdf_5_sanded', 'A40:H40'),
  wallPanelPosition('1-7', 'embedded_rail', 'закладные вход', 200, 100, 1, 5, 'mdf_5_sanded', 'A41:H41'),
  wallPanelPosition('1-9', 'embedded_rail', 'закладные вход', 200, 45, 4, 5, 'mdf_5_sanded', 'A42:H42', { blank: { length: 200, width: 115 } }),
  wallPanelPosition('1-3', 'embedded_rail', 'закладные вход', 200, 216, 2, 3, 'mdf_3_sanded', 'A47:H47'),
  wallPanelPosition('1-6', 'embedded_rail', 'закладные вход', 200, 318, 6, 3, 'mdf_3_sanded', 'A48:H48'),
  wallPanelPosition('25', 'veneer_overlay', null, 2394, 650, 1, 4, 'mdf_4_veneer_wood_8_4_1', 'A53:G53'),
]);

/*
 * quantities: specification = PDF p.1 and XLS, order = Viyar XLSX and CSV,
 * assembly = sum over assembly drawing pages 4 and 5 (null: not listed there).
 * product_types lists every project whose documents contain the same item.
 */
function wallPanelHardware(canonical, article, synonyms, specification, order, assembly, orderRow, productTypes) {
  return {
    canonical, article, synonyms: [...synonyms, article], quantities: { specification, order, assembly },
    product_types: productTypes, source: SOURCES.wall_panel,
    provenance: { file: '3916.53_Спецификация материалов.pdf', page: 1, locator: article, order_file: '3916.53_ВиЯр_БК КАБІНЕТС ТОВ_2026-09-27.xlsx', order_sheet: 'Аркуш1', order_row: orderRow },
  };
}

const SHARED_HARDWARE = ['girl_room_corner', 'wall_panel_system'];
export const HARDWARE = Object.freeze({
  muller_panel_extension: wallPanelHardware('muller_panel_extension', '135637', ['крепление-удлинитель muller', 'крепление удлинитель muller', 'крепления-удлинители muller', 'удлинитель muller', 'кріплення-подовжувач muller'], 4, 4, 4, 3, ['wall_panel_system']),
  muller_click_2: wallPanelHardware('muller_click_2', '191759', ['крепление muller click 2', 'крепления muller click 2', 'креплений muller click 2', 'muller click 2'], 54, 56, 54, 4, SHARED_HARDWARE),
  muller_click_punch: wallPanelHardware('muller_click_punch', '191760', ['керн muller click 2', 'керн для muller click 2', 'керн для нанесения меток muller click 2'], 20, 20, null, 5, SHARED_HARDWARE),
  screw_4x16_muller: wallPanelHardware('screw_4x16_muller', '11361', ['саморез 4x16 мм muller', 'саморезы 4x16 мм muller', 'саморез 4x16 muller', 'саморезы 4x16 muller', 'саморез muller 4x16', 'саморезы muller 4x16'], 120, 120, 108, 6, ['wall_panel_system']),
  screw_4x25: wallPanelHardware('screw_4x25', '85062', ['саморез 4x25', 'саморезы 4x25', 'саморезов 4x25'], 10, 10, 8, 7, ['wall_panel_system']),
  hettich_muff_43_d5: wallPanelHardware('hettich_muff_43_d5', '87919', ['муфта hettich №43', 'муфту hettich №43', 'муфты hettich №43', 'муфт hettich №43', 'муфта №43', 'муфту №43', 'муфты №43'], 70, 70, 62, 8, [...SHARED_HARDWARE, 'bathroom_cabinet']),
});

export const MOUNTING_NODES = Object.freeze({
  muller_click_2: { canonical: 'muller_click_2', synonyms: ['muller click 2', '\u043a\u0440\u0435\u043f\u043b\u0435\u043d\u0438\u0435 muller click 2'], quantity: 14, source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Спецификация материалов.pdf', page: 1, locator: '191759' } },
  muller_click_punch: { canonical: 'muller_click_punch', synonyms: ['\u043a\u0435\u0440\u043d muller click 2', '\u043a\u0435\u0440\u043d \u0434\u043b\u044f \u043d\u0430\u043d\u0435\u0441\u0435\u043d\u0438\u044f \u043c\u0435\u0442\u043e\u043a'], quantity: 14, source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Спецификация материалов.pdf', page: 1, locator: '191760' } },
  mounting_rail: { canonical: 'mounting_rail', synonyms: ['\u043c\u043e\u043d\u0442\u0430\u0436\u043d\u0430\u044f \u0448\u0438\u043d\u0430'], quantity: 2, source: 'reports/3916.52-command-library-extension.md#provenance', provenance: { file: '3916.52_Спецификация материалов.pdf', page: 1, locator: '6.0.0.1' } },
});

const PARAMETER_ALIASES = Object.freeze({
  product_type: ['тип изделия', 'тип', 'изделие'],
  width: ['ширина', 'ширину', 'width'],
  height: ['высота', 'высоту', 'height'],
  depth: ['глубина', 'глубину', 'depth'],
  wall_width: ['стеновой габарит', 'ширина стены', 'габарит стены', 'wall width'],
  part_width: ['ширина детали', 'part width'],
  part_height: ['высота детали', 'part height'],
  part_thickness: ['толщина детали', 'толщиной', 'толщина', 'thickness'],
  quantity: ['количество', 'количеством', 'число', 'quantity'],
  material: ['материал', 'material'],
  edge_process: ['кромка', 'обработка кромки', 'edge process'],
  lighting_type: ['подсветка', 'тип подсветки', 'lighting type'],
  lighting_length: ['длина led', 'длина светодиодной ленты', 'длина подсветки', 'lighting length'],
  color_temperature: ['цветовая температура', 'температура света', 'color temperature'],
  mounting_type: ['крепление', 'тип крепления', 'mounting type'],
  panel_type: ['тип панели', 'панель', 'panel type'],
  assembly_unit: ['сборочная единица', 'узел', 'assembly unit'],
  decor: ['декор', 'цвет', 'ral', 'decor'],
  panel_thickness: ['толщина панели', 'panel thickness'],
  metal_part: ['металлическая деталь', 'металл', 'metal part'],
  mounting_rail: ['монтажная шина', 'mounting rail'],
  mounting_hardware: ['монтажная фурнитура', 'крепёжный узел', 'mounting hardware'],
  hole_diameter: ['диаметр отверстия', 'hole diameter'],
  hole_depth: ['глубина отверстия', 'hole depth'],
  cutout_type: ['вырез', 'тип выреза', 'cutout type'],
  site_trim: ['подрезка по месту', 'подрезать по месту', 'site trim'],
});

const LIMITS = Object.freeze({
  width: [300, 5000], height: [300, 5000], depth: [100, 1500], wall_width: [500, 10000],
  part_width: [1, 5000], part_height: [1, 5000], part_thickness: [1, 100],
  quantity: [1, 100], lighting_length: [1, 10000], color_temperature: [1800, 10000],
});

const UNIT_FACTORS = Object.freeze({
  mm: 1, 'мм': 1, millimeter: 1, millimeters: 1, миллиметр: 1, миллиметра: 1, миллиметров: 1,
  cm: 10, 'см': 10, centimeter: 10, centimeters: 10, сантиметр: 10, сантиметра: 10, сантиметров: 10,
  m: 1000, 'м': 1000, meter: 1000, meters: 1000, метр: 1000, метра: 1000, метров: 1000,
});

const NUMBER_WITH_UNIT = /(-?\d+(?:[\s\u00a0]\d{3})*(?:[,.]\d+)?)\s*(мм|миллиметр(?:а|ов)?|millimeters?|см|сантиметр(?:а|ов)?|centimeters?|м|метр(?:а|ов)?|meters?|mm|cm|m)?/iu;

function normalizedText(text) {
  return text.toLocaleLowerCase('ru-RU').replace(/[ё]/gu, 'е').replace(/\s+/gu, ' ').trim();
}

function source(rule, note, provenance = null) {
  return { rule, note, source: SOURCES[rule] ?? rule, ...(provenance ? { provenance } : {}) };
}

function numberValue(raw, unit) {
  const numeric = Number(String(raw).replace(/\s/gu, '').replace(',', '.'));
  const factor = unit ? UNIT_FACTORS[unit.toLocaleLowerCase('ru-RU')] : 1;
  return Number.isFinite(numeric) ? numeric * (factor ?? 1) : null;
}

function parseNumberAt(text, start = 0) {
  const slice = text.slice(start);
  const numberMatch = slice.match(/-?\d+(?:\s\d{3})*(?:[,.]\d+)?/u);
  if (!numberMatch) return null;
  const unitMatch = slice.slice(numberMatch.index + numberMatch[0].length).match(/^\s*(мм|миллиметр(?:а|ов)?|millimeters?|см|сантиметр(?:а|ов)?|centimeters?|м|метр(?:а|ов)?|meters?|mm|cm|m)/iu);
  const match = { index: numberMatch.index, 0: numberMatch[0] + (unitMatch?.[0] ?? ''), 1: numberMatch[0], 2: unitMatch?.[1] };
  if (!match) return null;
  const unit = match[2]?.toLocaleLowerCase('ru-RU') ?? null;
  return { raw: match[1], unit, value: numberValue(match[1], unit), index: start + match.index, end: start + match.index + match[0].length };
}

function findNumberAfter(text, aliases) {
  for (const alias of aliases) {
    const index = text.indexOf(alias);
    if (index >= 0) {
      const parsed = parseNumberAt(text, index + alias.length);
      if (parsed) return parsed;
    }
  }
  return null;
}

// Documented names that contain "cabinet" but are not the unsupported generic cabinet.
const CABINET_PANEL_NAMES = /cabinet panels|bathroom[ _]cabinet|шкаф(?:а|у|ом)?\s+(?:для|в)\s+ванн(?:ой|ую)|фальш(?:[-\s]?панел\p{L}*)?\s+для\s+шкафа|панел\p{L}*\s+возле\s+шкаф\p{L}*/giu;

function canonicalProductType(fullText) {
  const text = fullText.replace(CABINET_PANEL_NAMES, ' ');
  if (/(тумб|tumba)/iu.test(text)) return { unsupported: 'тумба', message: 'Тип «тумба» пока не поддерживается.' };
  if (/(шкаф|cabinet)/iu.test(text)) return { unsupported: 'шкаф', message: 'Тип «шкаф» не является типом wall_mirror и не подменяется им.' };
  for (const entry of Object.values(PRODUCT_TYPES)) {
    if (entry.synonyms.some(alias => fullText.includes(alias))) return { value: entry.canonical, source: entry.source };
  }
  return null;
}

function findMaterial(text) {
  for (const material of Object.values(MATERIALS)) {
    // Entries bound to a product type are handled by that product's own branch.
    if (!material.product_types && material.synonyms.some(alias => text.includes(alias))) return material;
  }
  const materialIndex = text.indexOf('материал');
  if (materialIndex >= 0) return { unknown: text.slice(materialIndex).replace(/^материал\s*/u, '').trim() || 'unknown' };
  return null;
}

function findPart(text) {
  for (const part of Object.values(PARTS)) {
    if (!part.product_types && part.synonyms.some(alias => text.includes(alias))) return part;
  }
  return null;
}

function findAllNumbersAfter(text, aliases) {
  const found = [];
  for (const alias of aliases) {
    let from = 0;
    while (from < text.length) {
      const index = text.indexOf(alias, from);
      if (index < 0) break;
      const parsed = parseNumberAt(text, index + alias.length);
      if (parsed) found.push(parsed);
      from = index + alias.length;
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

function findParameter(text, parameter) {
  return findNumberAfter(text, PARAMETER_ALIASES[parameter]);
}

function makeChange(intent, target, parameter, value, unit, rule, note, extra = {}) {
  const { provenance, ...metadata } = extra;
  return {
    intent, target, parameter, value, unit: unit ?? null,
    validation: { state: 'valid', issues: [] },
    source: source(rule, note, provenance),
    ...metadata,
  };
}

function extractQuantity(text) {
  const match = text.match(/(?:две|два|two)\s+/iu);
  if (match) return 2;
  const parsed = findParameter(text, 'quantity');
  return parsed?.value ?? null;
}

function checkChange(change) {
  const issues = [];
  const { parameter, value } = change;
  if (parameter && LIMITS[parameter]) {
    const [min, max] = LIMITS[parameter];
    if (!Number.isFinite(value) || value < min || value > max) issues.push(`${parameter} must be between ${min} and ${max} mm`);
  }
  if (parameter === 'quantity' && !Number.isInteger(value)) issues.push('quantity must be an integer');
  if (parameter === 'part_thickness' && ![4, 16, 19].includes(value)) issues.push('part_thickness is not a confirmed HALL MIRROR thickness');
  change.validation = { state: issues.length ? 'invalid' : 'valid', issues };
  return change;
}

function finalize(command, changes, options = {}) {
  const conflicts = [];
  const seen = new Map();
  for (const change of changes) {
    if (!change.parameter) continue;
    if (seen.has(change.parameter) && seen.get(change.parameter) !== change.value) conflicts.push({ parameter: change.parameter, values: [seen.get(change.parameter), change.value] });
    seen.set(change.parameter, change.value);
  }
  const invalid = changes.flatMap(change => change.validation.issues);
  const status = options.status ?? (options.unsupported ? 'unsupported_command' : options.needsReview || conflicts.length || invalid.length ? 'needs_review' : 'needs_confirmation');
  return {
    schema_version: COMMAND_SCHEMA_VERSION,
    command,
    status,
    intent: changes.length === 1 ? changes[0].intent : 'composite',
    target: changes.length === 1 ? changes[0].target : { product_type: 'wall_mirror' },
    parameter: changes.length === 1 ? changes[0].parameter : changes.map(change => change.parameter),
    value: changes.length === 1 ? changes[0].value : changes.map(change => change.value),
    unit: changes.length === 1 ? changes[0].unit : changes.map(change => change.unit),
    validation: { state: status === 'needs_review' ? 'review' : status === 'unsupported_command' ? 'unsupported' : 'valid', conflicts, issues: [...invalid, ...(options.issues ?? [])], missing: options.missing ?? [] },
    proposed_change: changes,
    sources: [...new Map(changes.map(change => [change.source.source, change.source])).values()],
  };
}

const WALL_PANEL_TYPE = 'wall_panel_system';
const WP_NUMBER = '-?\\d+(?:\\s\\d{3}(?!\\d))*(?:[,.]\\d+)?';
const WP_UNIT = '(?:мм|миллиметр(?:а|ов)?|см|сантиметр(?:а|ов)?|метр(?:а|ов)?|м|mm|cm|m)(?!\\p{L})';
const WP_PAIR = new RegExp(`(${WP_NUMBER})\\s*(${WP_UNIT})?\\s*(?:на|x|х|×|\\*|by)\\s*(${WP_NUMBER})\\s*(${WP_UNIT})?`, 'iu');
const WP_COUNT_WORDS = Object.freeze({ один: 1, одну: 1, одна: 1, два: 2, две: 2, три: 3, четыре: 4 });
const WP_MACHINING = /сверл|отверсти|фрезер|четверт|(?<!\p{L})(?:паз|cnc|xnc|dxf|b3d|чпу)(?!\p{L})/iu;
const WP_FOREIGN = /ванн(?:ой|ую)|bathroom|зеркал|mirror|светодиод|подсветк|неон|(?<!\p{L})(?:led|neon|ral|ava)(?!\p{L})/iu;

function wallPanelText(text) {
  return text
    .replace(/[‐‑–—−]/gu, '-')
    .replace(/(?<!\p{L})(?:n|№|no\.?|номер)\s*43(?!\d)/giu, '№43')
    .replace(/(?<![\d.,])4(?:[.,]0)?\s*[xх×*]\s*(16|25)(?!\d)/giu, '4x$1');
}

function measuredAfter(text, pattern) {
  const match = text.match(new RegExp(`(?:${pattern})[^\\d-]{0,20}(${WP_NUMBER})\\s*(${WP_UNIT})?`, 'iu'));
  return match ? numberValue(match[1], match[2]) : null;
}

function findOccurrences(text, entries) {
  const found = [];
  for (const [kind, entry] of entries) {
    for (const alias of entry.synonyms) {
      for (let index = text.indexOf(alias); index >= 0; index = text.indexOf(alias, index + alias.length)) {
        const before = text[index - 1] ?? ' ';
        const after = text[index + alias.length] ?? ' ';
        if (!/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after)) found.push({ kind, entry, index, end: index + alias.length });
      }
    }
  }
  found.sort((a, b) => a.index - b.index || b.end - a.end);
  return found.filter((item, i) => !found.slice(0, i).some(other => other.end > item.index));
}

function wallPanelQuantity(before, segment) {
  const after = segment.match(new RegExp(`(?:количеств\\p{L}*|quantity)\\s*[:=-]?\\s*(${WP_NUMBER})`, 'iu')) ?? segment.match(/(-?\d+(?:[.,]\d+)?)\s*шт/iu);
  if (after) return numberValue(after[1], null);
  const leading = before.match(/(?:(\d+)|(?<!\p{L})(один|одну|одна|два|две|три|четыре))\s*(?:шт\p{L}*\.?\s*)?$/iu);
  return leading ? (leading[1] ? Number(leading[1]) : WP_COUNT_WORDS[leading[2]]) : null;
}

function wallPanelChange(intent, target, parameter, value, provenance, note, extra = {}) {
  return makeChange(intent, target, parameter, value, null, 'wall_panel', note, { provenance, ...extra });
}

/** Differences between the project's own documents; null when they agree. */
function quantityConflict(entry) {
  const { specification, order } = entry.quantities;
  return specification === order ? null : { parameter: 'quantity', item: entry.canonical, values: [specification, order], sources: ['specification', 'order'] };
}

function sizeConflict(position) {
  if (!position.blank) return null;
  return { parameter: 'part_dimensions', position: position.position, values: [`${position.length}x${position.width}`, `${position.blank.length}x${position.blank.width}`], sources: ['finished_size', 'cnc_blank'] };
}

function wallPanelDocumentedConflicts() {
  return [...Object.values(HARDWARE).map(quantityConflict), ...WALL_PANEL_POSITIONS.map(sizeConflict)].filter(Boolean);
}

function readPartDimensions(part, segment) {
  if (part.canonical === 'aluminum_insert') {
    const cleaned = segment.replace(/20\s*[xх×*]\s*3(?!\d)\s*(?:мм|mm)?/iu, ' ');
    const length = measuredAfter(cleaned, 'длин\\p{L}*|length') ?? (() => {
      const match = cleaned.match(new RegExp(`(${WP_NUMBER})\\s*(${WP_UNIT})`, 'iu'));
      return match ? numberValue(match[1], match[2]) : null;
    })();
    return length === null ? null : { length };
  }
  const width = measuredAfter(segment, 'ширин\\p{L}*|width');
  const height = measuredAfter(segment, 'высот\\p{L}*|длин\\p{L}*|height|length');
  if (width !== null || height !== null) return { width, height, labelled: true };
  const pair = segment.match(WP_PAIR);
  if (!pair) return null;
  const unit = pair[2] ?? pair[4];
  return { first: numberValue(pair[1], pair[2] ?? unit), second: numberValue(pair[3], pair[4] ?? unit) };
}

function matchPosition(part, dimensions, thickness) {
  const fits = (length, width) => {
    if (part.canonical === 'aluminum_insert') return dimensions.length === length;
    if (dimensions.labelled) return dimensions.height === length && dimensions.width === width;
    return (dimensions.first === length && dimensions.second === width) || (dimensions.first === width && dimensions.second === length);
  };
  return WALL_PANEL_POSITIONS.filter(item => item.part === part.canonical
    && (thickness === null || item.thickness === thickness)
    && (fits(item.length, item.width) || (item.blank && fits(item.blank.length, item.blank.width))));
}

function wallPanelPart(part, segment, quantity, issues, missing, conflicts) {
  const target = { product_type: WALL_PANEL_TYPE, part_type: part.canonical };
  const dimensions = readPartDimensions(part, segment);
  const thickness = part.canonical === 'aluminum_insert' ? null : measuredAfter(segment, 'толщин\\p{L}*|thickness');
  const named = segment.match(/(?<!\d)([1-5]-\d{1,2})(?!\d)/u)?.[1];
  const byName = WALL_PANEL_POSITIONS.filter(item => item.position === named && item.part === part.canonical);
  const byDimensions = dimensions ? matchPosition(part, dimensions, thickness) : [];
  const matches = dimensions ? byDimensions.filter(item => !named || item.position === named) : byName;
  const own = [];
  if (named && !byName.length) own.push(`Position ${named} is not a documented ${part.canonical}`);
  if (!dimensions && !byName.length) missing.push(...(part.canonical === 'aluminum_insert' ? ['part_length'] : ['part_width', 'part_height']));
  if (dimensions?.labelled) {
    if (dimensions.width === null) missing.push('part_width');
    if (dimensions.height === null) missing.push('part_height');
  }
  if (dimensions && Object.values(dimensions).some(value => typeof value === 'number' && value <= 0)) own.push('Part dimensions must be positive');
  if (dimensions && !matches.length) own.push('Part size, thickness or orientation is not documented in project 3916.53');
  if (thickness !== null && !WALL_PANEL_POSITIONS.some(item => item.part === part.canonical && item.thickness === thickness)) own.push(`Thickness ${thickness} mm is not confirmed for ${part.canonical}`);
  if (!Number.isInteger(quantity) || quantity < 1) own.push('quantity must be a positive integer');
  for (const conflict of matches.map(sizeConflict).filter(Boolean)) {
    conflicts.push(conflict);
    own.push(`Position ${conflict.position}: finished size ${conflict.values[0]} differs from CNC blank ${conflict.values[1]}`);
  }
  issues.push(...own);
  const match = matches.length ? matches[0] : null;
  let size = null;
  if (part.canonical === 'aluminum_insert') size = dimensions && { part_length: dimensions.length, unit: 'mm' };
  else if (dimensions?.labelled) size = { part_width: dimensions.width, part_height: dimensions.height, unit: 'mm' };
  else if (match && dimensions) {
    const heightFirst = dimensions.first === match.length || dimensions.first === match.blank?.length;
    size = { part_width: heightFirst ? dimensions.second : dimensions.first, part_height: heightFirst ? dimensions.first : dimensions.second, unit: 'mm' };
  } else if (dimensions) size = { unordered: [dimensions.first, dimensions.second], unit: 'mm' };
  const change = wallPanelChange('add_part', target, 'panel_type', part.canonical, match?.provenance ?? part.provenance, `Documented ${part.canonical} of project 3916.53`, {
    quantity,
    ...(size ? { dimensions: size } : {}),
    ...(thickness !== null ? { part_thickness: thickness } : {}),
    ...(matches.length ? { catalog_matches: matches } : {}),
  });
  change.validation = { state: own.length ? 'review' : 'valid', issues: own };
  return change;
}

function wallPanelHardwareChange(entry, segment, quantity, explicit, issues, missing, conflicts) {
  const own = [];
  const resolved = explicit || entry.product_types.length === 1;
  if (!resolved) missing.push('product_type');
  const conflict = quantityConflict(entry);
  if (conflict) {
    conflicts.push(conflict);
    own.push(`${entry.canonical}: specification lists ${conflict.values[0]}, supplier order lists ${conflict.values[1]}`);
  }
  if (quantity === null) missing.push('quantity');
  else if (!Number.isInteger(quantity) || quantity < 1) own.push('quantity must be a positive integer');
  else if (!Object.values(entry.quantities).includes(quantity)) own.push(`Quantity ${quantity} is not documented for ${entry.canonical} in project 3916.53`);
  const diameter = entry.canonical === 'hettich_muff_43_d5' ? segment.match(/(?<!\p{L})d\s*[=-]?\s*(\d+)/iu)?.[1] : null;
  if (diameter && diameter !== '5') own.push(`Muff diameter D${diameter} is not confirmed; the documented diameter is D5`);
  issues.push(...own);
  const target = { product_type: resolved ? WALL_PANEL_TYPE : null, hardware_type: entry.canonical };
  const change = wallPanelChange('add_hardware', target, 'mounting_hardware', entry.canonical, entry.provenance, `Documented article ${entry.article}`, {
    quantity, article: entry.article, documented_quantities: entry.quantities,
    ...(resolved ? {} : { candidate_product_types: entry.product_types }),
  });
  change.validation = { state: own.length ? 'review' : 'valid', issues: own };
  return change;
}

function wallPanelMaterialChange(text, normalized, explicit, issues, missing) {
  const mdf = text.match(/(?<!\p{L})(?:мдф|mdf)\s*(\d+(?:[.,]\d+)?)/iu);
  const wood = /(?<!\p{L})wood(?!\p{L})/iu.test(text);
  const confirmedDecor = /wood\s*:?\s*8\s*пр\.?\s*4\s*-\s*1(?!\d)/iu.test(text);
  const candidates = Object.values(MATERIALS).filter(item => item.product_types?.includes(WALL_PANEL_TYPE));
  const target = { product_type: WALL_PANEL_TYPE };
  if (mdf) {
    const thickness = numberValue(mdf[1], null);
    const material = candidates.find(item => item.thickness === thickness);
    if (!material && !explicit) return null;
    const own = [];
    const veneer = /шпон/iu.test(text);
    const sanded = /шлиф/iu.test(text);
    if (!material) own.push(`MDF ${thickness} mm is not confirmed for ${WALL_PANEL_TYPE}`);
    else {
      const isVeneer = material.finish === 'veneer_one_side';
      if (isVeneer ? sanded : (veneer || wood)) own.push(`This finish is not confirmed for MDF ${thickness} mm`);
      if (/дв(?:ух|у)сторон/iu.test(text)) own.push('Only one-sided veneer is confirmed');
      if (isVeneer && wood && !confirmedDecor) own.push('Unknown decor is not substituted');
    }
    const reviewFields = [];
    if (material && !own.length) {
      if (material.decor && !confirmedDecor) reviewFields.push('decor');
      if (material.finish === 'sanded' && !sanded) reviewFields.push('finish');
      missing.push(...reviewFields);
    }
    issues.push(...own);
    const change = wallPanelChange('set_material', target, 'material', own.length ? mdf[0] : material.canonical, material?.provenance ?? null, own.length ? 'Material is not in the confirmed catalog' : 'Confirmed project material', reviewFields.length ? { review_fields: reviewFields } : {});
    change.validation = { state: own.length ? 'review' : 'valid', issues: own };
    return change;
  }
  if (wood && confirmedDecor) {
    missing.push('part_thickness');
    return wallPanelChange('set_material', target, 'decor', WALL_PANEL_DECOR, candidates[0].provenance, 'Decor is confirmed for MDF 20 mm and MDF 4 mm; thickness is required', { candidate_materials: candidates.filter(item => item.decor).map(item => item.canonical) });
  }
  const verb = /добавь|добавить|используй|использовать|задай|задать|установи|установить|измени|изменить|add|set/iu.test(text);
  if (verb && (wood || (/декор|decor/iu.test(text) && !findMaterial(normalized)))) {
    issues.push('Unknown decor is not substituted');
    const change = wallPanelChange('set_material', { product_type: explicit ? WALL_PANEL_TYPE : null }, 'decor', text.replace(/^\p{L}+\s+/u, ''), null, 'Decor is not in the confirmed catalog');
    change.validation = { state: 'review', issues: ['Unknown decor is not substituted'] };
    return change;
  }
  return null;
}

function wallPanelTrim(text, issues, missing) {
  const position = text.match(/(?<!\d)([1-5]-\d{1,2})(?!\d)/u)?.[1] ?? null;
  const documented = WALL_PANEL_POSITIONS.find(item => item.position === position) ?? null;
  const axes = [/ширин/iu.test(text) && 'width', /высот/iu.test(text) && 'height'].filter(Boolean);
  const own = [];
  if (!axes.length) missing.push('site_trim');
  if (!position) missing.push('panel_position');
  else if (!documented) own.push(`Position ${position} is not documented in project 3916.53`);
  else if (axes.some(axis => !documented.site_trim.includes(axis))) own.push(`Position ${position} has no documented on-site trim for: ${axes.filter(axis => !documented.site_trim.includes(axis)).join(', ')}`);
  if (new RegExp(`(${WP_NUMBER})\\s*(${WP_UNIT})`, 'iu').test(text)) own.push('Trim amount is not documented; it is determined on site');
  issues.push(...own);
  const change = wallPanelChange('trim_panel', { product_type: WALL_PANEL_TYPE, position }, 'site_trim', axes, documented?.provenance ?? { ...WALL_PANEL_DETAIL, row: 'I9:I14' }, 'On-site trim axes from the detailing sheet; no trim amount is implied', documented ? { catalog_matches: [documented] } : {});
  change.validation = { state: own.length ? 'review' : 'valid', issues: own };
  return change;
}

/** Project 3916.53 branch. Returns null when the command belongs to the older rules. */
function parseWallPanelCommand(command, normalized, type) {
  if (type && type !== WALL_PANEL_TYPE) return null;
  const explicit = type === WALL_PANEL_TYPE;
  const text = wallPanelText(normalized);
  const has = pattern => new RegExp(`(?<!\\p{L})(?:${pattern})(?!\\p{L})`, 'iu').test(text);
  const adding = has('добавь|добавить|add');
  const setting = has('установи|установить|задай|задать|измени|изменить|сделай|set|change');
  const placing = has('установи|установить|поставь|поставить|используй|использовать');
  const removing = has('удали|удалить|убери|убрать|remove');
  const creating = has('создай|создать|сделай|create');
  const showing = has('покажи|показать|выведи|show');
  const changes = [];
  const issues = [];
  const missing = [];
  const conflicts = [];
  const typeEntry = PRODUCT_TYPES[WALL_PANEL_TYPE];
  const target = { product_type: WALL_PANEL_TYPE };

  if (explicit && creating) {
    missing.push('overall_product_dimensions');
    changes.push(wallPanelChange('create_product', target, 'product_type', WALL_PANEL_TYPE, typeEntry.provenance, 'Create the confirmed wall panel system type', { review_fields: ['overall_product_dimensions'] }));
  } else if (explicit && has('тип|тип изделия|product type')) {
    changes.push(wallPanelChange('set_product_type', target, 'product_type', WALL_PANEL_TYPE, typeEntry.provenance, 'Explicit product type selection'));
  }

  const thicknessOnly = /толщин/iu.test(text) && setting && !adding;
  const trimming = /подреж|подрез/iu.test(text) && (/панел/iu.test(text) || explicit || /(?<!\d)[1-5]-\d{1,2}(?!\d)/u.test(text));
  let partSeen = false;
  if ((adding || removing || placing) && !thicknessOnly) {
    const parts = Object.values(PARTS).filter(part => part.product_types?.includes(WALL_PANEL_TYPE));
    const found = findOccurrences(text, [...parts.map(part => ['part', part]), ...Object.values(HARDWARE).map(entry => ['hardware', entry])]);
    // In "create X", "set the type to X" and "X: add ..." the first X names the product; it is not a part to add.
    const namesProduct = changes.some(change => ['create_product', 'set_product_type'].includes(change.intent));
    const actionIndex = text.search(/(?<!\p{L})(?:добав|установи|постав|использ|удали|убери|убрать|add|remove)/iu);
    const typeName = found.find(item => (namesProduct || item.index < actionIndex) && typeEntry.synonyms.includes(text.slice(item.index, item.end)));
    const occurrences = found.filter(item => item !== typeName);
    occurrences.forEach((item, i) => {
      partSeen = true;
      const segment = text.slice(item.end, occurrences[i + 1]?.index);
      const before = text.slice(occurrences[i - 1]?.end ?? 0, item.index);
      const quantity = wallPanelQuantity(before, segment);
      if (removing) {
        const resolved = explicit || item.entry.product_types.length === 1;
        if (!resolved) missing.push('product_type');
        changes.push(wallPanelChange('remove_part', { product_type: resolved ? WALL_PANEL_TYPE : null, part_type: item.entry.canonical }, null, true, item.entry.provenance, 'Explicit part removal proposal', { quantity }));
      } else if (item.kind === 'part') changes.push(wallPanelPart(item.entry, segment, quantity ?? 1, issues, missing, conflicts));
      else changes.push(wallPanelHardwareChange(item.entry, segment, quantity, explicit, issues, missing, conflicts));
    });
    if (removing && (adding || placing) && occurrences.length) issues.push('Adding and removing in one command is ambiguous');
  }

  const material = wallPanelMaterialChange(text, normalized, explicit, issues, missing);
  if (material) changes.push(material);

  if (thicknessOnly && (explicit || /толщин\p{L}*\s+(?:\p{L}+[-\s]+)*панел/iu.test(text))) {
    const value = measuredAfter(text, 'толщин\\p{L}*');
    const confirmed = value === 20;
    const own = [];
    if (value === null) missing.push('panel_thickness');
    else if (!confirmed) own.push(`Panel thickness ${value} mm is not confirmed for ${WALL_PANEL_TYPE}`);
    if (!explicit && !confirmed) missing.push('product_type');
    issues.push(...own);
    const change = wallPanelChange('set_thickness', { product_type: explicit || confirmed ? WALL_PANEL_TYPE : null }, 'panel_thickness', value, { ...WALL_PANEL_DETAIL, row: 'H9:H17' }, 'Wall and false panels are documented as 20 mm');
    change.unit = 'mm';
    change.validation = { state: own.length ? 'review' : 'valid', issues: own };
    changes.push(change);
  }

  if (trimming) changes.push(wallPanelTrim(text, issues, missing));

  if (explicit && !partSeen && !trimming) {
    for (const parameter of ['width', 'height', 'depth']) {
      const values = findAllNumbersAfter(text, PARAMETER_ALIASES[parameter]);
      for (const parsed of values) {
        const change = checkChange(makeChange('set_dimension', target, parameter, parsed.value, 'mm', 'wall_panel', `Normalized ${parameter} from text`, { provenance: typeEntry.provenance }));
        issues.push(...change.validation.issues, `Overall ${parameter} is not documented for ${WALL_PANEL_TYPE}`);
        changes.push(change);
      }
      if (new Set(values.map(item => item.value)).size > 1) conflicts.push({ parameter, values: values.map(item => item.value) });
    }
  }

  const hardwareScope = /крепеж|фурнитур|hardware/iu.test(text);
  if (showing && /спецификац|specification/iu.test(text) && (explicit || hardwareScope)) {
    if (!explicit) missing.push('product_type');
    if (explicit) conflicts.push(...(hardwareScope ? Object.values(HARDWARE).map(quantityConflict).filter(Boolean) : wallPanelDocumentedConflicts()));
    const items = hardwareScope
      ? Object.values(HARDWARE).map(({ canonical, article, quantities }) => ({ canonical, article, quantities }))
      : WALL_PANEL_POSITIONS;
    changes.push(wallPanelChange('show_specification', { product_type: explicit ? WALL_PANEL_TYPE : null }, hardwareScope ? 'mounting_hardware' : null, true, HARDWARE.muller_click_2.provenance, 'Read-only specification request', { specification_scope: hardwareScope ? 'hardware' : 'project', ...(explicit ? { items } : {}) }));
  }
  if (explicit && /конфликт|conflict/iu.test(text)) {
    conflicts.push(...wallPanelDocumentedConflicts());
    changes.push(wallPanelChange('show_conflicts', target, null, true, typeEntry.provenance, 'Read-only conflict report request'));
  }

  if (!changes.length) return explicit ? finalize(command, [], { unsupported: true, issues: [`No supported operation was recognized for ${WALL_PANEL_TYPE}`] }) : null;
  if (WP_MACHINING.test(text)) issues.push('Machining operations are not transferred: side, datum, tool, depth and coordinates need confirmation');
  if (WP_FOREIGN.test(text)) issues.push('Part of the command refers to items not confirmed for this product and was not interpreted');
  return buildResult(command, changes, issues, missing, conflicts);
}

function buildResult(command, changes, issues, missing, conflicts) {
  const review = issues.length || missing.length || conflicts.length;
  const single = changes.length === 1;
  const productTypes = new Set(changes.map(change => change.target.product_type));
  const pick = key => (single ? changes[0][key] : changes.map(change => change[key]));
  return {
    schema_version: COMMAND_SCHEMA_VERSION,
    command,
    status: review ? 'needs_review' : 'needs_confirmation',
    intent: single ? changes[0].intent : 'composite',
    target: single ? changes[0].target : { product_type: productTypes.size === 1 ? [...productTypes][0] : null },
    parameter: pick('parameter'),
    value: pick('value'),
    unit: pick('unit'),
    validation: { state: review ? 'review' : 'valid', conflicts, issues: [...new Set(issues)], missing: [...new Set(missing)] },
    proposed_change: changes,
    sources: [...new Map(changes.map(change => [JSON.stringify(change.source), change.source])).values()],
  };
}

const BATHROOM_TYPE = 'bathroom_cabinet';
const BC_FOREIGN = /стенов\p{L}*\s+панел|зеркал|mirror|светодиод|подсветк|неон|раковин|смесител|ящик|ручк|muller click|(?<!\p{L})(?:led|neon)(?!\p{L})/iu;
const BC_AXES = Object.freeze({ width: 'ширин\\p{L}*|width', height: 'высот\\p{L}*|height', depth: 'глубин\\p{L}*|depth' });

function bathroomText(text) {
  return wallPanelText(text)
    .replace(/6[.,]4\s*[xх×*]\s*50(?!\d)/giu, '6.4x50')
    .replace(/(?<![\d.,])4(?:[.,]0)?\s*[xх×*]\s*30(?!\d)/giu, '4x30')
    .replace(/tip\s+on/giu, 'tip-on');
}

function bathroomChange(intent, target, parameter, value, provenance, note, own = [], extra = {}) {
  const change = makeChange(intent, target, parameter, value, extra.unit ?? null, 'bathroom_cabinet', note, { provenance, ...extra });
  change.validation = { state: own.length ? 'review' : 'valid', issues: own };
  return change;
}

function readLabelled(text) {
  return Object.fromEntries(Object.entries(BC_AXES).map(([axis, pattern]) => [axis, measuredAfter(text, pattern)]).filter(([, value]) => value !== null));
}

function bathroomPartChange(part, segment, quantity, explicit, issues, missing, conflicts) {
  const candidates = BATHROOM_CABINET_POSITIONS.filter(item => item.part === part.canonical);
  const labelled = readLabelled(segment);
  const thickness = measuredAfter(segment, 'толщин\\p{L}*|thickness');
  const pair = Object.keys(labelled).length ? null : segment.match(WP_PAIR);
  const unit = pair && (pair[2] ?? pair[4]);
  const sizes = pair ? [numberValue(pair[1], pair[2] ?? unit), numberValue(pair[3], pair[4] ?? unit)] : Object.values(labelled);
  const own = [];
  const fits = item => {
    if (pair) return (sizes[0] === item.length && sizes[1] === item.width) || (sizes[0] === item.width && sizes[1] === item.length);
    return Object.entries(labelled).every(([axis, value]) => value === { [item.axes[0]]: item.length, [item.axes[1]]: item.width }[axis]);
  };
  const matches = sizes.length ? candidates.filter(item => fits(item) && (thickness === null || item.thickness === thickness)) : [];
  if (!explicit) missing.push('product_type');
  if (sizes.length < 2) missing.push('part_dimensions');
  if (sizes.some(value => value <= 0)) own.push('Part dimensions must be positive');
  if (sizes.length && !matches.length) own.push(`Size, thickness or orientation is not documented for ${part.canonical} in project 3916.62`);
  if (thickness !== null && !candidates.some(item => item.thickness === thickness)) own.push(`Thickness ${thickness} mm is not confirmed for ${part.canonical}`);
  if (!Number.isInteger(quantity) || quantity < 1) own.push('quantity must be a positive integer');
  const thicknesses = new Set(matches.map(item => item.thickness));
  if (sizes.length === 2 && thicknesses.size > 1) missing.push('part_thickness');
  if (matches.some(item => item.role)) {
    const spare = thicknesses.has(16);
    if (spare) {
      own.push('The 16 mm filler is a spare: use it only if the 19 mm filler does not fit on site');
      conflicts.push(BATHROOM_CABINET_CONFLICTS[1]);
    }
  }
  issues.push(...own);
  return bathroomChange('add_part', { product_type: explicit ? BATHROOM_TYPE : null, part_type: part.canonical }, 'assembly_unit', part.canonical, matches[0]?.provenance ?? part.provenance, `Documented ${part.canonical} of project 3916.62`, own, {
    quantity,
    ...(matches.length && sizes.length === 2 ? { dimensions: { [matches[0].axes[0]]: matches[0].length, [matches[0].axes[1]]: matches[0].width, unit: 'mm' } }
      : sizes.length ? { dimensions: pair ? { unordered: sizes, unit: 'mm' } : { ...labelled, unit: 'mm' } } : {}),
    ...(thickness !== null ? { part_thickness: thickness } : {}),
    ...(matches.length ? { catalog_matches: matches } : {}),
    ...(explicit ? {} : { candidate_product_types: [BATHROOM_TYPE] }),
  });
}

function bathroomHardwareChange(entry, segment, quantity, issues, missing, conflicts) {
  const own = [];
  if (entry.unresolved) {
    own.push(entry.unresolved);
    conflicts.push(BATHROOM_CABINET_CONFLICTS.find(item => item.item === entry.canonical));
  }
  if (quantity === null) missing.push('quantity');
  else if (!Number.isInteger(quantity) || quantity < 1) own.push('quantity must be a positive integer');
  else if (!Object.values(entry.quantities).includes(quantity)) own.push(`Quantity ${quantity} is not documented for ${entry.canonical} in project 3916.62`);
  const angle = segment.match(/(\d+)\s*(?:°|градус)/iu)?.[1];
  if (entry.opening_angle && angle && Number(angle) !== entry.opening_angle) own.push(`Hinge angle ${angle}° is not confirmed; the documented angle is ${entry.opening_angle}°`);
  const diameter = segment.match(/(?<!\p{L})d\s*[=-]?\s*(\d+)/iu)?.[1];
  if (entry.diameter && diameter && Number(diameter) !== entry.diameter) own.push(`Muff diameter D${diameter} is not confirmed; the documented diameter is D${entry.diameter}`);
  issues.push(...own);
  return bathroomChange('add_hardware', { product_type: BATHROOM_TYPE, hardware_type: entry.canonical }, 'mounting_hardware', entry.canonical, entry.provenance, `Documented article ${entry.article}`, own, { quantity, article: entry.article, documented_quantities: entry.quantities });
}

function bathroomMaterialChange(text, explicit, issues, missing, conflicts) {
  const board = text.match(/(?<!\p{L})(мдф|mdf|лдсп|дсп)(?!\p{L})\s*(\d+(?:[.,]\d+)?)?/iu);
  if (!board) return null;
  const mdf = /мдф|mdf/iu.test(board[1]);
  const w1100 = /(?<![\p{L}\d])w\s?1100(?!\d)/iu.test(text);
  if (!explicit && (mdf || !w1100)) return null;
  const own = [];
  const fields = [];
  const thickness = board[2] ? numberValue(board[2], null) : measuredAfter(text.slice(board.index), 'толщин\\p{L}*');
  const material = Object.values(MATERIALS).find(item => item.product_types?.includes(BATHROOM_TYPE) && item.thickness === thickness && item.canonical.startsWith(mdf ? 'mdf' : 'ldsp'));
  if (thickness === null) fields.push('part_thickness');
  else if (!material) own.push(`${board[1].toUpperCase()} ${thickness} mm is not confirmed for ${BATHROOM_TYPE}`);
  if (mdf) {
    const ral = text.match(/(?<!\p{L})ral\s*(\d{4})/iu)?.[1];
    if (!ral) fields.push('decor');
    else if (ral !== '3015') own.push('Unknown decor is not substituted');
    if (/шпон|шлиф|односторон/iu.test(text)) own.push('Only two-sided painted MDF is confirmed');
    own.push('Decor needs a decision: working documents say RAL 3015, the customer sketch says RAL 1034');
    conflicts.push(BATHROOM_CABINET_CONFLICTS[0]);
  } else if (!w1100) {
    if (/(?<![\p{L}\d])[whuf]\s?\d{3,4}(?!\d)/iu.test(text)) own.push('Unknown decor is not substituted');
    else fields.push('decor');
  }
  missing.push(...fields);
  issues.push(...own);
  const known = material && !own.includes('Unknown decor is not substituted') && !own.includes('Only two-sided painted MDF is confirmed');
  return bathroomChange('set_material', { product_type: BATHROOM_TYPE }, 'material', known ? material.canonical : board[0].trim(), material?.provenance ?? null, known ? 'Confirmed project material' : 'Material is not in the confirmed catalog', own, fields.length ? { review_fields: fields } : {});
}

function bathroomEdgeChange(text, edgeIndex, part, explicit, issues, missing) {
  const segment = text.slice(edgeIndex);
  const thickness = segment.match(/(?<!\d)(\d[.,]\d+)/u)?.[1];
  const value = thickness ? numberValue(thickness, null) : null;
  const edge = Object.values(EDGES).find(item => item.thickness === value) ?? null;
  const decor = segment.match(/(?<![\p{L}\d])[whuf]\s?\d{3,4}(?!\d)/iu)?.[0].replace(/\s/gu, '');
  if (!explicit && decor !== 'w1100') return null;
  const own = [];
  if (value === null) missing.push('edge_process');
  else if (!edge) own.push(`Edge ${value} mm is not confirmed for ${BATHROOM_TYPE}`);
  if (decor && decor !== 'w1100') own.push('Unknown decor is not substituted');
  if (!part) missing.push('part_type');
  else if (edge) {
    const positions = BATHROOM_CABINET_POSITIONS.filter(item => item.part === part.canonical);
    const bands = positions.flatMap(item => (item.edges ? [...item.edges.long, ...item.edges.short] : []));
    if (!bands.includes(value)) own.push(`Edge ${value} mm is not documented for ${part.canonical}`);
    else if (bands.some(item => item !== value)) missing.push('edge_side');
  }
  issues.push(...own);
  return bathroomChange('set_edge', { product_type: BATHROOM_TYPE, ...(part ? { part_type: part.canonical } : {}) }, 'edge_process', edge && !own.includes('Unknown decor is not substituted') ? edge.canonical : value, edge?.provenance ?? null, 'ABS edge band from the detailing sheet', own, edge ? { article: edge.article } : {});
}

/** Project 3916.62 branch. Returns null when the command belongs to the older rules. */
function parseBathroomCabinetCommand(command, normalized, type) {
  if (type && type !== BATHROOM_TYPE) return null;
  const explicit = type === BATHROOM_TYPE;
  if (!explicit && (WP_FOREIGN.test(normalized) || findPart(normalized) || findMaterial(normalized))) return null;
  const typeEntry = PRODUCT_TYPES[BATHROOM_TYPE];
  // The product name itself must not be read as a part, a dimension or a foreign item.
  const text = typeEntry.synonyms.reduce((value, alias) => value.replaceAll(alias, ' '), bathroomText(normalized));
  const has = pattern => new RegExp(`(?<!\\p{L})(?:${pattern})(?!\\p{L})`, 'iu').test(text);
  const adding = has('добавь|добавить|add');
  const setting = has('установи|установить|задай|задать|измени|изменить|сделай|set|change');
  const placing = has('установи|установить|поставь|поставить|используй|использовать');
  const removing = has('удали|удалить|убери|убрать|remove');
  const creating = has('создай|создать|сделай|create');
  const showing = has('покажи|показать|выведи|show');
  const target = { product_type: BATHROOM_TYPE };
  const changes = [];
  const issues = [];
  const missing = [];
  const conflicts = [];

  if (explicit && creating) {
    changes.push(bathroomChange('create_product', target, 'product_type', BATHROOM_TYPE, typeEntry.provenance, 'Create the confirmed bathroom cabinet type', [], { default_parameters: typeEntry.default_parameters }));
  } else if (explicit && has('тип|product type')) {
    changes.push(bathroomChange('set_product_type', target, 'product_type', BATHROOM_TYPE, typeEntry.provenance, 'Explicit product type selection'));
  }

  const parts = Object.values(PARTS).filter(part => part.product_types?.includes(BATHROOM_TYPE)).map(part => ['part', part]);
  const hardware = Object.values(BATHROOM_CABINET_HARDWARE).map(entry => ['hardware', explicit ? { ...entry, synonyms: [...entry.synonyms, ...entry.product_synonyms] } : entry]);
  const found = findOccurrences(text, [...parts, ...hardware]);
  const edgeIndex = text.search(/кромк|крайк|(?<!\p{L})edge/iu);
  const mounting = explicit && /креплен|закреп|зафиксир|mounting/iu.test(text) && /(?<!\p{L})(?:стен[аеуы]|пол[уа]?|wall|floor)(?!\p{L})/iu.test(text);
  const thicknessOnly = /толщин/iu.test(text) && setting && !adding;
  let partSeen = false;

  if ((adding || removing || placing) && !thicknessOnly && !mounting) {
    // Parts named after the edge word say where the edge goes; they are not added.
    const occurrences = found.filter(item => edgeIndex < 0 || item.index < edgeIndex);
    occurrences.forEach((item, i) => {
      partSeen = true;
      const end = occurrences[i + 1]?.index ?? (edgeIndex < 0 ? text.length : edgeIndex);
      const segment = text.slice(item.end, end);
      const quantity = wallPanelQuantity(text.slice(occurrences[i - 1]?.end ?? 0, item.index), segment);
      if (removing) {
        const resolved = explicit || item.kind === 'hardware';
        if (!resolved) missing.push('product_type');
        changes.push(bathroomChange('remove_part', { product_type: resolved ? BATHROOM_TYPE : null, part_type: item.entry.canonical }, null, true, item.entry.provenance, 'Explicit part removal proposal', [], { quantity }));
      } else if (item.kind === 'part') changes.push(bathroomPartChange(item.entry, segment, quantity ?? 1, explicit, issues, missing, conflicts));
      else changes.push(bathroomHardwareChange(item.entry, segment, quantity, issues, missing, conflicts));
    });
    if (removing && (adding || placing) && occurrences.length) issues.push('Adding and removing in one command is ambiguous');
  }

  if (adding || placing || setting) {
    if (edgeIndex >= 0) {
      const partItems = found.filter(item => item.kind === 'part');
      const edgePart = partItems.find(item => item.index > edgeIndex) ?? partItems.findLast(item => item.index < edgeIndex);
      const change = bathroomEdgeChange(text, edgeIndex, edgePart?.entry ?? null, explicit, issues, missing);
      if (change) changes.push(change);
    }
    const material = bathroomMaterialChange(text, explicit, issues, missing, conflicts);
    if (material) changes.push(material);
  }

  if (explicit && thicknessOnly && edgeIndex < 0) {
    partSeen = true;
    const value = measuredAfter(text, 'толщин\\p{L}*');
    const part = found.find(item => item.kind === 'part')?.entry ?? null;
    const positions = BATHROOM_CABINET_POSITIONS.filter(item => item.part === part?.canonical);
    const own = [];
    if (value === null) missing.push('part_thickness');
    if (!part) missing.push('part_type');
    else if (value !== null && !positions.some(item => item.thickness === value)) own.push(`Thickness ${value} mm is not confirmed for ${part.canonical}`);
    else if (new Set(positions.map(item => item.thickness)).size > 1) missing.push('panel_position');
    issues.push(...own);
    changes.push(bathroomChange('set_thickness', { ...target, ...(part ? { part_type: part.canonical } : {}) }, 'part_thickness', value, part?.provenance ?? typeEntry.provenance, 'Part thickness from the detailing sheet', own, { unit: 'mm' }));
  }

  if (explicit && !partSeen) {
    for (const [parameter, value] of Object.entries(readLabelled(text))) {
      const documented = typeEntry.default_parameters[parameter];
      const own = value === documented ? [] : [`Overall ${parameter} ${value} mm differs from the documented ${documented} mm`];
      const all = [...text.matchAll(new RegExp(`(?:${BC_AXES[parameter]})[^\\d-]{0,20}(${WP_NUMBER})\\s*(${WP_UNIT})?`, 'giu'))].map(match => numberValue(match[1], match[2]));
      if (new Set(all).size > 1) conflicts.push({ parameter, values: all });
      issues.push(...own);
      changes.push(bathroomChange('set_dimension', target, parameter, value, typeEntry.provenance, `Normalized ${parameter} from text`, own, { unit: 'mm' }));
    }
  }

  if (mounting) {
    const floor = /(?<!\p{L})(?:пол[уа]?|floor)(?!\p{L})/iu.test(text);
    const own = floor ? ['Floor mounting is not documented for bathroom_cabinet'] : [];
    if (!floor) missing.push('wall_fastener');
    issues.push(...own);
    changes.push(bathroomChange('set_mounting', target, 'mounting_type', floor ? 'floor' : 'wall', { file: '3916.62_Сборочные чертежи.pdf', page: 1, locator: 'зафиксировать к стене через заднюю стенку над верхней полкой' }, floor ? 'Floor mounting request' : 'Fix to the wall through the back panel above the upper shelf and cover the fastener with a self-adhesive cap', own));
  }

  if (explicit && showing && /спецификац|specification/iu.test(text)) {
    const hardwareScope = /крепеж|фурнитур|hardware/iu.test(text);
    const items = hardwareScope ? Object.values(BATHROOM_CABINET_HARDWARE).map(({ canonical, article, name, quantities }) => ({ canonical, article, name, quantities })) : BATHROOM_CABINET_POSITIONS;
    conflicts.push(...(hardwareScope ? BATHROOM_CABINET_CONFLICTS.slice(2) : BATHROOM_CABINET_CONFLICTS));
    changes.push(bathroomChange('show_specification', target, hardwareScope ? 'mounting_hardware' : null, true, typeEntry.provenance, 'Read-only specification request', [], { specification_scope: hardwareScope ? 'hardware' : 'project', items }));
  }
  if (explicit && /конфликт|conflict/iu.test(text)) {
    conflicts.push(...BATHROOM_CABINET_CONFLICTS);
    changes.push(bathroomChange('show_conflicts', target, null, true, typeEntry.provenance, 'Read-only conflict report request'));
  }

  if (!changes.length) return explicit ? finalize(command, [], { unsupported: true, issues: [`No supported operation was recognized for ${BATHROOM_TYPE}`] }) : null;
  if (WP_MACHINING.test(text)) issues.push('Machining operations are not transferred: side, datum, tool, depth and coordinates need confirmation');
  if (BC_FOREIGN.test(text)) issues.push('Part of the command refers to items not confirmed for this product and was not interpreted');
  return buildResult(command, changes, issues, missing, [...new Set(conflicts)]);
}

const DINING_TYPE = 'dining_panel';
const DP_POSITION = /(?<![\d.,-])(\d(?:\.\d){0,2}-\d{1,2})(?![\d-])/u;
const DP_RAL = /(?<!\p{L})ral\s*080[\s-]*80[\s-]*05(?!\d)/iu;
const DP_FOREIGN = /зеркал|mirror|неон|(?<!\p{L})(?:neon|ava)(?!\p{L})|ванн(?:ой|ую)|розетк|выключател|камен|(?<!\p{L})кий|полк|ручк/iu;

function diningText(text) {
  return bathroomText(text)
    .replace(/(?<![\d.,])8\s*[xх×*]\s*30(?!\d)/giu, '8x30')
    .replace(/(?<![\d.,])10\s*[xх×*]\s*2(?!\d)(?:\s*(?:мм|mm)(?!\p{L}))?/giu, '10x2')
    .replace(/(?<!\p{L})[pр]\s*-?\s*121\s*[tт]?\s*\(?\s*20\s*\)?\s*[bв](?!\p{L})/giu, 'p-121т(20)в');
}

function diningChange(intent, target, parameter, value, provenance, note, own = [], extra = {}) {
  const change = makeChange(intent, target, parameter, value, extra.unit ?? null, 'dining_panel', note, { provenance, ...extra });
  change.validation = { state: own.length ? 'review' : 'valid', issues: own };
  return change;
}

/** Adds the documented open questions for an item, or for the matched positions of a part. */
function addDiningQuestions(canonical, matches, own, conflicts) {
  for (const conflict of DINING_PANEL_CONFLICTS) {
    if (conflict.item !== canonical) continue;
    if (conflict.positions && !matches.some(item => conflict.positions.includes(item.position))) continue;
    own.push(conflict.question);
    conflicts.push(conflict);
  }
}

function diningPartChange(part, segment, quantity, explicit, issues, missing, conflicts) {
  const candidates = DINING_PANEL_POSITIONS.filter(item => item.part === part.canonical);
  const linear = candidates.every(item => item.width === null);
  const named = segment.match(DP_POSITION)?.[1] ?? null;
  const text = named ? segment.replace(named, ' ') : segment;
  const labelled = linear ? {} : readLabelled(text);
  const length = measuredAfter(text, 'длин\\p{L}*|length');
  const thickness = linear ? null : measuredAfter(text, 'толщин\\p{L}*|thickness');
  const pair = linear || length !== null || Object.keys(labelled).length ? null : text.match(WP_PAIR);
  const pairUnit = pair && (pair[2] ?? pair[4]);
  const first = linear && length === null ? text.match(new RegExp(`(${WP_NUMBER})\\s*(${WP_UNIT})`, 'iu')) : null;
  const linearLength = length ?? (first ? numberValue(first[1], first[2]) : null);
  const sizes = linear ? (linearLength === null ? [] : [linearLength])
    : pair ? [numberValue(pair[1], pair[2] ?? pairUnit), numberValue(pair[3], pair[4] ?? pairUnit)]
      : [...(length === null ? [] : [length]), ...Object.values(labelled)];
  const fitsSize = (item, size) => {
    if (linear) return size.length === linearLength;
    if (pair) return (sizes[0] === size.length && sizes[1] === size.width) || (sizes[0] === size.width && sizes[1] === size.length);
    // "длиной L и шириной W" follows the detailing sheet; without a length the words name directions on the wall.
    if (length !== null) return size.length === length && Object.entries(labelled).every(([axis, value]) => axis === 'width' && value === size.width);
    return Object.entries(labelled).every(([axis, value]) => value === { [item.axes[0]]: size.length, [item.axes[1]]: size.width }[axis]);
  };
  const byName = candidates.filter(item => item.position === named);
  const matches = (named ? byName : sizes.length ? candidates : [])
    .filter(item => (!sizes.length || fitsSize(item, item) || (item.blank && fitsSize(item, item.blank))) && (thickness === null || item.thickness === thickness));
  const complete = sizes.length >= (linear ? 1 : 2) || Boolean(byName.length);
  const resolved = explicit || Boolean(part.article);
  const own = [];
  if (!resolved) missing.push('product_type');
  if (named && !byName.length) own.push(`Position ${named} is not a documented ${part.canonical}`);
  if (!complete) missing.push(linear ? 'part_length' : 'part_dimensions');
  else if (matches.length > 1) missing.push('panel_position');
  if (sizes.some(value => value <= 0)) own.push('Part dimensions must be positive');
  if ((sizes.length || byName.length) && !matches.length) own.push(`Size, thickness or orientation is not documented for ${part.canonical} in project 3916.68,96`);
  if (thickness !== null && !candidates.some(item => item.thickness === thickness)) own.push(`Thickness ${thickness} mm is not confirmed for ${part.canonical}`);
  if (!Number.isInteger(quantity) || quantity < 1) own.push('quantity must be a positive integer');
  if (complete) {
    for (const conflict of matches.map(sizeConflict).filter(Boolean)) {
      conflicts.push(conflict);
      own.push(`Position ${conflict.position}: finished size ${conflict.values[0]} differs from CNC blank ${conflict.values[1]}`);
    }
  }
  addDiningQuestions(part.canonical, complete ? matches : [], own, conflicts);
  issues.push(...own);
  const match = complete ? matches[0] : null;
  const lighting = part.canonical === 'led_strip_2835';
  const dimensions = match ? (linear ? { length: match.length } : { [match.axes[0]]: match.length, [match.axes[1]]: match.width })
    : linear ? { length: linearLength } : pair ? { unordered: sizes } : { ...(length === null ? {} : { length }), ...labelled };
  return diningChange(lighting ? 'add_lighting' : 'add_part', { product_type: resolved ? DINING_TYPE : null, part_type: part.canonical }, lighting ? 'lighting_length' : 'assembly_unit', lighting ? match?.length ?? linearLength : part.canonical, match?.provenance ?? part.provenance, `Documented ${part.canonical} of project 3916.68,96`, own, {
    quantity,
    ...(lighting ? { unit: 'mm', lighting_type: 'led' } : {}),
    ...(part.article ? { article: part.article } : {}),
    ...(match || sizes.length ? { dimensions: { ...dimensions, unit: 'mm' } } : {}),
    ...(thickness !== null ? { part_thickness: thickness } : {}),
    ...(matches.length ? { catalog_matches: matches } : {}),
    ...(resolved ? {} : { candidate_product_types: [DINING_TYPE] }),
  });
}

function diningHardwareChange(entry, quantity, issues, missing, conflicts) {
  const own = [];
  addDiningQuestions(entry.canonical, [], own, conflicts);
  if (quantity === null) missing.push('quantity');
  else if (!Number.isInteger(quantity) || quantity < 1) own.push('quantity must be a positive integer');
  else if (!Object.values(entry.quantities).includes(quantity)) own.push(`Quantity ${quantity} is not documented for ${entry.canonical} in project 3916.68,96`);
  issues.push(...own);
  return diningChange('add_hardware', { product_type: DINING_TYPE, hardware_type: entry.canonical }, 'mounting_hardware', entry.canonical, entry.provenance, entry.article ? `Documented article ${entry.article}` : 'Documented without an article', own, { quantity, article: entry.article, documented_quantities: entry.quantities });
}

function diningMaterialChange(text, explicit, issues, missing) {
  const board = text.match(/(?<!\p{L})(мдф|mdf|лдсп|дсп)(?!\p{L})\s*(\d+(?:[.,]\d+)?)?/iu);
  if (!board) return null;
  const mdf = /мдф|mdf/iu.test(board[1]);
  const thickness = board[2] ? numberValue(board[2], null) : measuredAfter(text.slice(board.index), 'толщин\\p{L}*');
  const confirmedDecor = DP_RAL.test(text);
  if (!explicit && !(mdf && (confirmedDecor || thickness === 30))) return null;
  const own = [];
  const fields = [];
  const sanded = /шлиф/iu.test(text);
  const painted = confirmedDecor || /краш|окраш|фарбован|матов|(?<!\p{L})ral(?!\p{L})/iu.test(text);
  const candidates = Object.values(MATERIALS).filter(item => mdf && item.product_types?.includes(DINING_TYPE) && item.thickness === thickness);
  if (thickness === null) fields.push('part_thickness');
  else if (!candidates.length) own.push(`${board[1].toUpperCase()} ${thickness} mm is not confirmed for ${DINING_TYPE}`);
  if (sanded && painted) own.push('Sanded and painted MDF are different project materials');
  let material = null;
  if (candidates.length && !own.length) {
    const wanted = sanded ? 'sanded' : painted || candidates.length === 1 ? 'painted_matt_one_side' : null;
    if (!wanted) fields.push('finish');
    else {
      material = candidates.find(item => item.finish === wanted) ?? null;
      if (!material) own.push(`This finish is not confirmed for MDF ${thickness} mm`);
      else if (material.decor && !confirmedDecor) {
        if (/(?<!\p{L})ral\s*\d/iu.test(text)) own.push('Unknown decor is not substituted');
        else fields.push('decor');
      }
      if (/глянц|шпон/iu.test(text)) own.push('Only matt painted MDF is confirmed');
      if (/дв(?:ух|у)сторон/iu.test(text)) own.push('The material is listed as painted on one side; two-sided painting is noted only for the slope panels');
    }
  }
  missing.push(...fields);
  issues.push(...own);
  const known = material && !own.length;
  return diningChange('set_material', { product_type: DINING_TYPE }, 'material', known ? material.canonical : board[0].trim(), material?.provenance ?? null, known ? 'Confirmed project material' : 'Material is not in the confirmed catalog', own, fields.length ? { review_fields: fields } : {});
}

function diningTrimChange(text, issues, missing) {
  const position = text.match(DP_POSITION)?.[1] ?? null;
  const documented = DINING_PANEL_POSITIONS.find(item => item.position === position) ?? null;
  const axes = [/ширин/iu.test(text) && 'width', /высот/iu.test(text) && 'height', /глубин/iu.test(text) && 'depth'].filter(Boolean);
  const own = [];
  if (!axes.length) missing.push('site_trim');
  if (!position) missing.push('panel_position');
  else if (!documented) own.push(`Position ${position} is not documented in project 3916.68,96`);
  else {
    const extra = axes.filter(axis => !documented.site_trim.includes(axis));
    if (extra.length) own.push(`Position ${position} has no documented on-site trim for: ${extra.join(', ')}`);
  }
  if (new RegExp(`(${WP_NUMBER})\\s*(${WP_UNIT})`, 'iu').test(text)) own.push('Trim amount is not documented; it is determined on site');
  issues.push(...own);
  return diningChange('trim_panel', { product_type: DINING_TYPE, position }, 'site_trim', axes, documented?.provenance ?? { ...DINING_DETAIL, row: 'I65:I79' }, 'On-site trim axes from the detailing sheet; no trim amount is implied', own, documented ? { catalog_matches: [documented] } : {});
}

/**
 * Project 3916.68,96 branch. Without a product name it accepts only items that
 * no older project has; every other command returns null and goes to the older rules.
 */
function parseDiningPanelCommand(command, normalized, type) {
  if (type && type !== DINING_TYPE) return null;
  const explicit = type === DINING_TYPE;
  const typeEntry = PRODUCT_TYPES[DINING_TYPE];
  // The product name itself must not be read as a part; longer names go first.
  const names = [...typeEntry.synonyms].sort((a, b) => b.length - a.length);
  const source = diningText(normalized);
  const text = names.reduce((value, alias) => value.replaceAll(alias, ' '), source);
  const withNames = entry => (explicit ? { ...entry, synonyms: [...entry.synonyms, ...entry.product_synonyms] } : entry);
  const parts = Object.values(PARTS).filter(part => part.product_types?.includes(DINING_TYPE)).map(part => ['part', withNames(part)]);
  const found = findOccurrences(text, [...parts, ...Object.values(DINING_PANEL_HARDWARE).map(entry => ['hardware', withNames(entry)])]);
  const has = pattern => new RegExp(`(?<!\\p{L})(?:${pattern})(?!\\p{L})`, 'iu').test(text);
  const adding = has('добавь|добавить|add');
  const setting = has('установи|установить|задай|задать|измени|изменить|сделай|set|change');
  const placing = has('установи|установить|поставь|поставить|используй|использовать');
  const removing = has('удали|удалить|убери|убрать|remove');
  // The verb must be followed by the product name: 'для панели для столовой сделай красиво' creates nothing.
  const creating = new RegExp(`(?<!\\p{L})(?:создай|создать|сделай|create)\\s+(?:новую\\s+|новые\\s+|new\\s+|a\\s+)?(?:${names.join('|')})(?!\\p{L})`, 'iu').test(source);
  const showing = has('покажи|показать|выведи|show');
  const target = { product_type: DINING_TYPE };
  const changes = [];
  const issues = [];
  const missing = [];
  const conflicts = [];

  if (explicit && creating) {
    missing.push('width');
    issues.push(DINING_PANEL_CONFLICTS[0].question);
    conflicts.push(DINING_PANEL_CONFLICTS[0]);
    changes.push(diningChange('create_product', target, 'product_type', DINING_TYPE, typeEntry.provenance, 'Create the confirmed dining panel type', [], { default_parameters: typeEntry.default_parameters, review_fields: ['width'] }));
  } else if (explicit && has('тип|product type')) {
    changes.push(diningChange('set_product_type', target, 'product_type', DINING_TYPE, typeEntry.provenance, 'Explicit product type selection'));
  }

  const edgeIndex = text.search(/кромк|крайк|(?<!\p{L})edge/iu);
  const mounting = explicit && !adding && /креплен|закреп|зафиксир|mounting/iu.test(text) && /(?<!\p{L})(?:стен[аеуы]|пол[уа]?|wall|floor)(?!\p{L})/iu.test(text);
  const trimming = explicit && /подреж|подрез|урезать|урежь/iu.test(text);
  const thicknessOnly = /толщин/iu.test(text) && setting && !adding;
  let partSeen = false;

  if ((adding || removing || placing) && !thicknessOnly && !mounting && !trimming) {
    // Parts named after the edge word say where the edge goes; they are not added.
    const occurrences = found.filter(item => edgeIndex < 0 || item.index < edgeIndex);
    occurrences.forEach((item, i) => {
      partSeen = true;
      const end = occurrences[i + 1]?.index ?? (edgeIndex < 0 ? text.length : edgeIndex);
      const segment = text.slice(item.end, end);
      const quantity = wallPanelQuantity(text.slice(occurrences[i - 1]?.end ?? 0, item.index), segment);
      if (removing) {
        const resolved = explicit || Boolean(item.entry.article) || item.kind === 'hardware';
        if (!resolved) missing.push('product_type');
        changes.push(diningChange('remove_part', { product_type: resolved ? DINING_TYPE : null, part_type: item.entry.canonical }, null, true, item.entry.provenance, 'Explicit part removal proposal', [], { quantity }));
      } else if (item.kind === 'part') changes.push(diningPartChange(item.entry, segment, quantity ?? 1, explicit, issues, missing, conflicts));
      else changes.push(diningHardwareChange(item.entry, quantity, issues, missing, conflicts));
    });
    if (removing && (adding || placing) && occurrences.length) issues.push('Adding and removing in one command is ambiguous');
  }

  if (adding || placing || setting) {
    if (explicit && edgeIndex >= 0) {
      const own = ['No edge band is documented for this project: the CNC sheets list none on any MDF part'];
      issues.push(...own);
      changes.push(diningChange('set_edge', target, 'edge_process', text.slice(edgeIndex).trim(), { file: '3916.68,96_VP_МДФ 19мм шлифованый.pdf', locator: 'ОБРОБКА ТОРЦІВ: Ні' }, 'Edge band is not in the confirmed catalog', own));
    }
    const material = diningMaterialChange(text, explicit, issues, missing);
    if (material) changes.push(material);
  }

  if (explicit && thicknessOnly && edgeIndex < 0) {
    partSeen = true;
    const value = measuredAfter(found.reduceRight((rest, item) => rest.slice(0, item.index) + rest.slice(item.end), text), 'толщин\\p{L}*');
    const part = found.find(item => item.kind === 'part')?.entry ?? null;
    const own = [];
    if (value === null) missing.push('part_thickness');
    if (!part) missing.push('part_type');
    else if (value !== null && !DINING_PANEL_POSITIONS.some(item => item.part === part.canonical && item.thickness === value)) own.push(`Thickness ${value} mm is not confirmed for ${part.canonical}`);
    issues.push(...own);
    changes.push(diningChange('set_thickness', { ...target, ...(part ? { part_type: part.canonical } : {}) }, 'part_thickness', value, part?.provenance ?? typeEntry.provenance, 'Part thickness from the detailing sheet', own, { unit: 'mm' }));
  }

  if (trimming) changes.push(diningTrimChange(text, issues, missing));

  if (explicit && !partSeen && !trimming) {
    for (const [parameter, value] of Object.entries(readLabelled(text))) {
      const own = [];
      if (parameter === 'width') {
        own.push(DINING_PANEL_CONFLICTS[0].question);
        conflicts.push(DINING_PANEL_CONFLICTS[0]);
      } else if (parameter === 'depth') own.push(`Overall depth is not confirmed for ${DINING_TYPE}`);
      else if (value !== typeEntry.default_parameters.height) own.push(`Overall height ${value} mm differs from the documented ${typeEntry.default_parameters.height} mm`);
      const all = [...text.matchAll(new RegExp(`(?:${BC_AXES[parameter]})[^\\d-]{0,20}(${WP_NUMBER})\\s*(${WP_UNIT})?`, 'giu'))].map(match => numberValue(match[1], match[2]));
      if (new Set(all).size > 1) conflicts.push({ parameter, values: all });
      issues.push(...own);
      changes.push(diningChange('set_dimension', target, parameter, value, typeEntry.provenance, `Normalized ${parameter} from text`, own, { unit: 'mm' }));
    }
  }

  if (mounting) {
    const floor = /(?<!\p{L})(?:пол[уа]?|floor)(?!\p{L})/iu.test(text);
    const own = [];
    if (floor) own.push(`Floor mounting is not documented for ${DINING_TYPE}`);
    else addDiningQuestions('quick_mount_dowel', [], own, conflicts);
    issues.push(...own);
    changes.push(diningChange('set_mounting', target, 'mounting_type', floor ? 'floor' : 'wall', { file: '3916.68,96_Схема сборки.pdf', page: 3, locator: 'Дюбель быстрого монтажа (заказать относительно стены)' }, floor ? 'Floor mounting request' : 'The frame modules M1-M8 are fixed to the wall with quick-mount dowels', own));
  }

  if (explicit && showing && /спецификац|specification/iu.test(text)) {
    const hardwareScope = /крепеж|фурнитур|hardware/iu.test(text);
    const items = hardwareScope ? Object.values(DINING_PANEL_HARDWARE).map(({ canonical, article, name, quantities }) => ({ canonical, article, name, quantities })) : DINING_PANEL_POSITIONS;
    conflicts.push(...(hardwareScope ? DINING_PANEL_CONFLICTS.filter(conflict => conflict.item in DINING_PANEL_HARDWARE) : diningDocumentedConflicts()));
    changes.push(diningChange('show_specification', target, hardwareScope ? 'mounting_hardware' : null, true, typeEntry.provenance, 'Read-only specification request', [], { specification_scope: hardwareScope ? 'hardware' : 'project', items }));
  }
  if (explicit && /конфликт|conflict/iu.test(text)) {
    conflicts.push(...diningDocumentedConflicts());
    changes.push(diningChange('show_conflicts', target, null, true, typeEntry.provenance, 'Read-only conflict report request'));
  }

  if (!changes.length) return explicit ? finalize(command, [], { unsupported: true, issues: [`No supported operation was recognized for ${DINING_TYPE}`] }) : null;
  const rest = found.reduceRight((value, item) => value.slice(0, item.index) + ' '.repeat(item.end - item.index) + value.slice(item.end), text);
  if (WP_MACHINING.test(rest)) issues.push('Machining operations are not transferred: side, datum, tool, depth and coordinates need confirmation');
  const older = [...Object.values(PARTS).filter(part => !part.product_types?.includes(DINING_TYPE)), ...Object.values(HARDWARE), ...Object.values(BATHROOM_CABINET_HARDWARE)].map(entry => ['older', entry]);
  if (DP_FOREIGN.test(rest) || findOccurrences(rest, older).length) issues.push('Part of the command refers to items not confirmed for this product and was not interpreted');
  return buildResult(command, changes, issues, missing, [...new Set(conflicts)]);
}

function diningDocumentedConflicts() {
  return [...DINING_PANEL_CONFLICTS, ...DINING_PANEL_POSITIONS.map(sizeConflict).filter(Boolean)];
}

export function parseCommand(text) {
  if (typeof text !== 'string' || !text.trim()) return finalize(text, [], { unsupported: true, issues: ['Command text is required'] });
  const command = text.trim();
  const normalized = normalizedText(command);
  if (normalized.length > 500) return finalize(command, [], { unsupported: true, issues: ['Command must be 500 characters or shorter'] });

  const type = canonicalProductType(normalized);
  if (type?.unsupported) return finalize(command, [], { unsupported: true, issues: [type.message] });

  const diningResult = parseDiningPanelCommand(command, normalized, type?.value ?? null);
  if (diningResult) return diningResult;
  const wallPanelResult = parseWallPanelCommand(command, normalized, type?.value ?? null);
  if (wallPanelResult) return wallPanelResult;
  const bathroomResult = parseBathroomCabinetCommand(command, normalized, type?.value ?? null);
  if (bathroomResult) return bathroomResult;

  const changes = [];
  const target = { product_type: type?.value ?? 'wall_mirror' };
  if (type?.value && /(?:тип изделия|тип|product type)/iu.test(normalized) && !/создай|создать|create/iu.test(normalized)) {
    changes.push(makeChange('set_product_type', target, 'product_type', type.value, null, 'template', 'Explicit product type selection'));
  }
  const dimensions = ['width', 'height', 'depth', 'wall_width', 'part_width', 'part_height'];
  const dimensionVerb = /(?:установи|установить|сделай|задать|задай|измени|изменить|поставь|поставить|set|change)/iu.test(normalized);
  for (const parameter of dimensions) {
    const parsedValues = findAllNumbersAfter(normalized, PARAMETER_ALIASES[parameter]);
    for (const parsed of parsedValues) {
      const rule = target.product_type === 'girl_room_corner' ? 'girl_spec' : 'cad';
      changes.push(checkChange(makeChange('set_dimension', target, parameter, parsed.value, parsed.unit ?? 'mm', rule, `Normalized ${parameter} from text`, target.product_type === 'girl_room_corner' ? { provenance: { file: '3916.52_Спецификация раскроя на модель.xlsx', sheet: '3916.52_Деталировка на модель', row: 'детали и готовые размеры' } } : {})));
    }
  }

  if (/^(?:создай|создать|сделай|create)/iu.test(normalized) && type?.value) {
    const isWallMirror = type.value === 'wall_mirror';
    changes.push(checkChange(makeChange('create_product', target, 'product_type', type.value, null, isWallMirror ? 'template' : 'girl_spec', isWallMirror ? 'Create the approved wall_mirror template' : 'Create the confirmed Girl\'s Room Corner product type', {
      ...(isWallMirror ? { default_parameters: { width: 2000, height: 3270, wall_width: 2826 } } : { review_fields: ['overall_product_dimensions'] }),
      provenance: type.provenance,
    })));
    if (isWallMirror) {
      if (!changes.some(change => change.parameter === 'width')) changes.push(makeChange('create_product', target, 'width', 2000, 'mm', 'template', 'Approved product width'));
      if (!changes.some(change => change.parameter === 'height')) changes.push(makeChange('create_product', target, 'height', 3270, 'mm', 'template', 'Approved product height'));
    }
  }

  if (/добавь|добавить|add/iu.test(normalized) && /зеркал|mirror/iu.test(normalized)) {
    const parsed = findParameter(normalized, 'part_thickness');
    const thickness = parsed?.value ?? null;
    changes.push(checkChange(makeChange('add_part', { ...target, part_type: 'mirror' }, 'part_thickness', thickness, parsed?.unit ?? 'mm', 'materials', 'Mirror thickness from the project specification', { material: 'mirror_4mm' })));
  } else if (/добавь|добавить|add/iu.test(normalized) && /led|светодиод|подсветк/iu.test(normalized)) {
    const parsed = findParameter(normalized, 'lighting_length') ?? parseNumberAt(normalized);
    const quantity = extractQuantity(normalized) ?? 1;
    changes.push(checkChange(makeChange('add_lighting', { ...target, lighting_type: 'led' }, 'lighting_length', parsed?.value ?? null, parsed?.unit ?? 'mm', 'lighting', 'LED segment length is confirmed; color temperature remains review-only', {
      quantity, lighting_type: 'led', review_fields: ['color_temperature'],
    })));
  } else if (/добавь|добавить|add/iu.test(normalized)) {
    const part = findPart(normalized);
    if (part) {
      const quantity = extractQuantity(normalized) ?? part.quantity ?? 1;
      const mountingPart = part.canonical === 'mounting_rail';
      const componentTarget = target.product_type === 'wall_mirror' ? { product_type: 'girl_room_corner', part_type: part.canonical } : { ...target, part_type: part.canonical };
      changes.push(makeChange(mountingPart ? 'set_mounting' : 'add_part', componentTarget, mountingPart ? 'mounting_rail' : 'assembly_unit', part.canonical, null, mountingPart ? 'girl_hardware' : 'girl_assembly', `Confirmed ${part.canonical} component`, { quantity, provenance: part.provenance }));
    }
  }

  if (/(удали|удалить|remove)/iu.test(normalized)) {
    const partType = /зеркал|mirror/iu.test(normalized) ? 'mirror' : /led|светодиод|подсветк/iu.test(normalized) ? 'led' : null;
    if (partType) changes.push(makeChange('remove_part', { ...target, part_type: partType }, null, true, null, 'template', 'Explicit part removal proposal'));
  }

  if (/(установи|установить|задать|задай|измени|изменить|set)/iu.test(normalized) && /толщин/iu.test(normalized) && !/добавь|добавить|add/iu.test(normalized)) {
    const parsed = findParameter(normalized, 'part_thickness');
    changes.push(checkChange(makeChange('set_thickness', target, 'part_thickness', parsed?.value ?? null, parsed?.unit ?? 'mm', 'materials', 'Explicit thickness change proposal')));
  }

  const material = findMaterial(normalized);
  if (material?.unknown) {
    changes.push(makeChange('set_material', target, 'material', material.unknown, null, 'materials', 'Material is not in the confirmed catalog'));
    return finalize(command, changes, { needsReview: true, issues: ['Unknown material is not substituted'] });
  }
  if (material && !(material.canonical === 'mirror_4mm' && changes.some(change => ['add_part', 'remove_part'].includes(change.intent) && change.target.part_type === 'mirror')) && !(changes.some(change => change.intent === 'set_product_type'))) {
    const materialTarget = material.source.includes('3916.52') && target.product_type === 'wall_mirror' ? { product_type: 'girl_room_corner' } : target;
    changes.push(makeChange('set_material', materialTarget, 'material', material.canonical, null, material.source.includes('3916.52') ? 'girl_spec' : 'materials', 'Confirmed project material', { provenance: material.provenance, material: material.canonical }));
  }

  if (/креплен|крепление|mounting/iu.test(normalized)) {
    const floor = /пол|floor/iu.test(normalized);
    changes.push(makeChange('set_mounting', target, 'mounting_type', floor ? 'floor' : 'wall', null, 'restrictions', floor ? 'Floor mounting is forbidden for this template' : 'Wall mounting target'));
  }

  const temperature = findParameter(normalized, 'color_temperature');
  if (temperature) {
    changes.push(makeChange('set_material', { ...target, lighting_type: 'led' }, 'color_temperature', temperature.value, temperature.unit ?? 'K', 'lighting', 'Color temperature is present in the project but requires review', { review_required: true }));
  }

  if (/покажи|показать|выведи/iu.test(normalized) && /спецификац|specification/iu.test(normalized)) changes.push(makeChange('show_specification', target, null, true, null, 'template', 'Read-only specification request'));
  if (/конфликт|conflict/iu.test(normalized)) changes.push(makeChange('show_conflicts', target, null, true, null, 'restrictions', 'Read-only conflict report request'));

  if (!changes.length) return finalize(command, [], { unsupported: true, issues: ['No supported intent or parameter was recognized'] });
  const hasUnsupportedMaterial = changes.some(change => change.intent === 'set_material' && !MATERIALS[change.value]);
  const floorForbidden = changes.some(change => change.parameter === 'mounting_type' && change.value === 'floor');
  const nonTemplateDimensions = changes.some(change => ['width', 'height'].includes(change.parameter) && !((change.parameter === 'width' && change.value === 2000) || (change.parameter === 'height' && change.value === 3270)));
  const reviewRequired = changes.some(change => change.review_required || change.review_fields?.length);
  const issues = [];
  if (floorForbidden) issues.push('Floor mounting is forbidden for wall_mirror');
  if (nonTemplateDimensions) issues.push('Dimension differs from the confirmed 2000 x 3270 template and needs review');
  if (hasUnsupportedMaterial) issues.push('Unknown material is not substituted');
  return finalize(command, changes, { needsReview: floorForbidden || nonTemplateDimensions || hasUnsupportedMaterial || reviewRequired, issues });
}

export function normalizeMeasurement(value, unit = 'mm') {
  const normalizedUnit = unit.toLocaleLowerCase('ru-RU');
  if (!(normalizedUnit in UNIT_FACTORS)) throw new Error(`Unsupported unit: ${unit}`);
  const result = numberValue(value, normalizedUnit);
  if (!Number.isFinite(result)) throw new Error(`Invalid measurement: ${value}`);
  return { value: result, unit: 'mm' };
}

export function getCommandLibrary() {
  return { schema_version: COMMAND_SCHEMA_VERSION, intents: INTENTS, parameters: PARAMETERS, product_types: PRODUCT_TYPES, materials: MATERIALS, parts: PARTS, mounting_nodes: MOUNTING_NODES, hardware: HARDWARE, wall_panel_positions: WALL_PANEL_POSITIONS, edges: EDGES, bathroom_cabinet_positions: BATHROOM_CABINET_POSITIONS, bathroom_cabinet_hardware: BATHROOM_CABINET_HARDWARE, bathroom_cabinet_conflicts: BATHROOM_CABINET_CONFLICTS, dining_panel_positions: DINING_PANEL_POSITIONS, dining_panel_hardware: DINING_PANEL_HARDWARE, dining_panel_fluting: DINING_PANEL_FLUTING, dining_panel_conflicts: DINING_PANEL_CONFLICTS, parameter_aliases: PARAMETER_ALIASES, units: UNIT_FACTORS, sources: SOURCES };
}
