// Prepares one supplier package from one snapshot of the project: findings, composition, preview and files.
import {createManufacturingModel, materialKey, panelSides, positive, text} from './core.mjs';
import {kronasV1} from './kronas-v1.mjs';
import {manufacturingProfiles} from './profiles.mjs';
import {partLabel} from '../part-labels.mjs';

const edgeTypes = ['default', 'ABS', 'PVC', 'aluminum', 'laser'];
const measures = ['rm', 'set', 'pr', 'pcs', 'шт'];
const mm = value => String(Math.round(value * 1000) / 1000).replace('.', ',');
const confirmed = mapping => mapping?.status === 'confirmed' && text(mapping.source) && text(mapping.article);

// Key order does not change the version.
const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().filter(key => value[key] !== undefined).map(key => [key, canonical(value[key])]))
    : value;

export function versionOf(value) {
  const data = JSON.stringify(canonical(value)) ?? '';
  let first = 0x811c9dc5, second = 0x01000193;
  for (let i = 0; i < data.length; i++) {
    first = Math.imul(first ^ data.charCodeAt(i), 0x01000193) >>> 0;
    second = Math.imul(second ^ data.charCodeAt(data.length - 1 - i), 0x811c9dc5) >>> 0;
  }
  return first.toString(16).padStart(8, '0') + second.toString(16).padStart(8, '0');
}

export const findProfile = id => manufacturingProfiles.find(profile => profile.id === id) ?? manufacturingProfiles[0];

function scope(source, productIds) {
  const model = createManufacturingModel(source, productIds);
  const live = new Set(model.products.map(product => product.id));
  const inScope = rows => (rows ?? []).filter(row => live.has(row.productId));
  return {model, gaps: inScope(source.drillingGaps), extras: inScope(source.extras)};
}

// Hardware rows of the package: one per key, whatever the number of facades or cabinets.
function hardwareRows(hardware) {
  const rows = new Map();
  for (const item of hardware) {
    const row = rows.get(item.key);
    if (row) row.count += item.count;
    else rows.set(item.key, {key: item.key, name: item.name, article: item.article ?? '', measure: item.measure ?? null, count: item.count});
  }
  return [...rows.values()];
}

// What the current selection needs mapped before a package can be formed.
export function packageRequirements(source, productIds) {
  const {model} = scope(source, productIds);
  const materials = new Map();
  let edged = false;
  for (const product of model.products) {
    for (const part of product.parts) {
      const key = materialKey(part.materialCode, part.thickness);
      const catalog = model.materials.find(row => row.code === part.materialCode);
      if (!materials.has(key)) {
        materials.set(key, {key, code: part.materialCode, thickness: part.thickness, name: catalog?.name ?? part.materialCode,
          grain: catalog?.grain ?? null, sheetWidth: catalog?.sheetWidth || null, sheetLength: catalog?.sheetLength || null});
      }
      if (part.edges?.some?.(Boolean)) edged = true;
    }
  }
  return {materials: [...materials.values()], edged, hardware: hardwareRows(model.hardware), edgeThickness: source.edgeThickness ?? null};
}

// Short list of what goes into the package, per selected product.
export function packageComposition(source, productIds) {
  const {model, gaps, extras} = scope(source, productIds);
  return model.products.map(product => {
    const operations = model.operations.filter(op => op.productId === product.id);
    return {
      id: product.id, name: product.name,
      details: product.parts.length,
      units: product.parts.reduce((sum, part) => sum + (part.count ?? 1), 0),
      hardware: hardwareRows(model.hardware.filter(item => item.productId === product.id)),
      drilling: operations.length,
      other: extras.filter(item => item.productId === product.id).length + gaps.filter(item => item.productId === product.id).length,
    };
  });
}

