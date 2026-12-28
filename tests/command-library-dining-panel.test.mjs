import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  DINING_PANEL_CONFLICTS, DINING_PANEL_FLUTING, DINING_PANEL_HARDWARE, DINING_PANEL_POSITIONS, HARDWARE, MATERIALS, PARTS,
  getCommandLibrary, parseCommand,
} from '../ai/command-library.mjs';

const TYPE = 'dining_panel';
const FOR = 'Для панели для столовой ';

/** Parses a command that must yield exactly one proposed change. */
function parseSingle(command, status, intent) {
  const result = parseCommand(command);
  assert.equal(result.status, status, command);
  assert.equal(result.intent, intent, command);
  assert.equal(result.proposed_change.length, 1, command);
  return { result, change: result.proposed_change[0] };
}

test('dining panel is recognised by name, but creation waits for the overall width', () => {
  for (const command of ['Создай панель для столовой', 'Создай стеновые панели для столовой', 'Create dining panel']) {
    const { result, change } = parseSingle(command, 'needs_review', 'create_product');
    assert.equal(result.target.product_type, TYPE);
    assert.deepEqual(result.validation.missing, ['width']);
    assert.deepEqual(result.validation.conflicts[0].values, [4226, 4401]);
    assert.deepEqual(change.default_parameters, { height: 3613 });
  }
  assert.equal(parseSingle('Установи тип изделия панель для столовой', 'needs_confirmation', 'set_product_type').result.value, TYPE);
});

test('only the documented overall height is confirmed', () => {
  const height = parseSingle(`${FOR}установи высоту 361,3 см`, 'needs_confirmation', 'set_dimension').result;
  assert.deepEqual([height.parameter, height.value, height.unit], ['height', 3613, 'mm']);
  for (const command of ['установи высоту 3600 мм', 'установи ширину 4226 мм', 'установи ширину 4401 мм', 'установи глубину 80 мм']) {
    parseSingle(FOR + command, 'needs_review', 'set_dimension');
  }
});

test('documented parts resolve to their position, size and direction', () => {
  for (const [command, part, position, dimensions] of [
    ['добавь шину для навески 2200 на 257 мм', 'hanging_rail', '1.1.1-16', { height: 2200, width: 257, unit: 'mm' }],
    ['добавь шину для навески длиной 1403 мм и шириной 562 мм', 'hanging_rail', '1.1.4-24', { height: 1403, width: 562, unit: 'mm' }],
    ['добавь шину для навески 1.1.1-15', 'hanging_rail', '1.1.1-15', { height: 2200, depth: 44.5, unit: 'mm' }],
    ['добавь стеновую панель высотой 175 мм и шириной 2266 мм', 'dining_wall_panel', '5.1-69', { height: 175, width: 2266, unit: 'mm' }],
    ['добавь плинтус теневого шва 859 мм', 'shadow_plinth', '2.1-42', { length: 859, unit: 'mm' }],
    ['добавь профиль INSIDE 2519 мм, количество 2', 'led_profile_inside', '2-52', { length: 2519, unit: 'mm' }],
    ['добавь радиатор LED 1073 мм, количество 2', 'led_heatsink', '2-50', { length: 1073, unit: 'mm' }],
  ]) {
    const { change } = parseSingle(FOR + command, 'needs_confirmation', 'add_part');
    assert.equal(change.value, part, command);
    assert.deepEqual(change.catalog_matches.map(item => item.position), [position], command);
    assert.deepEqual(change.dimensions, dimensions, command);
    assert.equal(change.target.product_type, TYPE);
  }
  assert.equal(parseCommand(`${FOR}добавь профиль INSIDE 2519 мм, количество 2`).proposed_change[0].quantity, 2);
});

test('incomplete, unknown, swapped or ambiguous part data needs review', () => {
  for (const command of ['добавь откос', 'добавь шину для навески 2000 на 257 мм', 'добавь стеновую панель высотой 2266 мм и шириной 175 мм', 'добавь шину для навески 2200 на 257 мм толщиной 16 мм', 'добавь шину для навески 9-99', 'добавь шину для навески 2200 на 257 мм, количество 0', 'добавь плинтус 860 мм']) {
    parseSingle(FOR + command, 'needs_review', 'add_part');
  }
  const { result, change } = parseSingle(`${FOR}добавь шину для навески 2200 на 44,5 мм`, 'needs_review', 'add_part');
  assert.deepEqual(result.validation.missing, ['panel_position']);
  assert.equal(change.catalog_matches.length, 6);
});

