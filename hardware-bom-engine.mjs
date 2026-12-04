// No expected BOM or drawing fixture is used by this engine.
export const HARDWARE_ENGINE_VERSION = 1;
const text = v => typeof v === 'string' && v.trim().length > 0 && v.length <= 240;
const number = v => Number.isFinite(v) && v >= 0;
const selectors = ['manufacturer', 'system', 'model', 'nominalLength', 'variant'];
const dimensions = ['width', 'height', 'depth', 'thickness', 'drawers'];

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
          !['per-drawer','per-cabinet'].includes(c?.basis) || !number(c?.quantity) || c.quantity <= 0 ||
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

export function projectHardwareBom(products, ruleDocument, getHingeInstallation) {
  const cabinets = products.filter(p => p.type === 'cabinet');
  const results = cabinets.map(p => syncHardwareBom(p,ruleDocument));
  const issues = results.filter(r => r.status !== 'PASS').flatMap(r => r.issues.map(message => ({productId:r.productId,message})));
  if (cabinets.some(p=>!text(p.id)) || new Set(cabinets.map(p=>p.id)).size !== cabinets.length) issues.push({message:'Missing or duplicate cabinet identity'});
  const components = results.flatMap(result => result.components);
  for (const product of cabinets) {
    const installed = getHingeInstallation?.(product)?.components;
    if (installed?.length) {
      components.push(...installed);
      continue;
    }
    const hinges = product.parameters?.constructionOptions?.hinges;
    if (!hinges || !(hinges.article || hinges.configurationId || hinges.model || hinges.mounting || hinges.quantity)) continue;
    if (!text(hinges.article) || !['overlay', 'half-overlay', 'inset'].includes(hinges.mounting) ||
        !Number.isInteger(hinges.quantity) || hinges.quantity < 1 || hinges.quantity > 100) {
      issues.push({productId:product.id,message:'Для экспорта петель выберите позицию с артикулом, укажите тип наложения и количество от 1 до 100.'});
      continue;
    }
    // Export only the explicitly selected article. Preview geometry does not specify a mounting kit.
    components.push({id:`${product.id}:catalogue:hinges`,article:hinges.article.trim(),hand:'none',unit:'pcs',quantity:hinges.quantity});
  }
  const lines = [];
  for (const component of components) {
    // Preserve handed components as separate lines even when the article matches.
    const key = JSON.stringify([component.article,component.hand,component.unit]);
    let row = lines.find(row => row.key === key);
    if (!row) { row = {key,article:component.article,hand:component.hand,unit:component.unit,quantity:0,componentIds:[]}; lines.push(row); }
    row.quantity += component.quantity; row.componentIds.push(component.id);
  }
  // The requested three-column format cannot express conflicting sale units.
  const units = new Map();
  for (const row of lines) {
    if (!Number.isFinite(row.quantity) || row.quantity > 1_000_000) issues.push({message:`Invalid aggregated quantity for ${row.article}`});
    if (units.has(row.article) && units.get(row.article) !== row.unit) issues.push({message:`Conflicting sale units for ${row.article}`});
    units.set(row.article,row.unit);
  }
  if (!lines.length && !issues.length) issues.push({message:'Фурнитура не назначена изделиям. Выберите позицию с артикулом и укажите количество.'});
  return {scope:'drawer-hardware-and-selected-hinges',status:issues.length?'UNVERIFIED':'PASS',exportReady:issues.length===0,manufacturingReady:false,results,
    lines:lines.map(({key,...row},i)=>({line_no:i+1,...row})),issues};
}

const csvCell = value => /[;"\r\n]/.test(String(value)) ? `"${String(value).replaceAll('"','""')}"` : String(value);
export function hardwareBomCsv(bom) {
  if (bom.status !== 'PASS' || !bom.exportReady || !bom.lines.length) {
    const details = bom.issues?.map(issue => issue.message).join(' ');
    throw new Error(`UNVERIFIED: ${details || 'Нет строк фурнитуры для экспорта.'}`);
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
