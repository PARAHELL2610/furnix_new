import test from 'node:test';
import assert from 'node:assert/strict';
import {cabinetCorner, cabinetCornerSigns, projectedResizeDelta, resizeFromCorner} from '../cabinet-resize.mjs';

const original = {width: 600, height: 720, depth: 560};

test('dragging any of the eight corners keeps the opposite corner fixed', () => {
  assert.equal(new Set(cabinetCornerSigns.map(String)).size, 8);
  for (const signs of cabinetCornerSigns) {
    const opposite = signs.map(sign => -sign);
    const delta = signs.map((sign, axis) => sign * [80, 120, 40][axis]);
    const {dimensions, shift} = resizeFromCorner(original, signs, delta);
    assert.deepEqual(dimensions, {width: 680, height: 840, depth: 600});
    assert.deepEqual(cabinetCorner(dimensions, opposite).map((value, i) => value + shift[i]),
      cabinetCorner(original, opposite));
  }
});

test('resize honours cabinet dimensions and minimum compartment width', () => {
  const {dimensions} = resizeFromCorner(original, [1, 1, 1], [-999, 3000, -900], 460);
  assert.deepEqual(dimensions, {width: 460, height: 3000, depth: 200});
});

test('screen motion resolves along projected cabinet axes and remains usable end-on', () => {
  assert.deepEqual(projectedResizeDelta([25, -10], [0.2, 0.1], [0.05, -0.3])
    .map(Math.round), [108, 69]);
  assert.deepEqual(projectedResizeDelta([20, -40], [0, 0], [0, -0.2]), [100, 200]);
});
