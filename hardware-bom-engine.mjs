// No expected BOM or drawing fixture is used by this engine.
export const HARDWARE_ENGINE_VERSION = 1;
const text = v => typeof v === 'string' && v.trim().length > 0 && v.length <= 240;
const number = v => Number.isFinite(v) && v >= 0;
const selectors = ['manufacturer', 'system', 'model', 'nominalLength', 'variant'];
const dimensions = ['width', 'height', 'depth', 'thickness', 'drawers'];
const hingeSelectors = ['manufacturer', 'system', 'model', 'variant'];
const hingeDimensions = ['width', 'height', 'depth', 'thickness', 'doors'];
const hingeUnits = ['pcs', 'pr', 'set'];
const hingeHands = ['left', 'right', 'pair', 'none'];
const hingeReviewStatuses = ['UNVERIFIED', 'DOCUMENTED', 'CONFLICT', 'VALIDATED', 'PHYSICALLY_VALIDATED'];
const hingeBases = ['per-door', 'per-cabinet'];

export function validHardwareSelection(s) {
  return s === undefined || s === null || (s && !Array.isArray(s) &&
    ['manufacturer','system','model','variant'].every(k => text(s[k])) &&
    number(s.nominalLength) && s.nominalLength > 0 && s.nominalLength <= 2000);
}

export function validateHardwareRules(document) {
  const errors = [];
  if (document?.format !== 'furnix.hardware-rules' || document.version !== 1 ||
      !Array.isArray(document.rules) || document.rules.length > 200) {
    return ['Expected furnix.hardware-rules version 1, rules array (max 200)'];
  }
  const ids = new Set();
  for (const r of document.rules) {
    if (!text(r?.id) || ids.has(r.id)) errors.push('Invalid/duplicate rule ID');
    ids.add(r?.id);
    if (!text(r?.version) || !validHardwareSelection(r?.selector) || !r?.selector) errors.push(`${r?.id}: selector/version required`);
    if (!dimensions.every(k => Array.isArray(r?.scope?.[k]) && r.scope[k].length === 2 &&
      r.scope[k].every(number) && (k === 'drawers' || r.scope[k][0] > 0) && r.scope[k][0] <= r.scope[k][1]) ||
      !r?.scope?.drawers?.every(Number.isInteger) || r?.scope?.drawers?.[1] > 100) errors.push(`${r?.id}: explicit numeric scope required`);
    const source = r?.source;
    if (!['ProDS','BXF2'].includes(source?.kind) || !text(source?.document) || !text(source?.version) ||
        !text(source?.locator) || !/^[a-f0-9]{64}$/i.test(source?.sha256 || '')) errors.push(`${r?.id}: source identity, locator and SHA-256 required`);
    if (!['UNVERIFIED','VERIFIED'].includes(r?.review?.status) ||
      (r?.review?.status === 'VERIFIED' && (!text(r.review.by) || !text(r.review.at) || !text(r.review.evidence)))) errors.push(`${r?.id}: explicit review required`);
    if (r?.complete !== true) errors.push(`${r?.id}: complete hardware scope must be explicit`);
    if (!Array.isArray(r?.components) || !r.components.length || r.components.length > 500) {
      errors.push(`${r?.id}: nonempty components required`); continue;
    }
    const componentIds = new Set();
    for (const c of r.components) {
      if (!text(c?.id) || componentIds.has(c.id) || !text(c?.article) || !text(c?.name) ||
          c?.kind !== 'purchase' || !['left','right','pair','none'].includes(c?.hand) || !['pcs','pr','set','rm'].includes(c?.unit) ||
          !['per-drawer','per-cabinet'].includes(c?.basis) || (c?.variant !== undefined && !text(c.variant)) ||
          !number(c?.quantity) || c.quantity <= 0 ||
          c.quantity > 10000 || (c.unit !== 'rm' && !Number.isInteger(c.quantity))) errors.push(`${r?.id}: invalid component ${c?.id}`);
      componentIds.add(c?.id);
    }
  }
  return errors;
}

export function parseHardwareRules(value) {
  if (typeof value === 'string' && value.length > 2_000_000) throw new Error('Rule file exceeds 2 MB');
  const document = typeof value === 'string' ? JSON.parse(value.replace(/^\ufeff/,'')) : structuredClone(value);
  const errors = validateHardwareRules(document);
  if (errors.length) throw new Error(errors.join('; '));
  return document;
}

export function validHingeSelection(s) {
  return s !== undefined && s !== null && !Array.isArray(s) &&
    hingeSelectors.every(k => text(s[k]));
}

