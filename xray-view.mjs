export const DEFAULT_XRAY_STATE = Object.freeze({
  enabled: false, opacity: 38,
  cabinet: true, facades: true, back: true, interior: true,
  hardware: true, holes: true,
});

export function normalizeXrayState(state = {}) {
  const opacity = Number(state.opacity);
  return {
    ...DEFAULT_XRAY_STATE,
    ...state,
    opacity: Number.isFinite(opacity) ? Math.max(0, Math.min(100, opacity)) : DEFAULT_XRAY_STATE.opacity,
  };
}

/** Apply display-only state to tagged Three.js objects. It never touches product geometry or BOM data. */
export function applyXrayState(root, inputState) {
  const state = normalizeXrayState(inputState);
  root?.traverse?.((object) => {
    const role = object.userData?.xrayRole || "cabinet";
    const visible = state[role] !== false && (role !== "holes" || state.enabled);
    object.visible = visible;
    if (!object.material) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      material.userData ||= {};
      if (material.userData.xrayBaseOpacity === undefined) material.userData.xrayBaseOpacity = material.opacity ?? 1;
      const base = material.userData.xrayBaseOpacity;
      const isOuterShell = ["cabinet", "facades", "back"].includes(role);
      const opacity = state.enabled && isOuterShell ? Math.min(base, state.opacity / 100) : base;
      material.transparent = opacity < 1;
      material.opacity = opacity;
      material.depthWrite = opacity >= 0.98;
      material.needsUpdate = true;
    }
  });
  return state;
}