test('a CNC blank larger than the finished part is never chosen silently', () => {
  for (const [command, position] of [['добавь стеновую панель 1073 на 621 мм', '5-62'], ['добавь стеновую панель 1103 на 621 мм', '5-62'], ['добавь фрезерованную панель 1073 на 820 мм', '2.2-47'], ['добавь откос 2266 на 188 мм', '3-56']]) {
    const { result, change } = parseSingle(FOR + command, 'needs_review', 'add_part');
    assert.equal(change.catalog_matches[0].position, position);
    assert.ok(result.validation.conflicts.some(item => item.position === position), command);
  }
});

test('open project questions stay attached to their items', () => {
  for (const [command, intent, values] of [
    ['добавь фрезерованную панель 2540 на 820 мм', 'add_part', [28, 18]],
    ['добавь стеновую панель 2519 на 621 мм', 'add_part', ['вывести на панель', null]],
    ['добавь плинтус 612,5 мм', 'add_part', ['Чёрный', 'пофарбувати']],
    ['добавь откос 4-58', 'add_part', ['одностор.', 'покраска двухсторонняя']],
    ['добавь LED-ленту 1073 мм', 'add_lighting', ['197173: 140 LEDs/m, 24V', '84718: 120 LEDs/m, 12V']],
    ['добавь конфирматы 6,4х50, количество 220', 'add_hardware', ['60837', '190258']],
    ['добавь дюбели быстрого монтажа, количество 79', 'add_hardware', [null]],
  ]) {
    const { result } = parseSingle(FOR + command, 'needs_review', intent);
    assert.ok(result.validation.conflicts.some(item => JSON.stringify(item.values) === JSON.stringify(values)), command);
  }
});

test('materials need the documented thickness, finish and decor', () => {
  for (const [command, value] of [['МДФ 19 мм шлифованный', 'mdf_19_sanded'], ['МДФ 19 мм матовый RAL 080-80-05', 'mdf_19_painted_ral0808005'], ['МДФ 30 мм RAL 080 80 05', 'mdf_30_painted_ral0808005']]) {
    assert.equal(parseSingle(`${FOR}используй ${command}`, 'needs_confirmation', 'set_material').result.value, value);
  }
  assert.deepEqual(parseSingle(`${FOR}используй МДФ 19 мм`, 'needs_review', 'set_material').result.validation.missing, ['finish']);
  assert.deepEqual(parseSingle(`${FOR}используй МДФ 30 мм`, 'needs_review', 'set_material').result.validation.missing, ['decor']);
  for (const command of ['МДФ 30 мм RAL 3015', 'МДФ 16 мм шлифованный', 'МДФ 30 мм шлифованный', 'ДСП 19 мм', 'МДФ 19 мм глянцевый RAL 080-80-05', 'МДФ 19 мм двухсторонний RAL 080-80-05']) {
    parseSingle(`${FOR}используй ${command}`, 'needs_review', 'set_material');
  }
});

test('no edge band is invented and thickness follows the detailing sheet', () => {
  for (const command of ['установи кромку 0,8 мм на откос', 'добавь кромку ABS 2 мм']) parseSingle(FOR + command, 'needs_review', 'set_edge');
  for (const [command, status] of [['фрезерованной панели 30 мм', 'needs_confirmation'], ['откоса 19 мм', 'needs_confirmation'], ['откоса 16 мм', 'needs_review'], ['стеновой панели 30 мм', 'needs_review']]) {
    parseSingle(`${FOR}установи толщину ${command}`, status, 'set_thickness');
  }
});

test('hardware quantities must match a project document', () => {
  for (const [command, value] of [['шканты 8х30, количество 170', 'dowel_8x30_muller'], ['стяжки Rastex 15/18, количество 20', 'rastex_15_18'], ['дюбели Twister, количество 15', 'twister_du232'], ['клеммы WAGO 221-412, количество 4', 'wago_221_412']]) {
    const { change } = parseSingle(`Добавь ${command}`, 'needs_confirmation', 'add_hardware');
    assert.equal(change.value, value);
    assert.equal(change.target.product_type, TYPE);
  }
  parseSingle('Добавь шканты 8х30, количество 200', 'needs_review', 'add_hardware');
  assert.deepEqual(parseSingle('Добавь шканты 8х30', 'needs_review', 'add_hardware').result.validation.missing, ['quantity']);
});

test('mounting and on-site trimming keep undocumented choices open', () => {
  assert.equal(parseSingle(`${FOR}закрепи к стене`, 'needs_review', 'set_mounting').result.value, 'wall');
  assert.equal(parseSingle(`${FOR}закрепи к полу`, 'needs_review', 'set_mounting').result.value, 'floor');
  assert.deepEqual(parseSingle(`${FOR}подрежь панель 5-64 по высоте и ширине`, 'needs_confirmation', 'trim_panel').result.value, ['width', 'height']);
  for (const command of ['подрежь панель 5-63 по высоте', 'подрежь 2.2-47 по высоте', 'подрежь панель 5-64 по высоте на 30 мм', 'подрежь панель по высоте', 'подрежь 9-99 по высоте']) {
    parseSingle(FOR + command, 'needs_review', 'trim_panel');
  }
});

