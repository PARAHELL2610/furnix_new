import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { HARDWARE, MATERIALS, PARTS, WALL_PANEL_POSITIONS, getCommandLibrary, parseCommand } from '../ai/command-library.mjs';

const TYPE = 'wall_panel_system';

/** Parses a command that must yield exactly one proposed change. */
function parseSingle(command, status, intent, productType) {
  const result = parseCommand(command);
  assert.equal(result.status, status);
  assert.equal(result.intent, intent);
  assert.equal(result.proposed_change.length, 1);
  assert.equal(result.target.product_type, productType);
  return { result, change: result.proposed_change[0] };
}

test('3916.53 command 1: create the wall panel system', () => {
  const { result, change } = parseSingle('Создай систему стеновых панелей.', 'needs_review', 'create_product', TYPE);
  assert.equal(result.value, TYPE);
  assert.deepEqual(result.validation.missing, ['overall_product_dimensions']);
  assert.equal(change.source.provenance.file, '3916.53_Спецификация материалов.pdf');
});

test('3916.53 command 2: add wall panel 944 x 2417', () => {
  const { change } = parseSingle('Добавь стеновую панель 944 на 2417 мм.', 'needs_confirmation', 'add_part', TYPE);
  assert.equal(change.value, 'wall_panel');
  assert.deepEqual(change.dimensions, { part_width: 944, part_height: 2417, unit: 'mm' });
  assert.deepEqual(change.catalog_matches.map(item => item.position), ['4-20']);
  assert.equal(change.source.provenance.row, 'A15:H15');
});

test('3916.53 command 3: set panel thickness 20 mm', () => {
  const { result } = parseSingle('Задай толщину панели 20 мм.', 'needs_confirmation', 'set_thickness', TYPE);
  assert.deepEqual([result.parameter, result.value, result.unit], ['panel_thickness', 20, 'mm']);
});

test('3916.53 command 4: add false panel 982 x 50', () => {
  const { change } = parseSingle('Добавь фальш-панель 982 на 50 мм.', 'needs_confirmation', 'add_part', TYPE);
  assert.equal(change.value, 'false_panel');
  assert.deepEqual(change.dimensions, { part_width: 50, part_height: 982, unit: 'mm' });
  assert.deepEqual(change.catalog_matches.map(item => item.position), ['5-22']);
});

test('3916.53 command 5: use veneered MDF 20 mm WOOD 8пр. 4-1', () => {
  const { result, change } = parseSingle('Используй MDF 20 мм, шпонированный, WOOD 8пр. 4-1.', 'needs_confirmation', 'set_material', TYPE);
  assert.equal(result.value, 'mdf_20_veneer_wood_8_4_1');
  assert.equal(change.source.provenance.row, 'A6');
});

test('3916.53 command 6: on-site trim without a position needs review', () => {
  const { result } = parseSingle('Подрежь панель по месту по ширине и высоте.', 'needs_review', 'trim_panel', TYPE);
  assert.deepEqual(result.value, ['width', 'height']);
  assert.deepEqual(result.validation.missing, ['panel_position']);
});

test('3916.53 command 7: Muller Click 2 exposes the 54 / 56 document conflict', () => {
  const { result, change } = parseSingle('Добавь крепление Muller Click 2, количество 56.', 'needs_review', 'add_hardware', null);
  assert.deepEqual([change.value, change.article, change.quantity], ['muller_click_2', '191759', 56]);
  assert.deepEqual(result.validation.conflicts.map(item => item.values), [[54, 56]]);
  assert.deepEqual(result.validation.missing, ['product_type']);
});

test('3916.53 command 8: Hettich muff is shared by two projects, so the product must be named', () => {
  const { result, change } = parseSingle('Добавь муфту Hettich N43 D5, количество 70.', 'needs_review', 'add_hardware', null);
  assert.deepEqual([change.value, change.article, change.quantity], ['hettich_muff_43_d5', '87919', 70]);
  assert.deepEqual(result.validation.missing, ['product_type']);
  parseSingle('Для системы стеновых панелей добавь муфту Hettich N43 D5, количество 70.', 'needs_confirmation', 'add_hardware', TYPE);
});

