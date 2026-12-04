import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateMerivoboxPilot} from '../merivobox-pilot.mjs';

const opening = {widthMm: 564, depthMm: 500, openingHeightMm: 166};

test('MERIVOBOX N preview applies the ProDS chipboard-bottom and back dimensions', () => {
  const result = calculateMerivoboxPilot(opening);
  assert.equal(result.status, 'preview');
  assert.equal(result.nominalLengthMm, 450);
  assert.deepEqual(result.parts.map(p => [p.widthMm, p.secondDimensionMm, p.thicknessMm]), [
    [513, 424, 16], [513, 60.5, 16],
  ]);
  assert.equal(calculateMerivoboxPilot({...opening, widthMm: 600}).parts[0].widthMm, 549);
});

test('the fixed 450 mm overlay pilot rejects out-of-range and missing measurements', () => {
  assert.equal(calculateMerivoboxPilot({widthMm: 92, depthMm: 453, openingHeightMm: 85.5}).status, 'preview');
  assert.equal(calculateMerivoboxPilot({widthMm: 99999.99, depthMm: 2000, openingHeightMm: 966}).status, 'preview');
  for (const [field, value] of [['widthMm', 91.9], ['depthMm', 452.9], ['openingHeightMm', 966.1], ['depthMm', NaN]]) {
    const result = calculateMerivoboxPilot({...opening, [field]: value});
    assert.equal(result.status, 'invalid');
    assert.equal(result.issues[0][0], field);
    assert.equal(result.parts, undefined);
  }
});
