import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  BATHROOM_CABINET_CONFLICTS, BATHROOM_CABINET_HARDWARE, BATHROOM_CABINET_POSITIONS, EDGES, MATERIALS, PARTS,
  getCommandLibrary, parseCommand,
} from '../ai/command-library.mjs';

const TYPE = 'bathroom_cabinet';
const FOR = 'Для шкафа для ванной ';

/** Parses a command that must yield exactly one proposed change. */
function parseSingle(command, status, intent) {
  const result = parseCommand(command);
  assert.equal(result.status, status, command);
  assert.equal(result.intent, intent, command);
  assert.equal(result.proposed_change.length, 1, command);
  return { result, change: result.proposed_change[0] };
}

test('bathroom cabinet is created with the documented overall size', () => {
  for (const command of ['Создай шкаф для ванной', 'Создай шкаф для ванной комнаты девочки', "Create girl's room bathroom cabinet"]) {
    const { result, change } = parseSingle(command, 'needs_confirmation', 'create_product');
    assert.equal(result.target.product_type, TYPE);
    assert.deepEqual(change.default_parameters, { width: 1063, height: 1499, depth: 209 });
    assert.equal(change.source.provenance.file, '3916.62_Сборочные чертежи.pdf');
  }
  assert.equal(parseSingle('Установи тип изделия шкаф для ванной', 'needs_confirmation', 'set_product_type').result.value, TYPE);
});

test('generic cabinets and tumbas are still not replaced by the bathroom cabinet', () => {
  for (const command of ['Создай шкаф', 'Create cabinet', 'Создай тумбу для ванной', 'Создай шкаф и шкаф для ванной', 'Создай шкафчик']) {
    assert.equal(parseCommand(command).status, 'unsupported_command', command);
  }
});

test('overall dimensions are confirmed only at their documented values', () => {
  const result = parseCommand(`${FOR}установи ширину 1063 мм, высоту 149,9 см и глубину 209 мм`);
  assert.equal(result.status, 'needs_confirmation');
  assert.deepEqual(result.parameter, ['width', 'height', 'depth']);
  assert.deepEqual(result.value, [1063, 1499, 209]);
  assert.equal(parseCommand(`${FOR}установи ширину 1000 мм`).status, 'needs_review');
  const conflict = parseCommand(`${FOR}установи ширину 1063 мм и ширину 1000 мм`);
  assert.deepEqual(conflict.validation.conflicts, [{ parameter: 'width', values: [1063, 1000] }]);
});

test('documented parts resolve to their position, size and material', () => {
  for (const [command, part, positions, dimensions] of [
    ['добавь полку 1007 на 167,5 мм, количество 2', 'cabinet_shelf', ['1.6'], { width: 1007, depth: 167.5, unit: 'mm' }],
    ['добавь дно 1007 на 167,5 мм', 'cabinet_bottom', ['1.1'], { width: 1007, depth: 167.5, unit: 'mm' }],
    ['добавь верх 1007 на 167,5 мм', 'cabinet_top', ['1.4'], { width: 1007, depth: 167.5, unit: 'mm' }],
    ['добавь боковину 1480 на 186 мм', 'cabinet_side', ['1.2', '1.3'], { height: 1480, depth: 186, unit: 'mm' }],
    ['добавь заднюю стенку 1007 на 1480 мм', 'cabinet_back', ['1.5'], { height: 1480, width: 1007, unit: 'mm' }],
    ['добавь фасад высотой 1474 мм и шириной 517 мм', 'cabinet_door', ['0.6'], { height: 1474, width: 517, unit: 'mm' }],
    ['добавь фальш-панель 1499 на 209 мм', 'cabinet_false_panel', ['0.4', '0.5'], { height: 1499, depth: 209, unit: 'mm' }],
    ['добавь филлер 1043 на 100 мм толщиной 19 мм', 'cabinet_false_panel', ['0.3'], { width: 1043, depth: 100, unit: 'mm' }],
  ]) {
    const { change } = parseSingle(FOR + command, 'needs_confirmation', 'add_part');
    assert.equal(change.value, part, command);
    assert.deepEqual(change.catalog_matches.map(item => item.position), positions, command);
    assert.deepEqual(change.dimensions, dimensions, command);
    assert.equal(change.target.product_type, TYPE);
  }
  assert.equal(parseCommand(`${FOR}добавь полку 1007 на 167,5 мм, количество 2`).proposed_change[0].quantity, 2);
});

test('incomplete, unknown or swapped part data needs review', () => {
  for (const command of ['добавь полку', 'добавь полку 900 на 167,5 мм', 'добавь фасад высотой 517 мм и шириной 1474 мм', 'добавь полку шириной 1007 мм', 'добавь полку 1007 на 167,5 мм толщиной 16 мм', 'добавь полку 1007 на 167,5 мм, количество 0']) {
    parseSingle(FOR + command, 'needs_review', 'add_part');
  }
  const { result } = parseSingle('Добавь полку 1007 на 167,5 мм', 'needs_review', 'add_part');
  assert.deepEqual(result.validation.missing, ['product_type']);
  assert.equal(result.target.product_type, null);
});

