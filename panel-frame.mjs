// Rectangular engineering frames. All distances are in millimetres.
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const negate = a => a.map(value => -value);
const bases = new Map([
  ['vertical', [Y, Z]], ['horizontal', [X, negate(Z)]],
  ['front', [Y, negate(X)]], ['back', [X, negate(Y)]],
  ['drawer', [X, Y]], ['drawer-side', [Z, Y]], ['drawer-bottom', [Z, X]],
]);

export function rectangularPanelFrame(part, center, constructionId) {
  const { length, width, thickness, orientation, position } = part;
  const basis = /^3860-[12]SB$/.test(constructionId) && /^[12]\.1$/.test(position) && orientation === 'back'
    ? [Y, X] : bases.get(orientation ?? 'horizontal');
  if (!basis || !Array.isArray(center) || center.length !== 3 || !center.every(Number.isFinite) ||
      ![length, width, thickness].every(value => Number.isFinite(value) && value > 0)) {
    throw new TypeError('Invalid rectangular panel dimensions, centre or orientation');
  }
  const [u, v] = basis;
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const origin = center.map((value, i) => value - length * u[i] / 2 - width * v[i] / 2);
  return { origin, axes: [[...u], [...v], n], length, width, thickness };
}

export function panelDirectionToModel(frame, direction) {
  return frame.origin.map((_, i) => frame.axes.reduce((value, axis, j) => value + axis[i] * direction[j], 0));
}

export function modelDirectionToPanel(frame, direction) {
  return frame.axes.map(axis => axis.reduce((value, component, i) => value + component * direction[i], 0));
}

export function panelPointToModel(frame, point) {
  return panelDirectionToModel(frame, point).map((value, i) => value + frame.origin[i]);
}

export function modelPointToPanel(frame, point) {
  return modelDirectionToPanel(frame, point.map((value, i) => value - frame.origin[i]));
}

export function mirrorPanelFrameX(frame) {
  const reflect = ([x, y, z]) => [-x, y, z];
  const [u, v, n] = frame.axes.map(reflect);
  return {
    ...frame,
    origin: reflect(frame.origin).map((value, i) => value + frame.length * u[i]),
    axes: [negate(u), v, n],
  };
}