function describeOperations(model) {
  return model.operations.map(op => {
    const product = model.products.find(item => item.id === op.productId);
    const part = product?.parts.find(item => item.id === op.partId);
    return {
      product: product?.name ?? 'Невідомий виріб', part: part ? partLabel(part.name) : op.partId, partId: op.partId,
      kind: op.kind ?? 'свердління', face: op.face ?? '', anchor: op.anchor ?? '',
      x: op.x ?? null, y: op.y ?? null, diameter: op.diameter, depth: op.depth, status: op.status ?? 'UNVERIFIED',
      ...(op.shelfIds ? { shelfIds: op.shelfIds, article: op.article, side: op.side, local: op.local, axis: op.axis,
        projectParameters: op.projectParameters } : {}),
      ...(op.wallShelf ? { wallShelf: true, article: op.article, side: op.side, local: op.local, axis: op.axis } : {}),
      ...(op.aventos ? { aventos: true, article: op.article, side: op.side, local: op.local, axis: op.axis } : {}),
      note: op.discrepancy
        ? `пробна глибина ${mm(op.depth)} мм; ${op.discrepancy.document}, ${op.discrepancy.locator}: ${mm(op.discrepancy.depth)} мм` : '',
      source: [op.source?.document, op.source?.version, op.source?.locator].filter(Boolean).join(' · '),
    };
  });
}

const drillingReason = op => op.wallShelf && op.side === 'v-max'
  ? 'Профіль KRONAS не підтримує поздовжнє свердління із задньої крайки настінної полиці'
  : `формат KRONAS у FURNIX не передає присадку ${op.aventos ? 'AVENTOS' : op.wallShelf ? 'настінної полиці' : op.shelfIds ? 'полицетримачів' : 'петель'}: сторони деталі та система координат внутрішньої площини не підтверджені постачальником`;
const drillingAction = 'Виберіть пакет «Тільки розкрій і крайка» та передайте присадку окремим завданням після пробної присадки.';