test('3916.53 command 9: hardware specification asks which product is meant', () => {
  const { result } = parseSingle('Покажи спецификацию крепежа.', 'needs_review', 'show_specification', null);
  assert.deepEqual(result.validation.missing, ['product_type']);
  const named = parseCommand('Покажи спецификацию крепежа системы стеновых панелей');
  assert.equal(named.proposed_change[0].items.length, 6);
});

test('3916.53 command 10: a cabinet is not replaced by wall panels', () => {
  const result = parseCommand('Создай шкаф.');
  assert.equal(result.status, 'unsupported_command');
  assert.deepEqual(result.proposed_change, []);
});

test('3916.53 command 11: unknown decor is not substituted', () => {
  const { result } = parseSingle('Добавь неизвестный декор.', 'needs_review', 'set_material', null);
  assert.ok(result.validation.issues.includes('Unknown decor is not substituted'));
  assert.ok(!(result.value in MATERIALS));
});

test('a product name does not become an extra wall panel', () => {
  for (const [command, intents] of [
    ['Создай стеновые панели и добавь фальш-панель 982 на 50 мм', ['create_product', 'add_part']],
    ['Стеновые панели: добавь фальш-панель 982 на 50 мм', ['add_part']],
  ]) {
    const result = parseCommand(command);
    assert.deepEqual(result.proposed_change.map(change => change.intent), intents, command);
    assert.equal(result.proposed_change.at(-1).value, 'false_panel', command);
    assert.ok(!result.validation.missing.includes('part_width'), command);
  }
  const both = parseCommand('Создай стеновые панели и добавь стеновые панели 944 на 2417 мм');
  assert.deepEqual(both.value, [TYPE, 'wall_panel']);
  assert.equal(parseCommand('Добавь стеновые панели 944 на 2417 мм').value, 'wall_panel');
});

test('3916.53 catalog has provenance and the schema lists every parameter', async () => {
  const schema = JSON.parse(await readFile(new URL('../ai/command-result.schema.json', import.meta.url), 'utf8'));
  assert.deepEqual(schema.properties.parameter.oneOf[1].enum, [...getCommandLibrary().parameters]);
  const own = [...Object.values(MATERIALS), ...Object.values(PARTS)].filter(item => item.product_types?.includes(TYPE));
  assert.deepEqual([own.length, WALL_PANEL_POSITIONS.length, Object.keys(HARDWARE).length], [10, 25, 6]);
  for (const entry of [...own, ...WALL_PANEL_POSITIONS, ...Object.values(HARDWARE)]) {
    assert.ok(entry.provenance.file && (entry.provenance.row || entry.provenance.locator));
  }
});

test('library and result schema are stored without a byte order mark', async () => {
  for (const name of ['command-library.mjs', 'command-result.schema.json']) {
    const text = await readFile(new URL(`../ai/${name}`, import.meta.url), 'utf8');
    assert.ok(!text.includes('\uFEFF'), name);
  }
});

test('setting the wall panel product type does not add a panel', () => {
  for (const command of ['установи тип изделия стеновые панели', 'Установи тип изделия стеновые панели.', 'Установи тип стеновые панели', 'Задай тип изделия система стеновых панелей']) {
    const result = parseCommand(command);
    assert.equal(result.status, 'needs_confirmation', command);
    assert.equal(result.intent, 'set_product_type', command);
    assert.equal(result.value, 'wall_panel_system', command);
    assert.deepEqual(result.target, { product_type: 'wall_panel_system' });
    assert.equal(result.proposed_change.length, 1, command);
  }
});

test('a part requested together with the product type is still proposed', () => {
  const result = parseCommand('Установи тип изделия стеновые панели и добавь фальш-панель 982 на 50 мм');
  assert.deepEqual(result.proposed_change.map(change => change.intent), ['set_product_type', 'add_part']);
  assert.deepEqual(result.value, ['wall_panel_system', 'false_panel']);
  assert.equal(result.proposed_change[1].catalog_matches[0].position, '5-22');
});
