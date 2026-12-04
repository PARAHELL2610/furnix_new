// Wooden drawer box on BLUM MOVENTO runners. LW is the inner cabinet width, NL the nominal length.
// SKW = LW - 42 is the width between the drawer sides, so the outer width depends on their thickness.
export const MOVENTO_RULES = Object.freeze({
  innerWidthDeduction: 42, sideLengthDeduction: 10, maxSideThickness: 16,
  prodsMinSideThickness: 11, // DrawerSideThickness_X range of the ProDS 3.6.5 MOVENTO configurations
  shaftDeduction: 315,       // side stabiliser shaft; matches the 399 mm of the 3860 drawings at LW 714
});

export function movento760Box({ innerCabWidth, nominalLength, sideThickness, grooveDepth }) {
  const innerWidth = innerCabWidth - MOVENTO_RULES.innerWidthDeduction;
  const sideLength = nominalLength - MOVENTO_RULES.sideLengthDeduction;
  return {
    innerWidth,
    outerWidth: innerWidth + 2 * sideThickness,
    sideLength,
    // Mitred corners: every wall has the full outer size and the bottom sits in grooves on all four walls.
    bottom: { length: innerWidth + 2 * grooveDepth, width: sideLength - 2 * sideThickness + 2 * grooveDepth },
    shaftLength: innerCabWidth - MOVENTO_RULES.shaftDeduction,
  };
}

export function movento760Issues({ sideThickness }) {
  if (sideThickness > MOVENTO_RULES.maxSideThickness) {
    return [{ status: 'FAIL', code: 'MOVENTO_SIDE_TOO_THICK',
      detail: `Боковина шухляди ${sideThickness} мм перевищує максимум MOVENTO ${MOVENTO_RULES.maxSideThickness} мм` }];
  }
  if (sideThickness < MOVENTO_RULES.prodsMinSideThickness) {
    return [{ status: 'UNVERIFIED', code: 'MOVENTO_SIDE_BELOW_PRODS_RANGE',
      detail: `Боковина шухляди ${sideThickness} мм: конфігурації ProDS 3.6.5 задають 11–16 мм. Сумісність має підтвердити BLUM` }];
  }
  return [];
}
