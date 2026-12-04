// Writes the CSV outputs of the 3860 / 1.CB control module and compares them with an earlier parts CSV.
// Usage: node tools/build-3860-1sb.mjs [previous-parts.csv]
import fs from 'node:fs';
import { PROFILE_BASE_1SB, PROFILE_MATERIALS_1SB, precisionParts } from '../cad-precision-profile.mjs';
import { buildPrecisionBom } from '../precision-bom.mjs';
import { validatePrecision, parsePrecisionReference } from '../precision-validation.mjs';

const root = new URL('../', import.meta.url);
const read = name => fs.readFileSync(new URL(`tech-data/precision/${name}`, root), 'utf8');
const reference = parsePrecisionReference(read('3860-1sb-reference.json'));
const mounting = JSON.parse(read('3860-1sb-mounting-source.json'));
const second = JSON.parse(read('3860-2sb-mounting-source.json'));
const product = { id: 'control-1sb', type: 'cabinet', name: PROFILE_BASE_1SB.name, parameters: structuredClone(PROFILE_BASE_1SB),
  overrides: {}, customParts: [], hardwareComponents: [] };
const parts = precisionParts(product);
const bom = buildPrecisionBom([product], precisionParts, PROFILE_MATERIALS_1SB, mounting);
const report = validatePrecision(reference, bom);

const out = new URL('reports/3860-1sb/', root);
fs.mkdirSync(out, { recursive: true });
const csv = rows => `﻿${rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(';')).join('\r\n')}\r\n`;
const write = (name, rows) => fs.writeFileSync(new URL(name, out), csv(rows), 'utf8');

write('3860-1sb-parts.csv', [['Изделие', 'Деталь', 'Длина_X_мм', 'Ширина_Z_мм', 'Толщина_Y_мм', 'Материал',
  'Кількість', 'Позиція', 'Кромка_L1', 'Кромка_L2', 'Кромка_W1', 'Кромка_W2', 'Напрямок_текстури', 'Статус'],
  ...parts.map(p => {
    const material = PROFILE_MATERIALS_1SB.find(m => m.code === p.material);
    const edges = p.edgeBands.map((band, index) => band
      ? `${['L1','L2','W1','W2'][index]}:${band.thickness ?? 'не підтверджено'}мм`
      : '');
    return [product.name, p.name, p.length, p.width, p.thickness, p.material, 1, p.position,
      ...edges, material?.grain || 'не задано', p.verification];
  })]);

write('3860-1sb-hardware-bom.csv', [['Вузол', 'Артикул', 'Назва (як у джерелі)', 'Кількість', 'Одиниця', 'Довжина_мм', 'Стор. креслення', 'Статус'],
  ...[...bom.hardware, ...bom.services].map(r => ['1.СБ', r.article, r.name, r.quantity, '', '', r.source_page, r.status]),
  ...bom.profiles.map(r => ['1.СБ', r.article, r.name, r.quantity, 'pcs', r.length, 6, r.status]),
  ...bom.drawerHardware.map(r => [r.assemblyId, r.article, r.name, r.quantity, '', '', r.source_page, r.status])]);

write('3860-1sb-drill-operations.csv', [['Деталь', 'Екземпляр', '№', 'Тип', 'Сторона', 'Прив’язка', 'X_мм', 'Y_мм', 'Діаметр_мм', 'Глибина_мм', 'Примітка / параметри', 'Походження', 'Статус'],
  ...bom.operations.filter(o => o.type === 'drilling').map(o => [o.part_id, o.instance, o.number, 'свердління', o.face_source, o.anchor_source, o.x_mm, o.y_mm, o.diameter_mm, o.depth_source_mm, o.note_source, `карта VIYARPRO, стор. ${o.source_page}`, o.status]),
  ...mounting.other_operations.map(o => [o.part_id, 1, '', o.type, o.edge_source, '', o.x_source_mm ?? o.offset_source_mm, o.y_source_mm, '', o.depth_mm, `r${o.radius_mm}${o.size_source_mm ? `; ${o.size_source_mm.join('×')}` : ''}`, `карта VIYARPRO, стор. ${o.source_page}`, 'UNVERIFIED']),
  ...bom.derivedOperations.map(o => [parts.find(p => p.id === o.partId).name, 1, '', 'паз під дно', '', '', '', '', '', o.depth_mm, 'ширина та відступ невідомі', 'виведено з розмірів', o.status])]);

const sameHole = h => JSON.stringify([h.part_id.slice(2), h.instance, h.face_source, h.anchor_source, h.x_mm, h.y_mm, h.depth_source_mm, h.diameter_mm, h.note_source]);
const firstSet = mounting.holes.map(sameHole), secondSet = new Set(second.holes.map(sameHole));
const failed = report.findings.filter(f => f.status === 'FAIL');
const summary = { failedBy: failed.reduce((c, f) => ({ ...c, [f.category]: (c[f.category] || 0) + 1 }), {}), status: report.status, productionReady: report.productionReady, counts: report.counts, panels: parts.length,
  drilling: bom.operations.filter(o => o.type === 'drilling').length, cuts: mounting.other_operations.length,
  drillingAlsoIn2sb: firstSet.filter(k => secondSet.has(k)).length, derived: bom.derivedValues.map(v => [v.rule, v.value]) };

if (process.argv[2]) {
  const rows = fs.readFileSync(process.argv[2], 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/).slice(1)
    .map(line => line.slice(1, -1).split('";"')).map(([, name, length, width, thickness, material]) => ({ name, length, width, thickness, material }));
  summary.previousRows = rows.length;
  write('3860-1sb-previous-csv.csv', [['Деталь', 'Довжина', 'Ширина', 'Товщина', 'Матеріал'], ...rows.map(r => Object.values(r))]);
}
console.log(JSON.stringify(summary, null, 1));
