import profileCatalog from './tech-data/countertop-edge-profiles.json' with {type:'json'};

export const COUNTERTOP_PROFILE_STORAGE_KEY = 'furnix.countertop-edge-profiles.v1';

export const BUILTIN_COUNTERTOP_PROFILES = Object.freeze([
  Object.freeze({id:'none', name:'Без обробки', shape:'none'}),
  ...profileCatalog.items.map(item => Object.freeze(item)),
]);

export function readCountertopProfiles() {
  if (typeof document === 'undefined') return [...BUILTIN_COUNTERTOP_PROFILES];
  try {
    const saved = JSON.parse(localStorage.getItem(COUNTERTOP_PROFILE_STORAGE_KEY) || '[]');
    if (!Array.isArray(saved)) return [...BUILTIN_COUNTERTOP_PROFILES];
    const ids = new Set(BUILTIN_COUNTERTOP_PROFILES.map(profile => profile.id));
    return [...BUILTIN_COUNTERTOP_PROFILES, ...saved.filter(profile =>
      profile?.id && !ids.has(profile.id))];
  } catch {
    return [...BUILTIN_COUNTERTOP_PROFILES];
  }
}

export function countertopProfileCompatibility(profile, material, thicknessMm) {
  if (!profile) return {compatible:false, reason:'Профіль не вибрано.'};
  if (profile.id === 'none') return {compatible:true, reason:''};
  if (profile.factoryBlankRequired) {
    if (!material?.factoryBlankArticle) return {compatible:false, reason:'Заводський постформінг потребує конкретну заводську заготовку з артикулом.'};
  }
  if (Array.isArray(profile.thicknesses) && profile.thicknesses.length &&
      !profile.thicknesses.includes(Number(thicknessMm))) {
    return {compatible:false, reason:`Профіль доступний для товщини ${profile.thicknesses.join(', ')} мм за поточними довідковими даними.`};
  }
  if (Array.isArray(material?.allowedProfileIds) && !material.allowedProfileIds.includes(profile.id)) {
    return {compatible:false, reason:'Активний артикул матеріалу позначає цей профіль як несумісний.'};
  }
  if (profile.status === 'visualization' || profile.status === 'manufacturer-visible') {
    return {compatible:true, reason:'Профіль позначений «Для візуалізації»: розміри та операція ЧПУ потребують перевірки постачальника.'};
  }
  return {compatible:true, reason:''};
}

export function countertopProfileSvg(profile, width = 320, height = 180) {
  const shape = profile?.shape || 'straight';
  const name = String(profile?.name || '').replace(/[&<>"']/g, character =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[character]);
  const common = 'fill="#d4e9e4" stroke="#95bcb2" stroke-width="3"';
  const paths = {
    none:'', straight:`<path d="M40 40 V140 H280 V40" ${common}/>`,
    eased:`<path d="M40 140 Q40 80 100 80 H220 Q280 80 280 140 Z" ${common}/>`,
    'bevel-single':`<path d="M40 140 L40 70 L100 40 H280 V140 Z" ${common}/>`,
    'bevel-double':`<path d="M40 140 L40 70 L80 40 L240 40 L280 70 V140 Z" ${common}/>`,
    'demi-bullnose':`<path d="M40 140 Q40 40 140 40 H280 V140 Z" ${common}/>`,
    'full-bullnose':`<path d="M40 140 Q40 40 160 40 Q280 40 280 140 Z" ${common}/>`,
    ogee:`<path d="M40 140 V90 Q40 40 100 40 Q150 40 160 90 Q170 140 280 140 Z" ${common}/>`,
    postforming:`<path d="M40 140 V70 Q40 30 100 30 Q280 30 280 140 Z" ${common}/>`,
  };
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${name || 'Схема торця'}">${Object.hasOwn(paths, shape) ? paths[shape] : paths.straight}<text x="160" y="168" text-anchor="middle" fill="#b8cbc6" font-size="12">${name}</text></svg>`;
}