export function validHingeGeometry(geometry) {
  return geometry && ['overlay', 'half-overlay', 'inset'].includes(geometry.mounting) &&
    ['single', 'mirrored-pair'].includes(geometry.doorLayout) &&
    typeof geometry.mirrored === 'boolean' &&
    (geometry.doorLayout !== 'mirrored-pair' || geometry.mirrored === true);
}

export function validateHingeRules(document) {
  const errors = [];
  if (document?.format !== 'furnix.hardware-hinge-rules' || document.version !== 1 ||
      document.category !== 'hinge' || !Array.isArray(document.rules) || document.rules.length > 200) {
    return ['Expected furnix.hardware-hinge-rules category hinge version 1, rules array (max 200)'];
  }
  const ids = new Set();
  for (const r of document.rules) {
    if (!text(r?.id) || ids.has(r.id)) errors.push('Invalid/duplicate hinge rule ID');
    ids.add(r?.id);
    if (!text(r?.version) || r.category !== 'hinge' || !validHingeSelection(r?.selector)) {
      errors.push(`${r?.id}: hinge category, selector and version required`);
    }
    if (!hingeDimensions.every(k => Array.isArray(r?.scope?.[k]) && r.scope[k].length === 2 &&
      r.scope[k].every(number) && r.scope[k][0] <= r.scope[k][1]) ||
      !r?.scope?.doors?.every(Number.isInteger) || r?.scope?.doors?.[0] < 1 || r?.scope?.doors?.[1] > 100) {
      errors.push(`${r?.id}: explicit hinge numeric scope required`);
    }
    if (!validHingeGeometry(r?.geometry)) errors.push(`${r?.id}: supported hinge geometry required`);
    if (r?.fastening?.pilotDepth !== 3 || r?.fastening?.independentConfirmation !== false ||
        r?.fastening?.basis !== 'current-working-setting') {
      errors.push(`${r?.id}: 3 mm current working fastening setting must be explicit and unconfirmed`);
    }
    const source = r?.source;
    if (!['ProDS', 'BXF2'].includes(source?.kind) || !text(source?.document) || !text(source?.version) ||
        !text(source?.locator) || !/^[a-f0-9]{64}$/i.test(source?.sha256 || '')) {
      errors.push(`${r?.id}: hinge source identity, locator and SHA-256 required`);
    }
    if (!hingeReviewStatuses.includes(r?.review?.status) ||
        (['VALIDATED', 'PHYSICALLY_VALIDATED'].includes(r?.review?.status) &&
          (r.review.independentConfirmation !== true || !text(r.review.evidence)))) {
      errors.push(`${r?.id}: hinge review status and independent confirmation required`);
    }
    if (r?.complete !== true) errors.push(`${r?.id}: complete hinge scope must be explicit`);
    if (!Array.isArray(r?.components) || !r.components.length || r.components.length > 500) {
      errors.push(`${r?.id}: nonempty hinge components required`); continue;
    }
    const componentIds = new Set();
    for (const c of r.components) {
      if (!text(c?.id) || componentIds.has(c.id) || !text(c?.article) || !text(c?.name) ||
          c?.kind !== 'purchase' || !hingeHands.includes(c?.hand) || !hingeUnits.includes(c?.unit) ||
          !hingeBases.includes(c?.basis) || !number(c?.quantity) || c.quantity <= 0 ||
          c.quantity > 10000 || !Number.isInteger(c.quantity)) {
        errors.push(`${r?.id}: invalid hinge component ${c?.id}`);
      }
      componentIds.add(c?.id);
    }
  }
  return errors;
}

export function parseHingeRules(value) {
  if (typeof value === 'string' && value.length > 2_000_000) throw new Error('Hinge rule file exceeds 2 MB');
  const document = typeof value === 'string' ? JSON.parse(value.replace(/^\ufeff/, '')) : structuredClone(value);
  const errors = validateHingeRules(document);
  if (errors.length) throw new Error(errors.join('; '));
  return document;
}

function hingeInput(product) {
  const p = product.parameters || {};
  const selected = p.hingeSelection || p.constructionOptions?.hinges || {};
  const doors = p.doors;
  return {
    selection: {
      manufacturer: selected.manufacturer || '',
      system: selected.system || 'CLIP top BLUMOTION',
      model: selected.model || selected.article || '',
      variant: selected.variant || 'Novyj-korpus',
    },
    width: p.width,
    height: p.height,
    depth: p.depth,
    thickness: p.thickness,
    doors,
    geometry: {
      mounting: selected.mounting || p.hingeGeometry?.mounting || '',
      doorLayout: p.hingeGeometry?.doorLayout || (doors === 2 ? 'mirrored-pair' : doors === 1 ? 'single' : ''),
      mirrored: p.hingeGeometry?.mirrored ?? doors === 2,
    },
  };
}

