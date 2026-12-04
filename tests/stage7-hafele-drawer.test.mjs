import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateStage7Drawer,
  createStage7DrawerSelection,
  evaluateStage7Lift,
  STAGE7_LIFT,
} from '../stage7-hafele-drawer.mjs';

test('Stage 7 GIFF PRIME selection matches the catalogue and creates no invented drilling', () => {
  const result = evaluateStage7Drawer({
    mode: 'external',
    widthMm: 564,
    depthMm: 500,
    heightMm: 200,
    thicknessMm: 18,
  });
  assert.equal(result.status, 'matched');
  assert.equal(result.lengthMm, 450);
  assert.ok(result.articles.length);
  assert.ok(result.articles.every(item => /^\d+$/.test(item.article)));
  assert.equal(result.drillingStatus, 'not-available');
  const selection = createStage7DrawerSelection({id:'cab-1'}, result);
  assert.equal(selection.productId, 'cab-1');
  assert.equal(selection.series, 'giff-prime-clip-3d');
});

test('Stage 7 drawer rejects incompatible dimensions and keeps prior selection separate', () => {
  const result = evaluateStage7Drawer({
    mode: 'external',
    widthMm: 100,
    depthMm: 500,
    heightMm: 200,
    thicknessMm: 18,
  });
  assert.equal(result.status, 'invalid');
  assert.throws(() => createStage7DrawerSelection({id:'cab-1'}, result), /не пройшла підбір/);
});

test('Stage 7 Häfele 1.11 D applies only at a matching table range', () => {
  const result = evaluateStage7Lift({
    cabinetHeightMm: 400,
    cabinetWidthMm: 600,
    innerDepthMm: 100,
    selectionMassKg: 5.3,
    facadeThicknessMm: 19,
    topThicknessMm: 16,
  });
  assert.equal(result.status, 'matched');
  assert.equal(result.selected.article, STAGE7_LIFT.article);
  assert.equal(result.selected.model, 'D');
  assert.equal(result.selected.xMm, 107);
  assert.equal(result.drillingStatus, 'not-available');

  const mismatch = evaluateStage7Lift({
    cabinetHeightMm: 400,
    cabinetWidthMm: 600,
    innerDepthMm: 100,
    selectionMassKg: 20,
  });
  assert.equal(mismatch.status, 'no-match');
});