test('the choice between the 19 mm filler and the 16 mm spare stays open', () => {
  const open = parseSingle(`${FOR}добавь филлер 1043 на 100 мм`, 'needs_review', 'add_part').result;
  assert.deepEqual(open.validation.missing, ['part_thickness']);
  const spare = parseSingle(`${FOR}добавь филлер 1043 на 100 мм толщиной 16 мм`, 'needs_review', 'add_part').result;
  assert.equal(spare.validation.conflicts[0].parameter, 'top_filler');
});

test('laminated chipboard is confirmed, painted MDF keeps the RAL 3015 / 1034 question open', () => {
  assert.equal(parseSingle('Используй ДСП 18 мм Egger W1100 ST9', 'needs_confirmation', 'set_material').result.value, 'ldsp_18_egger_w1100_st9');
  for (const thickness of [10, 16, 19]) {
    const { result } = parseSingle(`${FOR}используй МДФ ${thickness} мм крашеный RAL 3015`, 'needs_review', 'set_material');
    assert.equal(result.value, `mdf_${thickness}_painted_ral3015`);
    assert.deepEqual(result.validation.conflicts.map(item => item.values), [['RAL 3015', 'RAL 1034']]);
  }
  for (const [command, value] of [['используй МДФ 19 мм RAL 1034', 'мдф 19'], ['используй ДСП 18 мм Egger U999', 'дсп 18']]) {
    const { result } = parseSingle(FOR + command, 'needs_review', 'set_material');
    assert.equal(result.value, value);
    assert.ok(result.validation.issues.includes('Unknown decor is not substituted'));
  }
  assert.equal(parseCommand(`${FOR}используй ДСП 16 мм Egger W1100`).status, 'needs_review');
});

test('edge bands are checked against the part', () => {
  const side = parseSingle(`${FOR}установи кромку 0,8 мм на боковину`, 'needs_confirmation', 'set_edge');
  assert.deepEqual([side.result.parameter, side.result.value, side.change.article], ['edge_process', 'abs_w1100_st9_23x08', '120855']);
  assert.equal(parseSingle(`${FOR}установи кромку 0,4 мм на заднюю стенку`, 'needs_confirmation', 'set_edge').result.value, 'abs_w1100_st9_23x04');
  assert.deepEqual(parseSingle(`${FOR}установи кромку 0,8 мм на полку`, 'needs_review', 'set_edge').result.validation.missing, ['edge_side']);
  assert.deepEqual(parseSingle('Используй кромку ABS W1100 23х0,8 мм', 'needs_review', 'set_edge').result.validation.missing, ['part_type']);
  for (const command of ['установи кромку 2,0 мм на полку', 'установи кромку 0,4 мм на боковину', 'установи кромку 0,8 мм на фасад']) parseSingle(FOR + command, 'needs_review', 'set_edge');
});

test('part thickness is checked against the detailing sheet', () => {
  const { result } = parseSingle(`${FOR}установи толщину полки 18 мм`, 'needs_confirmation', 'set_thickness');
  assert.deepEqual([result.parameter, result.value, result.unit], ['part_thickness', 18, 'mm']);
  assert.equal(parseCommand(`${FOR}установи толщину фасада 19 мм`).status, 'needs_confirmation');
  assert.equal(parseCommand(`${FOR}установи толщину полки 16 мм`).status, 'needs_review');
  assert.equal(parseCommand(`${FOR}установи толщину 18 мм`).status, 'needs_review');
});

test('project hardware resolves by article or by name inside the product', () => {
  for (const [command, id, quantity] of [
    ['Добавь петли Blum CLIP top 110°, количество 6', 'blum_hinge_70t3550', 6],
    ['Добавь 04787251, количество 6', 'blum_plate_177h3100e', 6],
    ['Добавь конфирмат 6,4х50, количество 50', 'confirmat_64x50', 50],
    [`${FOR}добавь 6 петель`, 'blum_hinge_70t3550', 6],
    [`${FOR}добавь TIP-ON, количество 2`, 'blum_tip_on_956_1002', 2],
    [`${FOR}добавь саморезы 4,0х16 мм Muller, количество 20`, 'screw_4x16_190247', 20],
    [`${FOR}добавь муфту Hettich N43 D5, количество 20`, 'hettich_muff_43_d5', 20],
  ]) {
    const { result, change } = parseSingle(command, 'needs_confirmation', 'add_hardware');
    assert.deepEqual([result.value, change.quantity, result.target.product_type], [id, quantity, TYPE], command);
  }
  for (const command of ['добавь петли, количество 8', 'добавь петли', 'добавь петли Blum CLIP top 155°, количество 6', 'добавь муфту Hettich N43 D8, количество 20']) parseSingle(FOR + command, 'needs_review', 'add_hardware');
});