export function calculateHingeBom(product, ruleDocument = product.parameters?.hingeRuleSet) {
  const input = hingeInput(product);
  const base = {
    engineVersion: HARDWARE_ENGINE_VERSION,
    category: 'hinge',
    productId: product.id,
    input: structuredClone(input),
    scope: 'hinge-hardware-only',
    status: 'UNVERIFIED',
    exportReady: false,
    manufacturingReady: false,
    rule: null,
    components: [],
    issues: [],
  };
  const missing = message => ({ ...base, issues: [message] });
  if (!validHingeSelection(input.selection)) return missing('Select a concrete hinge system, model and variant');
  if (!Number.isInteger(input.doors) || input.doors < 1 || input.doors > 100 ||
      !hingeDimensions.filter(k => k !== 'doors').every(k => number(input[k]) && input[k] > 0)) {
    return missing('Invalid cabinet dimensions / door count for hinge rules');
  }
  if (!validHingeGeometry(input.geometry)) {
    return missing('Unsupported hinge geometry: use overlay, half-overlay or inset with single or mirrored-pair doors');
  }
  if (!ruleDocument) return missing('No independent hinge rule package is attached');
  const errors = validateHingeRules(ruleDocument);
  if (errors.length) return missing(`Invalid hinge rule library: ${errors.join('; ')}`);
  const matching = ruleDocument.rules.filter(r =>
    hingeSelectors.every(k => r.selector[k] === input.selection[k]) &&
    hingeDimensions.every(k => input[k] >= r.scope[k][0] && input[k] <= r.scope[k][1]) &&
    r.geometry.mounting === input.geometry.mounting &&
    r.geometry.doorLayout === input.geometry.doorLayout &&
    r.geometry.mirrored === input.geometry.mirrored);
  if (matching.length !== 1) {
    return missing(matching.length ? 'Ambiguous hinge rules: no BOM selected' :
      'No hinge rule covers this exact system, mirrored geometry and cabinet dimensions');
  }
  const r = matching[0];
  const approved = ['VALIDATED', 'PHYSICALLY_VALIDATED'].includes(r.review.status) &&
    r.review.independentConfirmation === true;
  const components = r.components.map(c => ({
    id: `${product.id}:hinge-bom:${c.id}`,
    ruleComponentId: c.id,
    article: c.article,
    name: c.name,
    hand: c.hand,
    unit: c.unit,
    quantity: c.quantity * (c.basis === 'per-door' ? input.doors : 1),
    basis: c.basis,
    status: approved ? 'VALIDATED' : r.review.status,
    source: structuredClone(r.source),
    ruleId: r.id,
    ruleVersion: r.version,
  }));
  const issues = [];
  if (r.review.status === 'UNVERIFIED') issues.push('Hinge rule package is UNVERIFIED');
  if (r.review.status === 'CONFLICT') issues.push('Hinge rule package has conflicting sources');
  if (!approved) issues.push('Independent confirmation is required before hinge export');
  return {
    ...base,
    status: approved ? 'PASS' : r.review.status,
    exportReady: approved,
    rule: { id: r.id, version: r.version, source: structuredClone(r.source), review: structuredClone(r.review),
      fastening: structuredClone(r.fastening) },
    components,
    issues,
  };
}

