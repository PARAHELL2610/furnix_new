// The groove for the drawer bottom must reach the workshop: side drawing and operation lists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditor } from './support/editor-harness.mjs';
import { drawerBottomGrooves } from '../drawer-grooves.mjs';
import { buildInterfaceBom } from '../interface-bom.mjs';
import { exportUniversal } from '../universal-export.mjs';

const cabinet = { name: 'Тумба', width: 600, height: 720, depth: 560, thickness: 18, shelves: 0,
  divider: false, back: true, color: 'white', doors: 0, drawers: 2 };

function build(overrides = {}) {
  const editor = createEditor();
  editor.context.input = { ...structuredClone(cabinet), ...overrides };
  editor.run('products.push(newCabinet(input))');
  return { editor, parts: JSON.parse(editor.run('JSON.stringify(getProductParts(products[0]))')),
    product: JSON.parse(editor.run('JSON.stringify(products[0])')) };
}

test('each drawer side gets one groove matching the bottom', () => {
  for (const [thickness, offset] of [[18, 9], [16, 8], [25, 12.5]]) {
    const grooves = drawerBottomGrooves(build({ thickness }).parts);
    assert.equal(grooves.length, 4);
    for (const groove of grooves) {
      assert.deepEqual([groove.width, groove.depth, groove.offset, groove.valid], [18, 4, offset, true], `thickness ${thickness}`);
      assert.match(groove.partName, /боковина/);
    }
  }
  assert.deepEqual(drawerBottomGrooves(build({ drawers: 0 }).parts), []);
});

test('a bottom moved away from the sides is reported instead of an invented groove', () => {
  const { parts } = build();
  parts.find(part => part.name === 'Шухляда 1 дно').width = 400;
  assert.deepEqual(drawerBottomGrooves(parts).map(groove => groove.valid), [false, false, true, true]);
});

test('the side drawings show the groove and other panels do not', () => {
  const { editor } = build();
  const svg = editor.run('partsDrawingSvg()');
  assert.equal(svg.match(/data-groove="drawer-bottom"/g).length, 4);
  assert.match(svg, /Паз під дно 18×4 мм \(шир\.×глиб\.\), 9 мм від низу, наскрізний, зсередини/);
  assert.match(svg, /Показані лише пази під дно шухляд/);
  assert.doesNotMatch(build({ drawers: 0 }).editor.run('partsDrawingSvg()'), /data-groove|пази під дно/i);
});

test('the unified BOM lists the grooves and the universal export says they are not transferred', () => {
  const { parts, product } = build();
  const rows = buildInterfaceBom({ products: [product], getParts: () => parts }).sections.operations;
  assert.equal(rows.length, 4);
  assert.match(rows[0].name, /Шухляда 1 боковина ліва · паз під дно: ширина 18 мм, глибина 4 мм/);
  assert.equal(rows[0].status, 'UNVERIFIED');
  const result = exportUniversal({ id: 'p', materials: [], products: [{ id: product.id, name: product.name, parts }] });
  assert.ok(result.warnings.some(warning => warning.includes('Пази під дно шухляд не передані (боковин із пазом: 4)')));
});
