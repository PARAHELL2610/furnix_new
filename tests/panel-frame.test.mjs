import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rectangularPanelFrame, mirrorPanelFrameX, panelPointToModel, modelPointToPanel,
  panelDirectionToModel, modelDirectionToPanel,
} from '../panel-frame.mjs';
import { modelPointToWorld, worldPointToModel, rotateY } from '../geometry-precision.mjs';
import { PROFILE_BASE, precisionParts } from '../cad-precision-profile.mjs';

function near(actual, expected) {
  assert.equal(actual.length, expected.length);
  actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) <= 1e-9,
    `Axis ${i}: expected ${expected[i]}, received ${value}`));
}

const examples = [
  ['vertical', [720, 560, 18], [-291, 360, 0], [-291, 0, -280], [1, 0, 0]],
  ['vertical', [720, 560, 18], [291, 360, 0], [291, 0, -280], [1, 0, 0]],
  ['horizontal', [564, 560, 18], [0, 9, 0], [-282, 9, 280], [0, 1, 0]],
  ['horizontal', [564, 560, 18], [0, 711, 0], [-282, 711, 280], [0, 1, 0]],
  ['horizontal', [564, 560, 18], [0, 300, 0], [-282, 300, 280], [0, 1, 0]],
  ['front', [700, 590, 18], [0, 360, 290], [295, 10, 290], [0, 0, 1]],
  ['back', [600, 720, 3], [0, 360, -281], [-300, 720, -281], [0, 0, -1]],
  [undefined, [200, 100, 16], [40, 100, 20], [-60, 100, 70], [0, 1, 0]],
  ['drawer', [500, 140, 18], [0, 150, 200], [-250, 80, 200], [0, 0, 1]],
  ['drawer-side', [400, 140, 18], [-250, 150, 0], [-250, 80, -200], [-1, 0, 0]],
];

test('panel frames match independent cabinet examples, including both back orientations', () => {
  for (const [orientation, [length, width, thickness], center, origin, normal] of examples) {
    const frame = rectangularPanelFrame({ length, width, thickness, orientation }, center);
    near(frame.origin, origin);
    near(frame.axes[2], normal);
    near(panelPointToModel(frame, [length / 2, width / 2, 0]), center);
  }
  const back = precisionParts({ id: 'audit', parameters: PROFILE_BASE }).find(part => part.position === '2.1');
  near(back.geometry.size, [714, 620, 18]);
  const frame = rectangularPanelFrame(back, back.geometry.center, '3860-2SB');
  near(frame.axes[0], [0, 1, 0]);
  near(frame.axes[1], [1, 0, 0]);
  near(frame.axes[2], [0, 0, -1]);
  near(frame.origin, [-357, 0, -235.5]);
});

const side = () => rectangularPanelFrame(
  { orientation: 'vertical', length: 720, width: 560, thickness: 18 }, [-291, 360, 0]);

test('faces, edges, drilling depth and placement preserve panel coordinates', () => {
  const frame = side();
  const holes = [
    [[100, 40, 9], [0, 0, -1], [-282, 100, -240], [-287, 100, -240]],
    [[100, 40, -9], [0, 0, 1], [-300, 100, -240], [-295, 100, -240]],
    [[0, 40, 0], [1, 0, 0], [-291, 0, -240], [-291, 5, -240]],
    [[720, 40, 0], [-1, 0, 0], [-291, 720, -240], [-291, 715, -240]],
    [[100, 0, 0], [0, 1, 0], [-291, 100, -280], [-291, 100, -275]],
    [[100, 560, 0], [0, -1, 0], [-291, 100, 280], [-291, 100, 275]],
  ];
  for (const [entry, direction, expectedEntry, expectedEnd] of holes) {
    const point = panelPointToModel(frame, entry);
    const vector = panelDirectionToModel(frame, direction);
    near(point, expectedEntry);
    near(point.map((value, i) => value + 5 * vector[i]), expectedEnd);
    near(modelPointToPanel(frame, point), entry);
    near(modelDirectionToPanel(frame, vector), direction);
  }
  const expected = [[-272, 120, -210], [-230, 120, 312], [292, 120, 270], [250, 120, -252]];
  const directions = [[-1, 0, 0], [0, 0, 1], [1, 0, 0], [0, 0, -1]];
  for (const [index, point] of expected.entries()) {
    const cabinet = { x: 10, y: 20, z: 30, rotationY: index * 90 };
    near(modelPointToWorld(cabinet, holes[0][2]), point);
    near(modelPointToPanel(frame, worldPointToModel(cabinet, point)), holes[0][0]);
    near(rotateY(panelDirectionToModel(frame, holes[0][1]), cabinet.rotationY), directions[index]);
    near(modelDirectionToPanel(frame, rotateY(directions[index], -cabinet.rotationY)), holes[0][1]);
  }
});

test('reflection stays right-handed and reflects drilling and texture directions', () => {
  const mirrored = mirrorPanelFrameX(side());
  near(mirrored.origin, [291, 720, -280]);
  const [u, v, n] = mirrored.axes;
  near([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], n);
  near(panelPointToModel(mirrored, [620, 40, 9]), [282, 100, -240]);
  near(panelDirectionToModel(mirrored, [0, 0, -1]), [1, 0, 0]);
  near(panelDirectionToModel(mirrored, [-1, 0, 0]), [0, 1, 0]);
});
