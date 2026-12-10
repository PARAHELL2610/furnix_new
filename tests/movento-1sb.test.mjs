import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { movento760Box, movento760Issues } from '../movento-drawer.mjs';
import { PROFILE_BASE, PROFILE_BASE_1SB, PROFILE_MATERIALS_1SB, precisionParts, validPrecisionConstruction } from '../cad-precision-profile.mjs';
import { buildPrecisionBom, precisionHardwareRows } from '../precision-bom.mjs';
import { validatePrecision, parsePrecisionReference } from '../precision-validation.mjs';

const read = name => fs.readFileSync(new URL(`../tech-data/precision/${name}`, import.meta.url), 'utf8');
const reference = parsePrecisionReference(read('3860-1sb-reference.json'));
const mounting = JSON.parse(read('3860-1sb-mounting-source.json'));
const product = () => ({ id: 'control-1', type: 'cabinet', name: '1.СБ', parameters: structuredClone(PROFILE_BASE_1SB),
  overrides: {}, customParts: [], hardwareComponents: [] });
const bom = (p, source = mounting) => buildPrecisionBom([p], precisionParts, PROFILE_MATERIALS_1SB, source);

test('MOVENTO rules give the drawer box of the 1.CB drawings', () => {
  const box = movento760Box({ innerCabWidth: 714, nominalLength: 450, sideThickness: 10, grooveDepth: 4 });
  assert.deepEqual(box, { innerWidth: 672, outerWidth: 692, sideLength: 440, bottom: { length: 680, width: 428 }, shaftLength: 399 });
  assert.equal(movento760Box({ innerCabWidth: 714, nominalLength: 450, sideThickness: 16, grooveDepth: 4 }).outerWidth, 704);
  assert.deepEqual(movento760Issues({ sideThickness: 17 }).map(i => i.status), ['FAIL']);
  assert.deepEqual(movento760Issues({ sideThickness: 10 }).map(i => i.code), ['MOVENTO_SIDE_BELOW_PRODS_RANGE']);
  assert.deepEqual(movento760Issues({ sideThickness: 16 }), []);
});

test('1.CB exports separate decorative facades, structural fronts and two drawer bottoms', () => {
  const p = product();
  const result = bom(p);
  assert.equal(result.panels.filter(row => /^1\.[12]\.1$/.test(row.position)).length, 2);
  assert.equal(result.panels.filter(row => /фасад/i.test(row.name)).length, 2);
  assert.equal(result.panels.filter(row => /передня стінка/i.test(row.name)).length, 2);
  assert.equal(result.panels.filter(row => /боковина/i.test(row.name)).length, 4);
  assert.ok(result.panels.every(row => row.quantity === 1));
  assert.ok(result.panels.every(row => row.edgeBands.length === 4));
  assert.ok(result.materials.every(row => row.status === 'UNVERIFIED'));
});

test('the 1.CB profile reproduces all 17 panels, drilling, cuts and parent hardware of the reference', () => {
  const p = product();
  p.parameters.construction.drawerBox.sideThickness = 10;
  const result = bom(p);
  assert.ok(validPrecisionConstruction(p.parameters));
  assert.equal(result.panels.length, 17);
  assert.equal(new Set(result.panels.map(row => row.id)).size, 17);
  assert.ok(!result.panels.some(row => /крыша|кришка|ХДФ/i.test(`${row.name} ${row.material}`)));
  const report = validatePrecision(reference, result);
  assert.deepEqual(report.findings.filter(f => f.status === 'FAIL'), []);
  assert.equal(report.productionReady, false);
  assert.equal(result.operations.filter(o => o.type === 'drilling').length, 102);
  assert.equal(result.hardware.length + result.services.length, 18);
  assert.deepEqual(result.drawerHardware.map(r => r.quantity), [6, 4, 6, 4]);
  assert.equal(result.derivedOperations.length, 8);
  assert.equal(result.profiles[0].length, result.derivedValues.find(v => v.rule.startsWith('вал')).value);
  assert.deepEqual(result.hardware.filter(r => r.article === 'T51.7601').map(r => [r.name.split(', ').at(-1), r.quantity]),
    [['левый', 2], ['правый', 2]]);
});

test('new control cabinets get 16 mm drawer walls and report the deviation from the drawings', () => {
  const result = bom(product());
  const size = position => result.panels.filter(r => r.position === position).map(r => [r.length, r.width, r.thickness])[0];
  assert.deepEqual(size('1.1.1'), [680, 416, 18]);
  assert.deepEqual(size('1.1.2'), [440, 200, 16]);
  assert.deepEqual(size('1.1.3'), [704, 200, 16]);
  assert.deepEqual(size('1.1.4'), [704, 200, 16]);
  assert.equal(result.operations.filter(o => o.type === 'drilling').length, 102);
  assert.ok(result.issues.some(i => i.code === 'DRAWER_WALL_DEVIATES'));
  assert.ok(!result.issues.some(i => i.code.startsWith('MOVENTO_SIDE')));
  const failed = validatePrecision(reference, result).findings.filter(f => f.status === 'FAIL');
  assert.ok(failed.length && failed.every(f => /part-3860-1sb-1\.[12]\.[1-4]/.test(f.key)));
});

test('diagnostic hardware CSV keeps the 1.CB assemblies, handed locks and unknown sale units', () => {
  const p = product();
  p.parameters.construction.bomOverrides = { '1sb-bom-15': { article: '760H4500S', quantity: 3, unit: 'pr' } };
  const [columns, ...rows] = precisionHardwareRows(bom(JSON.parse(JSON.stringify(p))), mounting.source);
  const records = rows.map(row => Object.fromEntries(columns.map((column, i) => [column, row[i]])));
  assert.equal(records.length, 23);
  assert.ok(records.every(row => row.product_id === p.id && row.status === 'UNVERIFIED'));
  const runners = records.find(row => row.article === '760H4500S');
  assert.equal(runners.quantity, 3);
  assert.equal(runners.unit, 'pr');
  assert.equal(runners.side, '');
  assert.deepEqual(records.filter(row => row.article === 'T51.7601').map(row => [row.side, row.quantity, row.unit]),
    [['left', 2, null], ['right', 2, null]]);
  assert.deepEqual(records.filter(row => row.article === '60837').map(row => [row.node_id, row.quantity]),
    [['1.СБ', 14], ['1.1.СБ', 6], ['1.2.СБ', 6]]);
  assert.equal(records.find(row => row.type === 'derived_profile').length_mm, 399);
});

test('resizing recalculates drawer walls and does not carry source drilling over', () => {
  const p = product();
  p.parameters.width = 800;
  const result = bom(p);
  assert.equal(result.panels.find(r => r.position === '1.1.3').length, 754);
  assert.equal(result.panels.find(r => r.position === '1.1.1').length, 730);
  assert.equal(result.operations.length, 0);
  p.parameters.construction.drawerBox.sideThickness = 17;
  assert.equal(validPrecisionConstruction(p.parameters), false);
});

test('mounting data of the other module is refused and 2.CB stays as it was', () => {
  const other = JSON.parse(read('3860-2sb-mounting-source.json'));
  assert.ok(bom(product(), other).issues.some(i => i.code === 'SOURCE_MISSING'));
  assert.equal(precisionParts({ id: 'two', parameters: structuredClone(PROFILE_BASE) }).length, 7);
  assert.equal(validPrecisionConstruction({ ...structuredClone(PROFILE_BASE), construction: { ...structuredClone(PROFILE_BASE.construction), drawerBox: {} } }), false);
});
