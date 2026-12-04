// Exact separating-axis test as accepted at stage 1 (revision cdba939), kept as the reference.
const identityAxes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

export function referenceIntersect(a, b, clearance = 0) {
  const axesA = a.axes || identityAxes;
  const axesB = b.axes || identityAxes;
  const rotation = axesA.map((axisA) => axesB.map((axisB) =>
    axisA.reduce((sum, value, index) => sum + value * axisB[index], 0)));
  const absoluteRotation = rotation.map((row) => row.map((value) => Math.abs(value) + 1e-8));
  const difference = b.center.map((value, axis) => value - a.center[axis]);
  const translated = axesA.map((axis) => axis.reduce((sum, value, index) => sum + value * difference[index], 0));
  const halfA = a.size.map((value) => value / 2);
  const halfB = b.size.map((value) => value / 2);

  for (let i = 0; i < 3; i++) {
    const radiusA = halfA[i];
    const radiusB = halfB.reduce((sum, value, j) => sum + value * absoluteRotation[i][j], 0);
    if (Math.abs(translated[i]) >= radiusA + radiusB + clearance) return false;
  }
  for (let j = 0; j < 3; j++) {
    const radiusA = halfA.reduce((sum, value, i) => sum + value * absoluteRotation[i][j], 0);
    const radiusB = halfB[j];
    const distance = Math.abs(translated.reduce((sum, value, i) => sum + value * rotation[i][j], 0));
    if (distance >= radiusA + radiusB + clearance) return false;
  }
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      // Edge-cross axes are not normalized: scale the clearance and skip parallel edges.
      const crossLength = Math.sqrt(Math.max(0, 1 - rotation[i][j] ** 2));
      if (crossLength < 1e-6) continue;
      const axisA = (i + 1) % 3;
      const axisANext = (i + 2) % 3;
      const axisB = (j + 1) % 3;
      const axisBNext = (j + 2) % 3;
      const radiusA = halfA[axisA] * absoluteRotation[axisANext][j] +
        halfA[axisANext] * absoluteRotation[axisA][j];
      const radiusB = halfB[axisB] * absoluteRotation[i][axisBNext] +
        halfB[axisBNext] * absoluteRotation[i][axisB];
      const distance = Math.abs(
        translated[axisANext] * rotation[axisA][j] -
        translated[axisA] * rotation[axisANext][j],
      );
      if (distance >= radiusA + radiusB + clearance * crossLength) return false;
    }
  }
  return true;
}