test('disputed hardware is never confirmed automatically', () => {
  const screw = parseSingle(`${FOR}добавь саморезы 4,0х30, количество 10`, 'needs_review', 'add_hardware').result;
  assert.deepEqual(screw.validation.conflicts[0].values, ['190259', '11364']);
  const stop = parseSingle(`${FOR}добавь ограничитель открывания, количество 3`, 'needs_review', 'add_hardware').result;
  assert.equal(stop.validation.conflicts[0].item, 'blum_angle_stop_70t3553');
});

test('wall mounting is documented but the wall fastener is not', () => {
  const wall = parseSingle(`${FOR}закрепи к стене`, 'needs_review', 'set_mounting').result;
  assert.equal(wall.value, 'wall');
  assert.deepEqual(wall.validation.missing, ['wall_fastener']);
  assert.equal(parseSingle(`${FOR}закрепи к полу`, 'needs_review', 'set_mounting').result.value, 'floor');
});

test('specification and conflicts are read-only and list every open question', () => {
  const all = parseSingle('Покажи спецификацию шкафа для ванной', 'needs_review', 'show_specification');
  assert.equal(all.change.items.length, 11);
  assert.equal(parseSingle('Покажи спецификацию фурнитуры шкафа для ванной', 'needs_review', 'show_specification').change.items.length, 11);
  const { result } = parseSingle('Покажи конфликты шкафа для ванной', 'needs_review', 'show_conflicts');
  assert.deepEqual(result.validation.conflicts, [...BATHROOM_CABINET_CONFLICTS]);
});

test('composite commands keep every part and report what was not interpreted', () => {
  const result = parseCommand('Создай шкаф для ванной и добавь полку 1007 на 167,5 мм и дно 1007 на 167,5 мм');
  assert.equal(result.status, 'needs_confirmation');
  assert.deepEqual(result.value, [TYPE, 'cabinet_shelf', 'cabinet_bottom']);
  const withEdge = parseCommand(`${FOR}добавь боковину 1480 на 186 мм с кромкой 0,8 мм`);
  assert.deepEqual(withEdge.proposed_change.map(change => change.intent), ['add_part', 'set_edge']);
  assert.equal(withEdge.status, 'needs_confirmation');
  for (const tail of ['и просверли отверстия', 'и ручку', 'и стеновую панель 944 на 2417 мм']) {
    assert.equal(parseCommand(`${FOR}добавь полку 1007 на 167,5 мм ${tail}`).status, 'needs_review', tail);
  }
  assert.equal(parseCommand(`${FOR}просверли отверстия`).status, 'unsupported_command');
});

test('new entries do not leak into the older product types', () => {
  for (const command of ['Для уголка комнаты девочки добавь стеновую панель', 'Для уголка комнаты девочки добавь фасад', 'Для системы стеновых панелей добавь полку']) {
    assert.equal(parseCommand(command).status, 'unsupported_command', command);
  }
  for (const command of ['Настенное зеркало: добавь стеновую панель', 'Настенное зеркало: добавь полку 1007 на 167,5 мм']) {
    const parts = parseCommand(command).proposed_change.map(change => change.target.part_type);
    assert.deepEqual(parts, ['mirror'], command);
  }
  assert.equal(parseCommand('Добавь фальш-панель 982 на 50 мм').target.product_type, 'wall_panel_system');
  assert.equal(parseCommand('Создай систему стеновых панелей и шкаф для ванной').validation.issues.length, 1);
});

test('3916.62 catalog has provenance and the schema covers its results', async () => {
  const schema = JSON.parse(await readFile(new URL('../ai/command-result.schema.json', import.meta.url), 'utf8'));
  const library = getCommandLibrary();
  const own = [...Object.values(MATERIALS), ...Object.values(PARTS)].filter(item => item.product_types?.includes(TYPE));
  assert.equal(own.length, 11);
  for (const entry of [library.product_types[TYPE], ...own, ...Object.values(EDGES), ...BATHROOM_CABINET_POSITIONS, ...Object.values(BATHROOM_CABINET_HARDWARE)]) {
    assert.ok(entry.provenance.file && (entry.provenance.row || entry.provenance.locator));
  }
  const project = { products: [{ type: TYPE }] };
  const before = JSON.stringify(project);
  for (const command of ['Создай шкаф для ванной', `${FOR}добавь полку`, `${FOR}установи кромку 0,8 мм на боковину`, `${FOR}закрепи к стене`, `${FOR}удали полку`]) {
    const result = parseCommand(command);
    for (const key of schema.required) assert.ok(key in result);
    assert.ok(library.intents.includes(result.intent));
    assert.ok(result.parameter === null || schema.properties.parameter.oneOf[1].enum.includes(result.parameter));
    assert.ok(result.proposed_change.every(change => change.source.provenance));
  }
  assert.equal(JSON.stringify(project), before);
});
