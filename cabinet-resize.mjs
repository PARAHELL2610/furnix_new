export const cabinetCornerSigns = [-1, 1].flatMap(x =>
  [-1, 1].flatMap(y => [-1, 1].map(z => [x, y, z])));

export function cabinetCorner(parameters, [x, y, z]) {
  return [x * parameters.width / 2, y > 0 ? parameters.height : 0, z * parameters.depth / 2];
}

export function projectedResizeDelta([dx, dy], horizontal, vertical) {
  const [hx, hy] = horizontal;
  const [vx, vy] = vertical;
  const hLength = Math.hypot(hx, hy), vLength = Math.hypot(vx, vy);
  const determinant = hx * vy - hy * vx;
  if (hLength && vLength && Math.abs(determinant) > 0.15 * hLength * vLength) {
    return [(dx * vy - dy * vx) / determinant, (hx * dy - hy * dx) / determinant];
  }
  // An edge viewed almost end-on has no reliable screen direction.
  const scale = Math.max(hLength, vLength);
  if (!scale) return [0, 0];
  return [dx / (Math.sign(hx || 1) * scale), dy / (Math.sign(vy || -1) * scale)];
}

export function resizeFromCorner(parameters, signs, localDelta, minWidth = 300) {
  const range = [[minWidth, 3000], [300, 3000], [200, 1200]];
  const keys = ['width', 'height', 'depth'];
  const dimensions = {};
  const shift = [0, 0, 0];
  keys.forEach((key, index) => {
    const [min, max] = range[index];
    const before = parameters[key];
    dimensions[key] = Math.min(max, Math.max(min, before + Math.round(signs[index] * localDelta[index])));
    const change = dimensions[key] - before;
    shift[index] = index === 1 ? (signs[index] < 0 ? -change : 0) : signs[index] * change / 2;
  });
  return {dimensions, shift};
}
