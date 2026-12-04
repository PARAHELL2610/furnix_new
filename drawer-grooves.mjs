// Grooves for the drawer bottom in the two side walls, derived from the panels as they are,
// so that manual changes of the bottom or a side are reflected. No geometry or browser dependencies.
const SIDES = ['боковина левая', 'боковина правая'];
const round = value => Math.round(value * 1000) / 1000;

export function drawerBottomGrooves(parts) {
  const byName = new Map(parts.map(part => [part.name, part]));
  const grooves = [];
  for (const side of parts) {
    const match = /^(Шухляда \d+) (боковина левая|боковина правая)$/.exec(side.name);
    const bottom = match && byName.get(`${match[1]} дно`);
    if (!bottom) continue;
    // The left side is entered from its right face and the right side from its left face.
    const depth = round(match[2] === SIDES[0]
      ? (side.x + side.thickness / 2) - (bottom.x - bottom.width / 2)
      : (bottom.x + bottom.width / 2) - (side.x - side.thickness / 2));
    const offset = round((bottom.y - bottom.thickness / 2) - (side.y - side.width / 2));
    const width = round(bottom.thickness);
    const valid = depth > 0 && depth < side.thickness && offset >= 0 && offset + width <= side.width;
    grooves.push({ partId: side.id, partName: side.name, width, depth, offset, length: side.length, valid });
  }
  return grooves;
}

export function describeGroove(groove) {
  return groove.valid
    ? `паз під дно: ширина ${groove.width} мм, глибина ${groove.depth} мм, ${groove.offset} мм від нижньої кромки, наскрізний по довжині ${groove.length} мм, внутрішня сторона`
    : 'паз під дно не визначений: перевірте розміри та положення дна і боковини';
}