export function calculateHardwareBom(product, ruleDocument = product.parameters?.hardwareRuleSet ?? {format:'furnix.hardware-rules',version:1,rules:[]}) {
  const p = product.parameters || {}, selection = p.hardwareSystem ?? null;
  const input = {selection, ...Object.fromEntries(dimensions.map(k => [k,p[k]]))};
  const base = {engineVersion:HARDWARE_ENGINE_VERSION, productId:product.id, input:structuredClone(input),
    scope:'drawer-hardware-only', status:'UNVERIFIED', exportReady:false, manufacturingReady:false, rule:null, components:[], issues:[]};
  const missing = message => ({...base, issues:[message]});
  if (!validHardwareSelection(selection)) return missing('Invalid hardware system selection');
  if (!Number.isInteger(p.drawers) || p.drawers < 0 || p.drawers > 100 || !dimensions.every(k => number(p[k]) && (k === 'drawers' || p[k] > 0))) return missing('Invalid cabinet dimensions / drawer count');
  if (p.drawers === 0) return {...base,status:'PASS',exportReady:true,issues:['No drawer hardware requested']};
  if (!selection) return missing('Select a concrete drawer system; schematic drawer panels do not define hardware');
  if (p.layout || Object.keys(product.overrides || {}).length || product.customParts?.length) return missing('Custom panel geometry is outside the reviewed hardware rule scope');
  const errors = validateHardwareRules(ruleDocument);
  if (errors.length) return missing(`Invalid rule library: ${errors.join('; ')}`);
  const matching = ruleDocument.rules.filter(r => r.review.status === 'VERIFIED' &&
    selectors.every(k => r.selector[k] === selection[k]) && dimensions.every(k => p[k] >= r.scope[k][0] && p[k] <= r.scope[k][1]));
  if (matching.length !== 1) return missing(matching.length ? 'Ambiguous verified rules: no BOM selected' : 'No verified ProDS/BXF2 rule covers this exact system, variant and geometry');
  const r = matching[0];
  const components = r.components.map(c => ({
    id:`${product.id}:drawer-bom:${c.id}`, ruleComponentId:c.id, article:c.article, name:c.name,
    ...(c.variant ? {variant:c.variant} : {}),
    hand:c.hand, unit:c.unit, quantity:c.quantity * (c.basis === 'per-drawer' ? p.drawers : 1),
    basis:c.basis, status:'VERIFIED', source:structuredClone(r.source), ruleId:r.id, ruleVersion:r.version,
  }));
  if (components.some(c => !Number.isFinite(c.quantity) || c.quantity > 1_000_000)) return missing('Component quantity outside supported limits');
  return {...base,status:'PASS',exportReady:true, rule:{id:r.id,version:r.version,source:structuredClone(r.source),review:structuredClone(r.review)},components};
}

// Replace only our derived snapshot. Manual hardwareComponents remain untouched.
export function syncHardwareBom(product, ruleDocument) {
  const next = calculateHardwareBom(product,ruleDocument);
  if (JSON.stringify(product.hardwareBom) !== JSON.stringify(next)) product.hardwareBom = next;
  return product.hardwareBom;
}

