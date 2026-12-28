import test from 'node:test';
import assert from 'node:assert/strict';
import { getCommandLibrary, parseCommand } from '../ai/command-library.mjs';

test('Girl Room Corner is a distinct product type with confirmed catalogs', () => {
  const library = getCommandLibrary();
  assert.equal(library.product_types.girl_room_corner.canonical, 'girl_room_corner');
  assert.ok(library.materials.mdf_22_ral3015);
  assert.ok(library.parts.ava_panel);
  assert.ok(library.mounting_nodes.muller_click_2);
});

test('creating Girl Room Corner returns a proposed type and reviews missing overall dimensions', () => {
  const result = parseCommand('Создай уголок комнаты девочки');
  assert.equal(result.intent, 'create_product');
  assert.equal(result.target.product_type, 'girl_room_corner');
  assert.equal(result.proposed_change[0].value, 'girl_room_corner');
  assert.equal(result.status, 'needs_review');
  assert.deepEqual(result.proposed_change[0].review_fields, ['overall_product_dimensions']);
});

test('dimensions for the new product are structured and do not mutate a project', () => {
  const project = { products: [{ type: 'girl_room_corner' }] };
  const before = JSON.stringify(project);
  const result = parseCommand('Для уголка комнаты девочки установи ширину 2300 мм, высоту 2584 мм и глубину 22 мм');
  assert.equal(result.intent, 'composite');
  assert.deepEqual(result.proposed_change.map(change => change.parameter), ['width', 'height', 'depth']);
  assert.deepEqual(result.proposed_change.map(change => change.value), [2300, 2584, 22]);
  assert.equal(JSON.stringify(project), before);
  assert.ok(result.proposed_change.every(change => change.source.provenance));
});

test('confirmed materials, parts and mounting nodes retain provenance', () => {
  const material = parseCommand('Задай материал MDF 22 RAL 3015');
  const part = parseCommand('Добавь деталь панель AVA количеством 2');
  const rail = parseCommand('Добавь монтажную шину');
  assert.equal(material.proposed_change[0].value, 'mdf_22_ral3015');
  assert.equal(material.proposed_change[0].source.provenance.row, 'МДФ 22 мм, RAL 3015');
  assert.equal(part.proposed_change[0].value, 'ava_panel');
  assert.equal(part.proposed_change[0].quantity, 2);
  assert.equal(part.proposed_change[0].source.provenance.page, 8);
  assert.equal(rail.intent, 'set_mounting');
  assert.equal(rail.proposed_change[0].value, 'mounting_rail');
  assert.equal(rail.proposed_change[0].source.provenance.locator, '3916.52-6.0.0.1');
});

test('Russian synonyms and composite commands are parsed without direct application', () => {
  const result = parseCommand('Уголок комнаты девочки: измени ширину на 2300 мм и высоту на 2584 мм');
  assert.equal(result.intent, 'composite');
  assert.equal(result.proposed_change.length, 2);
  assert.equal(result.status, 'needs_review');
  assert.ok(result.proposed_change.every(change => change.intent === 'set_dimension'));
});

test('unknown types and materials never fall through to a known catalog entry', () => {
  const unknownType = parseCommand('Создай шкафчик в уголке комнаты');
  const unknownMaterial = parseCommand('Для уголка комнаты девочки добавь неизвестный материал');
  assert.equal(unknownType.status, 'unsupported_command');
  assert.equal(unknownMaterial.status, 'needs_review');
  assert.ok(unknownMaterial.validation.issues.some(issue => issue.includes('not substituted')));
});

test('conflicting values are needs_review and still remain proposed changes', () => {
  const result = parseCommand('Для уголка комнаты девочки установи ширину 2300 мм и ширину 2400 мм');
  assert.equal(result.status, 'needs_review');
  assert.deepEqual(result.validation.conflicts[0], { parameter: 'width', values: [2300, 2400] });
  assert.equal(result.proposed_change.length, 2);
});

test('unsupported CAD operation is not converted into a production operation', () => {
  const result = parseCommand('Для уголка комнаты девочки автоматически просверли все отверстия по B3D');
  assert.equal(result.status, 'unsupported_command');
  assert.deepEqual(result.proposed_change, []);
});
