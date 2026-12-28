import test from 'node:test';
import assert from 'node:assert/strict';
import { getCommandLibrary, normalizeMeasurement, parseCommand } from '../ai/command-library.mjs';

test('library exposes all requested intents and parameters', () => {
  const library = getCommandLibrary();
  assert.ok(library.intents.includes('create_product'));
  assert.ok(library.intents.includes('show_conflicts'));
  assert.ok(library.parameters.includes('wall_width'));
  assert.equal(library.product_types.wall_mirror.canonical, 'wall_mirror');
});

test('wall mirror creation uses confirmed template values and needs confirmation', () => {
  const result = parseCommand('Создай настенное зеркало');
  assert.equal(result.status, 'needs_confirmation');
  assert.equal(result.target.product_type, 'wall_mirror');
  assert.ok(result.proposed_change.some(change => change.parameter === 'width' && change.value === 2000));
  assert.ok(result.proposed_change.some(change => change.parameter === 'height' && change.value === 3270));
  assert.ok(result.sources.length > 0);
});

test('dimensions normalize Russian unit words to millimetres', () => {
  const width = parseCommand('Установи ширину 2000 мм');
  const height = parseCommand('Сделай высоту 3270 миллиметров');
  const wall = parseCommand('Задай стеновой габарит 2826 мм');
  assert.equal(width.proposed_change[0].value, 2000);
  assert.equal(height.proposed_change[0].value, 3270);
  assert.equal(wall.proposed_change[0].parameter, 'wall_width');
  assert.deepEqual(normalizeMeasurement('2,826', 'м'), { value: 2826, unit: 'mm' });
});

test('parts and lighting become proposed changes, never direct mutations', () => {
  const mirror = parseCommand('Добавь зеркало толщиной 4 мм');
  const led = parseCommand('Добавь две LED-ленты по 3500 мм');
  assert.equal(mirror.intent, 'add_part');
  assert.equal(mirror.proposed_change[0].value, 4);
  assert.equal(led.intent, 'add_lighting');
  assert.equal(led.proposed_change[0].quantity, 2);
  assert.equal(led.proposed_change[0].lighting_length, undefined);
  assert.equal(led.proposed_change[0].value, 3500);
  assert.deepEqual(led.proposed_change[0].review_fields, ['color_temperature']);
});

test('composite dimension command returns multiple proposed changes', () => {
  const result = parseCommand('Измени ширину на 1200 мм и высоту на 2400 мм');
  assert.equal(result.intent, 'composite');
  assert.equal(result.proposed_change.length, 2);
  assert.equal(result.status, 'needs_review');
  assert.ok(result.validation.issues.some(issue => issue.includes('confirmed 2000 x 3270')));
});

test('floor mounting, tumba and unknown material are never silently accepted', () => {
  const floor = parseCommand('Запрети крепление к полу');
  const tumba = parseCommand('Сделай тумбу');
  const material = parseCommand('Добавь неизвестный материал');
  assert.equal(floor.status, 'needs_review');
  assert.ok(floor.validation.issues.some(issue => issue.includes('forbidden')));
  assert.equal(tumba.status, 'unsupported_command');
  assert.match(tumba.validation.issues[0], /тумба/iu);
  assert.equal(material.status, 'needs_review');
  assert.match(material.validation.issues.at(-1), /not substituted/iu);
});

test('unsupported CAD operations do not become production changes', () => {
  const result = parseCommand('Сделай отверстия по DXF автоматически');
  assert.equal(result.status, 'unsupported_command');
  assert.equal(result.proposed_change.length, 0);
});

test('registered intent variants return explicit proposals', () => {
  assert.equal(parseCommand('Установи тип настенное зеркало').intent, 'set_product_type');
  assert.equal(parseCommand('Установи толщину 19 мм').intent, 'set_thickness');
  assert.equal(parseCommand('Удали зеркало').intent, 'remove_part');
  assert.equal(parseCommand('Покажи спецификацию').intent, 'show_specification');
  assert.equal(parseCommand('Покажи конфликты').intent, 'show_conflicts');
});