test('a generic part without a product name does not pick this project', () => {
  for (const command of ['Добавь шину для навески 2200 на 257 мм', 'Добавь фрезерованную панель 2540 на 820 мм', 'Удали откосы']) {
    const result = parseCommand(command);
    assert.equal(result.status, 'needs_review', command);
    assert.equal(result.target.product_type, null, command);
    assert.ok(result.validation.missing.includes('product_type'), command);
  }
});

test('commands of the older products keep their product type', () => {
  for (const [command, product] of [
    ['Создай систему стеновых панелей', 'wall_panel_system'], ['Создай шкаф для ванной', 'bathroom_cabinet'], ['Создай уголок комнаты девочки', 'girl_room_corner'],
    ['Добавь монтажную шину', 'girl_room_corner'], ['Добавь конфирматы 6,4х50, количество 50', 'bathroom_cabinet'], ['Используй МДФ 19', 'wall_mirror'],
  ]) assert.equal(parseCommand(command).target.product_type, product, command);
  for (const command of ['Для системы стеновых панелей добавь откос', 'Для шкафа для ванной добавь шину для навески 2200 на 257 мм']) {
    assert.equal(JSON.stringify(parseCommand(command)).includes(TYPE), false, command);
  }
  const mixed = parseCommand('Добавь шканты 8х30, количество 170 и зеркало');
  assert.equal(mixed.status, 'needs_review');
  assert.ok(mixed.validation.issues.some(issue => issue.includes('was not interpreted')));
});

test('unknown operations are unsupported and machining is not transferred', () => {
  for (const command of ['просверли отверстия', 'добавь полку', 'сделай красиво']) assert.equal(parseCommand(FOR + command).status, 'unsupported_command', command);
  const { result } = parseSingle(`${FOR}добавь шину для навески 2200 на 257 мм и просверли отверстия`, 'needs_review', 'add_part');
  assert.ok(result.validation.issues.some(issue => issue.startsWith('Machining operations are not transferred')));
});

test('read-only requests return the project catalog and all open questions', () => {
  const project = parseSingle('Покажи спецификацию панели для столовой', 'needs_review', 'show_specification').change;
  assert.equal(project.items.length, 71);
  assert.equal(parseSingle('Покажи спецификацию крепежа панели для столовой', 'needs_review', 'show_specification').change.items.length, 6);
  const { result } = parseSingle('Покажи конфликты панели для столовой', 'needs_review', 'show_conflicts');
  const sizes = DINING_PANEL_POSITIONS.filter(item => item.blank);
  assert.equal(sizes.length, 12);
  assert.equal(result.validation.conflicts.length, DINING_PANEL_CONFLICTS.length + sizes.length);
});

test('catalog is consistent, has provenance and is not mutated by commands', async () => {
  const before = JSON.stringify(getCommandLibrary());
  const positions = DINING_PANEL_POSITIONS.map(item => item.position);
  assert.equal(new Set(positions).size, positions.length);
  for (const item of DINING_PANEL_POSITIONS) {
    assert.ok(PARTS[item.part].product_types.includes(TYPE), item.position);
    if (item.material) assert.equal(MATERIALS[item.material].thickness, item.thickness, item.position);
    assert.ok(item.provenance.file && item.provenance.row, item.position);
  }
  assert.equal(DINING_PANEL_FLUTING.spacing.reduce((sum, value) => sum + value, 0), 820);
  assert.equal(Object.keys(HARDWARE).length, 6);
  for (const entry of Object.values(DINING_PANEL_HARDWARE)) assert.ok(entry.provenance.file && entry.source, entry.canonical);
  const schema = JSON.parse(await readFile(new URL('../ai/command-result.schema.json', import.meta.url), 'utf8'));
  for (const command of ['Создай панель для столовой', `${FOR}добавь откос 4-58`, `${FOR}добавь шканты 8х30, количество 170`, `${FOR}используй МДФ 19 мм`, `${FOR}просверли отверстия`]) {
    const result = parseCommand(command);
    for (const key of schema.required) assert.ok(key in result, `${key}: ${command}`);
    assert.ok(schema.properties.status.enum.includes(result.status));
    if (result.status === 'needs_confirmation') for (const change of result.proposed_change) assert.ok(change.source.provenance.file, command);
  }
  assert.equal(JSON.stringify(getCommandLibrary()), before);
  const report = await readFile(new URL('../reports/3916.68-96-command-library-extension.md', import.meta.url), 'utf8');
  assert.match(report, /^## Provenance$/m);
});