function operationGroups(operations) {
  const groups = new Map();
  for (const op of operations) {
    const key = JSON.stringify([op.product, op.partId, op.kind, op.status]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(op);
  }
  return [...groups.values()].map(list => {
    const [first] = list;
    const heights = list.every(op => Number.isFinite(op.y)) ? ` (Y ${list.map(op => mm(op.y)).join('; ')} мм)` : '';
    return {
      product: first.product,
      target: `${first.part} · ${first.kind}, Ø${mm(first.diameter)} × ${mm(first.depth)} мм × ${list.length}${heights}`,
      status: first.status, note: first.note, operation: first,
    };
  });
}

// Checks of the mappings that the format itself requires, with the field that fixes them.
function mappingFindings(requirements, settings) {
  const findings = [];
  const add = (target, reason, action, field) => findings.push({level: 'error', product: 'Зіставлення', target, reason, action, field});
  for (const material of requirements.materials) {
    const mapping = settings.materials?.[material.key];
    const target = `${material.name} · ${mm(material.thickness)} мм`;
    const field = ['materials', material.key];
    if (![mapping?.sheetWidth ?? material.sheetWidth, mapping?.sheetLength ?? material.sheetLength].every(positive)) {
      add(target, 'не задано розміри листа в мм', 'Вкажіть ширину та довжину листа.', field);
    }
    if (mapping?.status === 'confirmed' && !text(mapping.article)) add(target, 'зіставлення підтверджене без артикула', 'Вкажіть артикул постачальника.', field);
  }
  if (requirements.edged) {
    const edge = settings.edges?.default;
    const field = ['edges', 'default'];
    if (!confirmed(edge)) add('Крайка', 'не зіставлена з артикулом постачальника', 'Вкажіть артикул і джерело крайки та позначте підтвердження.', field);
    if (!text(edge?.name) || !edgeTypes.includes(edge?.type) || typeof edge?.laser !== 'boolean' || !positive(edge?.width) || !positive(edge?.thickness)) {
      add('Крайка', 'не заповнені назва, тип, лазерність, ширина або товщина', 'Заповніть усі поля крайки.', field);
    } else if (positive(requirements.edgeThickness) && edge.thickness !== requirements.edgeThickness) {
      add('Крайка', `товщина ${mm(edge.thickness)} мм не збігається з налаштуванням проєкту ${mm(requirements.edgeThickness)} мм`,
        'Виправте товщину крайки в зіставленні або в налаштуваннях проєкту.', field);
    }
    if (!['PUR', 'EVA'].includes(settings.glue?.type) || !['transparent', 'white'].includes(settings.glue?.color)) {
      add('Клей', 'не задано тип або колір клею', 'Виберіть тип і колір клею.', ['glue', '']);
    }
  }
  for (const item of requirements.hardware) {
    const mapping = settings.hardware?.[item.key];
    const measure = mapping?.measure ?? item.measure;
    if (mapping?.status === 'confirmed' && !text(mapping.article)) {
      add(item.name, 'зіставлення підтверджене без артикула', 'Вкажіть артикул постачальника.', ['hardware', item.key]);
    }
    if (!measures.includes(measure)) add(item.name, `одиниця виміру «${measure ?? 'не задана'}» не підтримується форматом`,
      'Виберіть одиницю: pcs, set, pr, rm або шт.', ['hardware', item.key]);
  }
  return findings;
}

function reportText(result, profile, packageType, source) {
  const lines = [
    `FURNIX → ${profile.program} · ${profile.format} ${profile.version}`,
    `Пакет: ${packageType.label}`,
    'Призначення: КОНТРОЛЬНИЙ ІМПОРТ. Виробнича сумісність не підтверджена.',
    `Версія даних проєкту: ${result.version}`,
    `Проєкт: ${source.project.id}`,
    '',
    `Виробів: ${result.counts.products}; деталей: ${result.counts.details}; одиниць деталей: ${result.counts.units}`,
    `Позицій фурнітури: ${result.counts.hardware.length}`,
    ...result.counts.hardware.map(item => `  ${item.name}: ${item.count} ${item.measure ?? ''} (артикул у файлі: ${item.mappedArticle ?? 'немає'})`),
    `Операцій свердління в пакеті: ${result.counts.drillingIncluded}`,
    `Операцій свердління поза пакетом: ${result.operations.length}`,
    '',
    'НЕ ПЕРЕДАНІ ОПЕРАЦІЇ',
    ...(result.notTransferred.length ? result.notTransferred.map((row, i) => `${i + 1}. ${row.product} · ${row.part} · ${row.operation}` +
      `${Number.isFinite(row.x) ? ` · X ${mm(row.x)} Y ${mm(row.y)} · Ø${mm(row.diameter)} × ${mm(row.depth)} мм` : ''}` +
      `${row.face ? ` · сторона: ${row.face}, ${row.anchor}` : ''} · статус: ${row.status}${row.note ? ` · ${row.note}` : ''}`) : ['немає']),
    '',
    'ПОПЕРЕДЖЕННЯ',
    ...result.findings.filter(item => item.level === 'warning')
      .map(item => `- ${item.product} · ${item.target}: ${item.reason}. Дія: ${item.action}`),
    '',
    'ДЛЯ ВИРОБНИЧОГО ЕКСПОРТУ БРАКУЄ',
    ...profile.missing.map(item => `- ${item}`),
    ...profile.drillingMissing.map(item => `- ${item}`),
  ];
  return lines.join('\r\n');
}

export function preparePackage({source, productIds, profileId = 'kronas', packageId = 'cutting', settings = {}}) {
  const profile = findProfile(profileId);
  const packageType = profile.packages.find(item => item.id === packageId) ?? profile.packages[0];
  const {model, gaps, extras} = scope(source, productIds);
  const version = versionOf({source, productIds: model.products.map(product => product.id)});
  const operations = describeOperations(model);
  const requirements = packageRequirements(source, productIds);
  const findings = [];
  const add = (level, product, target, reason, action, field = null) => findings.push({level, product, target, reason, action, field});
  // Anything that only drilling needs blocks the drilling package and is reported by the cutting one.
  const drillingLevel = packageType.drilling ? 'error' : 'warning';
  const notIncluded = packageType.drilling ? '' : ' Не входить у пакет «тільки розкрій».';

  if (!profile.adapter) {
    add('error', 'Профіль', profile.supplier, 'профіль не налаштований, файли в його форматі не формуються',
      'Виберіть налаштований профіль або додайте специфікацію формату постачальника.');
  }
  if (!model.products.length) add('error', 'Проєкт', 'Вироби', 'не вибрано жодного виробу', 'Позначте хоча б один виріб для експорту.');
  for (const issue of model.issues) add('error', 'Проєкт', '', issue, 'Усуньте причину в проєкті та перевірте пакет повторно.');
  for (const product of model.products) {
    for (const note of product.notes ?? []) {
      if (note.scope === 'drilling') add(drillingLevel, product.name, note.target, note.reason + notIncluded, note.action);
      else add('error', product.name, note.target, note.reason, note.action);
    }
    for (const part of product.parts) {
      if (![part.length, part.width, part.thickness].every(positive)) {
        add('error', product.name, partLabel(part.name), 'недопустимі розміри деталі', 'Виправте розміри деталі.');
      }
      if (!text(part.materialCode)) add('error', product.name, partLabel(part.name), 'не задано матеріал', 'Виберіть матеріал деталі.');
    }
  }

  // The adapter receives no universal drilling: it cannot express it, and the drilling package blocks on it below.
  const adapterModel = {...model, operations: [], issues: [], products: model.products.map(product => ({
    ...product, issues: [],
    parts: product.parts.map(part => packageType.drilling ? part : {...part, holes: undefined}),
  }))};
  const names = model.products.map(product => product.name);
  const options = {...settings, name: settings.name || (names.length === 1 ? names[0] : 'Проєкт FURNIX')};
  const built = profile.adapter && model.products.length ? kronasV1.build(adapterModel, options) : null;
  const data = built?.data ?? null;

  if (built) {
    findings.push(...mappingFindings(requirements, settings));
    const grouped = new Map();
    for (const raw of built.findings) {
      // Four sides of one edge band are one remark.
      const item = raw.field?.[0] === 'edges' ? {...raw, reason: 'потрібне підтверджене зіставлення крайки з джерелом'} : raw;
      const key = JSON.stringify([item.product, item.reason, item.field]);
      if (!grouped.has(key)) grouped.set(key, {...item, targets: new Set()});
      const entry = grouped.get(key);
      if (item.field?.[0] === 'materials') {
        // The adapter reports a material once; the remark concerns every part made of it.
        for (const product of model.products.filter(row => row.name === item.product)) {
          for (const part of product.parts) {
            if (materialKey(part.materialCode, part.thickness) === item.field[1]) entry.targets.add(partLabel(part.name));
          }
        }
      } else if (item.target) entry.targets.add(partLabel(item.target));
    }
    for (const {targets, product, reason, action, field} of grouped.values()) {
      const list = [...targets];
      add('error', product, list.length > 3 ? `${list.slice(0, 3).join(', ')} та ще ${list.length - 3}` : list.join(', '), reason, action, field);
    }
    // Schema paths are a safety net: they are shown when nothing else explains the refusal.
    if (!findings.some(item => item.level === 'error')) {
      for (const message of kronasV1.validate(data)) {
        add('error', 'Формат', '', message, 'Перевірте вказане поле: файл не відповідає специфікації.');
      }
    }
  }

  const notTransferred = [];
  const included = packageType.drilling && data ? data.details.reduce((sum, detail) => sum + detail.holes.length, 0) : 0;
  for (const op of operations) {
    notTransferred.push({product: op.product, part: op.part, operation: op.kind, face: op.face, anchor: op.anchor,
      x: op.x, y: op.y, diameter: op.diameter, depth: op.depth, status: op.status, note: op.note, source: op.source,
      reason: packageType.drilling ? drillingReason(op) : 'пакет «тільки розкрій» не містить свердління'});
  }
  for (const group of operationGroups(operations)) {
    add(drillingLevel, group.product, group.target,
      `${packageType.drilling ? drillingReason(group.operation) : 'свердління не входить у пакет «тільки розкрій»'}. Статус розрахунку: ${group.status}${group.note ? `; ${group.note}` : ''}. Виробничу готовність не підтверджено`,
      packageType.drilling ? drillingAction : 'Передайте ці отвори виробництву окремим завданням.');
  }
  const partName = (productId, partId) => {
    const part = model.products.find(item => item.id === productId)?.parts.find(item => item.id === partId);
    return part ? partLabel(part.name) : 'Виріб';
  };
  const productName = productId => model.products.find(item => item.id === productId)?.name ?? 'Невідомий виріб';
  for (const item of [...gaps, ...extras]) {
    const product = productName(item.productId);
    const part = item.partId ? partName(item.productId, item.partId) : item.target ?? 'Виріб';
    notTransferred.push({product, part, operation: item.operation, face: '', anchor: '', x: item.x ?? null, y: item.y ?? null,
      diameter: item.diameter ?? null, depth: item.depth ?? null, status: item.status ?? 'UNVERIFIED', note: item.reason, source: '',
      ...(item.geometry ? {partId: item.partId, geometry: item.geometry} : {}),
      reason: item.reason});
    add(drillingLevel, product, `${part} · ${item.operation}`, `${item.reason}${notIncluded}`, item.action);
  }
  if (!packageType.drilling) {
    for (const product of model.products) {
      for (const part of product.parts) {
        if (!part.holes?.length) continue;
        notTransferred.push({product: product.name, part: partLabel(part.name), operation: `отвори деталі: ${part.holes.length}`,
          face: '', anchor: '', x: null, y: null, diameter: null, depth: null, status: 'UNVERIFIED', note: '', source: '',
          reason: 'пакет «тільки розкрій» не містить свердління'});
        add('warning', product.name, partLabel(part.name), `отвори деталі (${part.holes.length}) не входять у пакет «тільки розкрій»`,
          'Передайте ці отвори виробництву окремим завданням.');
      }
    }
  }
  if (built) {
    add('warning', 'Формат', 'Розміри деталей', 'l і h передаються як є; чистові це чи пильні розміри, постачальник не підтвердив',
      'Звірте розміри з вимогами філії перед замовленням.');
    if (requirements.edged) {
      add('warning', 'Формат', 'Сторони крайки', 'відповідність top, bottom, left, right фізичним сторонам не перевірена імпортом',
        'Перевірте крайки у програмі-отримувачі на асиметричній деталі.');
    }
    if (data.furnitures.length) {
      add('warning', 'Формат', 'Фурнітура', 'у форматі фурнітура не прив’язана до виробу, однакові артикули об’єднані',
        'Звірте загальні кількості зі специфікацією.');
    }
  }

  const errors = findings.filter(item => item.level === 'error');
  const hardware = hardwareRows(model.hardware).map((item, index) => ({
    ...item, mappedArticle: data?.furnitures[index]?.article ?? null,
    measure: data?.furnitures[index]?.measure ?? item.measure,
  }));
  const result = {
    version, profile, packageType, findings, operations, notTransferred,
    composition: packageComposition(source, productIds),
    counts: {
      products: model.products.length,
      details: model.products.reduce((sum, product) => sum + product.parts.length, 0),
      units: model.products.reduce((sum, product) => sum + product.parts.reduce((n, part) => n + (part.count ?? 1), 0), 0),
      materials: data?.materials.length ?? 0,
      edgedSides: data ? data.details.reduce((sum, detail) => sum + panelSides.filter(side => detail.edges[side] !== null).length * detail.count, 0) : 0,
      hardware, drillingIncluded: included,
      drillingByKind: Object.entries(operations.reduce((table, op) => ({...table, [op.kind]: (table[op.kind] ?? 0) + 1}), {})),
    },
    ready: !errors.length && !!data,
    blockedReason: errors.length
      ? `Помилок: ${errors.length}. ${errors[0].product}${errors[0].target ? ` · ${errors[0].target}` : ''}: ${errors[0].reason}.` : '',
    files: [],
  };
  if (result.ready) {
    const stem = `furnix-${profile.id}-v1-${packageType.id}`;
    result.files = [
      {name: `${stem}-CONTROL-IMPORT-TEST.json`, type: 'application/json;charset=utf-8', content: JSON.stringify(data, null, 2),
        description: `Файл у форматі ${profile.format} ${profile.version} для контрольного імпорту.`},
      {name: `${stem}-REPORT.txt`, type: 'text/plain;charset=utf-8', content: `﻿${reportText(result, profile, packageType, source)}`,
        description: 'Склад пакета, версія даних, непередані операції та відсутні підтвердження.'},
    ];
  }
  result.diagnostic = {
    name: `furnix-${profile.id}-v1-DIAGNOSTIC-NOT-FOR-PRODUCTION.json`,
    content: JSON.stringify({
      diagnostic: true, production_ready: false, supplier: profile.id, package: packageType.id, data_version: version,
      errors: errors.map(item => `${item.product}${item.target ? ` / ${item.target}` : ''}: ${item.reason}`),
      findings: findings.map(({field, ...item}) => item), missing_for_production: [...profile.missing, ...profile.drillingMissing],
      drilling_operations: operations.map(({partId, ...op}) => op.shelfIds || op.wallShelf || op.aventos ? {...op, partId} : op),
      not_transferred: notTransferred, payload: data,
    }, null, 2),
  };
  return result;
}
