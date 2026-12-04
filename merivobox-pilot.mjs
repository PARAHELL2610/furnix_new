export const MERIVOBOX_PILOT = Object.freeze({
  applicationId: 'AP_DQII9A',
  sourceVersion: 'ProDS 3.6.5',
  nominalLengthMm: 450,
  overlayMm: 17,
});

// Scope: height N, BLUMOTION 40 kg, overlay, chipboard back, no stabilizers,
// no synchronization, no assembly reserve. Units and limits come from AP_DQII9A
// and its AP_MVX_InnerCabWidth/Depth/Height and DrawerBackHeight tables.
export function calculateMerivoboxPilot({widthMm, depthMm, openingHeightMm}) {
  const errors = {
    widthMm: [92, 99999.99],
    depthMm: [453, 2000],
    openingHeightMm: [85.5, 966],
  };
  const values = {widthMm, depthMm, openingHeightMm};
  const issues = Object.entries(errors).filter(([field, [min, max]]) =>
    !Number.isFinite(values[field]) || values[field] < min || values[field] > max);
  if (issues.length) return {status: 'invalid', issues};

  const width = widthMm - 51;
  return {
    status: 'preview',
    nominalLengthMm: MERIVOBOX_PILOT.nominalLengthMm,
    parts: [
      {name: 'Дно', widthMm: width, secondDimensionMm: MERIVOBOX_PILOT.nominalLengthMm - 26, thicknessMm: 16},
      {name: 'Задняя стенка', widthMm: width, secondDimensionMm: 60.5, thicknessMm: 16},
    ],
  };
}
