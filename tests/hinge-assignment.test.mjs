// Stage 2: hinges are assigned facade by facade, edited, removed and refused with a stated reason.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditor } from './support/editor-harness.mjs';
import { DEMO } from './support/stage2-cases.mjs';
import { assignFacadeHinges, hingeProblems, removeFacadeHinges } from '../hinge-installation.mjs';

function wardrobe(changes = {}) {
  const editor = createEditor();
  editor.context.input = { ...DEMO, height: 1600, ...changes };
  editor.run('products.push(newCabinet(input));selectItem(products[0].id)');
  editor.prepare();
  const json = expression => JSON.parse(editor.run(`JSON.stringify(${expression})`));
  Object.assign(editor.context, { assignFacadeHinges, removeFacadeHinges });
  const door = number => json(`generatedParts(products[0]).find(part=>part.name==="Фасад ${number}").id`);
  const apply = expression => editor.run(`(() => {
    const product = products[0];
    const partsFor = parameters => generatedParts({ ...product, parameters });
    const center = part => partLocalBox(part, product).center;
    const choice = product.parameters.constructionOptions?.hinges;
    const hinges = ${expression};
    const options = { ...product.parameters.constructionOptions, hinges };
    if (!hinges) delete options.hinges;
    product.parameters = { ...product.parameters, constructionOptions: options };
  })()`);
  const assign = (number, changes = {}) => apply(
    `assignFacadeHinges(product, partsFor, center, ${JSON.stringify(door(number))}, ${JSON.stringify(changes)})`);
  return { editor, json, door, assign, apply, result: () => json('getHingeInstallation(products[0])'),
    bom: () => json('projectHardwareBom(products, undefined, getHingeInstallation).lines.map(l=>[l.article,l.quantity])') };
}

test('each facade takes its own three hinges; sides mirror each other', () => {
  const { assign, result, bom, json } = wardrobe();
  assign(1);
  assert.equal(result().operations.length, 15);
  assert.deepEqual(bom(), [['71B3550', 3], ['173H7100', 3]]);
  assign(2);
  const full = result();
  assert.equal(full.status, 'complete');
  assert.deepEqual(['чашка', 'кріплення чашки', 'кріплення планки'].map(kind => full.operations.filter(op => op.kind === kind).length), [6, 12, 12]);
  assert.deepEqual(bom(), [['71B3550', 6], ['173H7100', 6]]);
  const [left, right] = full.pairs;
  assert.deepEqual([left.side, right.side], ['left', 'right']);
  assert.deepEqual(left.positions, [80, 797, 1514]);
  const of = (pair, kind) => full.operations.filter(op => op.partId === (kind === 'кріплення планки' ? pair.sideId : pair.doorId) && op.kind === kind);
  for (const kind of ['чашка', 'кріплення чашки', 'кріплення планки']) {
    const mirrored = of(left, kind).map(op => [-op.point[0], op.point[1], op.point[2], -op.direction[0] + 0, op.x, op.y]);
    assert.deepEqual(of(right, kind).map(op => [op.point[0], op.point[1], op.point[2], op.direction[0] + 0, op.x, op.y]), mirrored, kind);
  }
  const cup = of(left, 'чашка')[0], plate = of(left, 'кріплення планки').slice(0, 2);
  assert.deepEqual([cup.x, cup.y, cup.diameter, cup.depth], [21.5, 80, 35, 13]);
  assert.deepEqual(plate.map(op => [op.x, op.y, op.diameter, op.depth]), [[37, 67, 2.5, 3], [37, 99, 2.5, 3]]);
  assert.equal(plate[0].discrepancy.depth, 11.5);
  assert.deepEqual(json('getMotionAssemblies(products[0]).filter(m=>m.kind==="door").map(m=>m.hingeSide)'), ['left', 'right']);
});

test('moving one hinge moves only its holes; removing it drops only its data', () => {
  const { assign, apply, result, bom, door } = wardrobe();
  assign(1);
  assign(2);
  const before = result().operations;
  assign(1, { positions: [80, 900, 1514] });
  const moved = result().operations;
  assert.equal(moved.length, before.length);
  const changed = moved.filter(op => !before.some(old => old.id === op.id));
  assert.equal(changed.length, 5);
  assert.deepEqual(changed.map(op => op.y).sort((a, b) => a - b), [877.5, 887, 900, 919, 922.5]);
  apply(`removeFacadeHinges(choice, ${JSON.stringify(door(1))}, 900)`);
  const removed = result().operations;
  assert.equal(removed.length, 25);
  assert.deepEqual(removed.map(op => op.id), moved.filter(op => !changed.some(gone => gone.id === op.id)).map(op => op.id));
  assert.deepEqual(bom(), [['71B3550', 5], ['173H7100', 5]]);
  apply(`removeFacadeHinges(choice, ${JSON.stringify(door(1))})`);
  assert.equal(result().operations.length, 15);
  apply(`removeFacadeHinges(choice, ${JSON.stringify(door(2))})`);
  assert.equal(result().operations.length, 0);
});

test('a facade thinner than the cup is refused with the reason and gets no valid holes', () => {
  const { editor, assign, result, door } = wardrobe();
  assign(2);
  editor.run(`products[0].overrides={[${JSON.stringify(door(1))}]:{thickness:10}}`);
  assert.throws(() => assign(1), /Товщина фасаду 10 мм не більша за глибину чашки 13 мм/);
  editor.run('products[0].overrides={}');
  assign(1);
  editor.run(`products[0].overrides={[${JSON.stringify(door(1))}]:{thickness:10}}`);
  const broken = result();
  assert.deepEqual(broken.pairs.map(pair => pair.status), ['blocked', 'complete']);
  assert.equal(broken.operations.filter(op => op.partId === door(1)).length, 0);
  assert.equal(broken.operations.length, 15);
});

test('a hole outside the panel is reported and not listed as a valid operation', () => {
  const { assign, result } = wardrobe();
  assign(1, { positions: [10, 797, 1514] });
  const found = result();
  assert.equal(found.status, 'incomplete');
  assert.ok(found.rejected.length >= 2);
  assert.ok(found.rejected.every(op => op.status === 'UNVERIFIED' && /виходить за межі/.test(op.reason)));
  assert.ok(found.operations.every(op => !found.rejected.some(bad => bad.id === op.id)));
  assert.ok(hingeProblems(found, id => id).some(text => text.includes('не включено')));
});

test('unconfirmed pilot data leaves the drilling incomplete and names the missing operations', () => {
  const { assign, result } = wardrobe({ thickness: 19 });
  assign(1);
  const found = result();
  assert.equal(found.status, 'incomplete');
  assert.deepEqual([...new Set(found.operations.map(op => op.kind))], ['чашка']);
  assert.equal(found.operations[0].status, 'UNVERIFIED');
  assert.equal(found.pairs[0].missing.length, 2);
  assert.match(found.pairs[0].warnings[0], /накладання має бути 15 мм, а в моделі 16 мм/);
  assign(1, { cupEdgeDistance: 5 });
  assert.deepEqual([result().pairs[0].warnings.length, result().operations[0].x, result().operations[0].status], [0, 22.5, 'VALIDATED']);
});

test('the wrong hinge side and overlapping hinges are refused', () => {
  const { assign } = wardrobe();
  assert.throws(() => assign(1, { side: 'right' }), /Перевірте сторону відкривання/);
  assert.throws(() => assign(1, { positions: [80, 100] }), /перекриваються/);
  assert.throws(() => assign(1, { cupEdgeDistance: 9 }), /TB має бути/);
});