export function projectHardwareBom(products, ruleDocument, getHingeInstallation, getShelfInstallation) {
  const cabinets = products.filter(p => p.type === 'cabinet');
  const results = cabinets.map(p => syncHardwareBom(p,ruleDocument));
  const issues = results.filter(r => r.status !== 'PASS').flatMap(r => r.issues.map(message => ({productId:r.productId,message})));
  const hingeResults = cabinets.map(product => ({ product, result: calculateHingeBom(product) }))
    .filter(({product}) => product.parameters?.hingeRuleSet);
  for (const {product, result} of hingeResults) {
    if (result.status !== 'PASS') issues.push(...result.issues.map(message => ({productId:product.id,message})));
  }
  if (cabinets.some(p=>!text(p.id)) || new Set(cabinets.map(p=>p.id)).size !== cabinets.length) issues.push({message:'Missing or duplicate cabinet identity'});
  const installations = [];
  function addInstallation(product, components, assignment = {}) {
    installations.push({ productId: product.id, productName: product.name || product.id, ...assignment, components });
  }
  for (const [index, product] of cabinets.entries()) {
    const drawers = results[index].components;
    if (drawers?.length) addInstallation(product, drawers.map(component => ({
      ...component, manufacturer: product.parameters.hardwareSystem.manufacturer,
    })), { label: 'Система шухляд' });
  }
  for (const product of cabinets) {
    const hingeRule = hingeResults.find(item => item.product === product)?.result;
    if (hingeRule) {
      if (hingeRule.components?.length) addInstallation(product, hingeRule.components.map(component => ({
        ...component, manufacturer: hingeRule.rule?.source?.manufacturer || product.parameters.hingeSelection?.manufacturer ||
          product.parameters.constructionOptions?.hinges?.manufacturer || 'Blum',
      })), { label: 'Петлі · правило category=hinge' });
      continue;
    }
    if (product.parameters.constructionOptions?.shelfSupports) {
      const shelves = getShelfInstallation?.(product)?.components;
      if (shelves?.length) addInstallation(product, shelves, { label: 'Полицетримачі' });
    }
    const installed = getHingeInstallation?.(product)?.components;
    if (installed?.length) {
      for (const side of new Set(installed.map(component => component.side))) {
        const components = installed.filter(component => component.side === side);
        const { doorId, sideId } = components[0];
        addInstallation(product, components, { doorId, sideId, side });
      }
      continue;
    }
    const hinges = product.parameters?.constructionOptions?.hinges;
    if (!hinges || !(hinges.article || hinges.configurationId || hinges.model || hinges.mounting || hinges.quantity)) continue;
    if (!text(hinges.article) || !['overlay', 'half-overlay', 'inset'].includes(hinges.mounting) ||
        !Number.isInteger(hinges.quantity) || hinges.quantity < 1 || hinges.quantity > 100) {
      issues.push({productId:product.id,message:'Для експорту петель виберіть позицію з артикулом, укажіть тип накладання та кількість від 1 до 100.'});
      continue;
    }
    // Export only the explicitly selected article. Preview geometry does not specify a mounting kit.
    addInstallation(product, [{id:`${product.id}:catalogue:hinges`,article:hinges.article.trim(),
      manufacturer:hinges.manufacturer || '', variant:hinges.variant || '',
      hand:'none',unit:'pcs',quantity:hinges.quantity}]);
  }
  const lines = new Map();
  for (const installation of installations) for (const component of installation.components) {
    // Preserve handed components as separate lines even when the article matches.
    const manufacturer = text(component.manufacturer) ? component.manufacturer.trim() : '';
    const variant = text(component.variant) ? component.variant.trim() : '';
    const key = JSON.stringify([manufacturer.toLowerCase(),component.article,variant,component.hand,component.unit]);
    let row = lines.get(key);
    if (!row) {
      row = {article:component.article,manufacturer,variant,hand:component.hand,unit:component.unit,
        quantity:0,componentIds:[],sources:[]};
      lines.set(key,row);
    }
    row.quantity += component.quantity; row.componentIds.push(component.id);
    const {components, ...location} = installation;
    const source = row.sources.find(item => item.productId === location.productId &&
      item.doorId === location.doorId && item.sideId === location.sideId && item.label === location.label);
    if (source) source.quantity += component.quantity;
    else row.sources.push({...location,quantity:component.quantity});
  }
  // The requested three-column format cannot express conflicting sale units.
  const units = new Map();
  for (const row of lines.values()) {
    if (!Number.isFinite(row.quantity) || row.quantity > 1_000_000) issues.push({message:`Invalid aggregated quantity for ${row.article}`});
    if (units.has(row.article) && units.get(row.article) !== row.unit) issues.push({message:`Conflicting sale units for ${row.article}`});
    units.set(row.article,row.unit);
  }
  if (!lines.size && !issues.length) issues.push({message:'Фурнітура не призначена виробам. Виберіть позицію з артикулом і вкажіть кількість.'});
  return {scope:'drawer-hardware-and-selected-hinges',status:issues.length?'UNVERIFIED':'PASS',exportReady:issues.length===0,manufacturingReady:false,results,hingeResults,installations,
    lines:[...lines.values()].map((row,i)=>({line_no:i+1,...row})),issues};
}

const csvCell = value => /[;"\r\n]/.test(String(value)) ? `"${String(value).replaceAll('"','""')}"` : String(value);
export function hardwareBomCsv(bom) {
  if (bom.status !== 'PASS' || !bom.exportReady || !bom.lines.length) {
    const details = bom.issues?.map(issue => issue.message).join(' ');
    throw new Error(`UNVERIFIED: ${details || 'Немає рядків фурнітури для експорту.'}`);
  }
  return ['line_no;article;quantity',...bom.lines.map(row => [row.line_no,row.article,row.quantity].map(csvCell).join(';'))].join('\r\n');
}

// Test/CLI comparator only; expected data is never accepted by the BOM generator.
export function compareHardwareBom(actual, expected) {
  const rows = Array.isArray(expected) ? expected : expected?.items ?? expected?.lines;
  if (!Array.isArray(rows) || !rows.length || rows.some((r,i) => r.line_no !== i+1 || !text(r.article) || !number(r.quantity) || r.quantity <= 0)) throw new Error('Expected BOM must contain sequential line_no, article and positive quantity');
  const findings = [];
  if (actual.status !== 'PASS') findings.push({status:'UNVERIFIED',message:'Calculated BOM is not verified'});
  if (actual.lines.length !== rows.length) findings.push({status:'FAIL',message:'Different line count',expected:rows.length,actual:actual.lines.length});
  rows.forEach((r,i) => {const a=actual.lines[i];if (!a || r.line_no !== a.line_no || r.article !== a.article || r.quantity !== a.quantity) findings.push({status:'FAIL',line_no:r.line_no,expected:r,actual:a??null});});
  return {status:findings.some(f=>f.status==='FAIL')?'FAIL':findings.length?'UNVERIFIED':'PASS',findings};
}
