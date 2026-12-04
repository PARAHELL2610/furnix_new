import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectStore } from '../project-transaction.mjs';
import { createIntegrityCheck, createNormalizer } from '../project-integrity.mjs';
import { activatePanelIdentity, insertShelf, panelSlots, removeShelf } from '../panel-identity.mjs';
import { createEditor } from './support/editor-harness.mjs';
import { DEMO } from './support/stage2-cases.mjs';

// The store with the editor's own rules, on a project built by the editor.
function project() {
  const editor = createEditor();
  const call = (name, ...values) => {
    values.forEach((value, i) => { editor.context[`arg${i}`] = value; });
    return editor.run(`${name}(${values.map((_, i) => `arg${i}`).join(',')})`);
  };
  editor.context.input = structuredClone(DEMO);
  editor.run(`const first=newCabinet(input,0,0);products.push(first);
    const joint={id:'joint',type:'confirmat-joint',name:'Конфірмат',partA:'part-'+encodeURIComponent('Боковина левая'),partB:'part-'+encodeURIComponent('Дно'),edgeInset:50};
    createConfirmatComponents(first,joint,2,50);first.connections.push(joint);generateDraftAssemblyPlan();`);
  const state = JSON.parse(editor.run('JSON.stringify({products,resources:{assemblyPlan:projectResources.assemblyPlan,materials:projectResources.materials},settings:{sheet:"2800x2070"},diagnostics:[]})'));
  let counter = 0;
  const integrity = createIntegrityCheck({
    validCabinet: parameters => call('validCabinet', parameters),
    validPlacement: product => call('validCabinetPlacement', product),
    validPart: part => !!call('validPart', part),
    validPlan: plan => call('validAssemblyPlan', plan),
  });
  let derived = 0;
  const store = createProjectStore({ state, selection: { productId: state.products[0].id }, integrity,
    normalize: createNormalizer({ uuid: () => `key-${++counter}` }),
    derive: value => { derived++; return value.products.map(product => product.parameters.width); } });
  return { store, integrity, derivations: () => derived };
}

const width = (value, index = 0) => draft => { draft.products[index].parameters.width = value; };

test('an accepted edit is one revision, and undo and redo restore it with the selection', () => {
  const { store, integrity } = project();
  assert.deepEqual(integrity(store.state), []);
  const start = store.state;
  const result = store.transact(width(1300), { selection: { productId: 'other' } });
  assert.equal(result.status, 'accepted');
  assert.equal(store.undoCount, 1);
  assert.equal(store.state.products[0].parameters.width, 1300);
  assert.equal(start.products[0].parameters.width, 1200);
  assert.throws(() => { store.state.products[0].parameters.width = 1; }, TypeError);
  assert.equal(store.undo(), true);
  assert.deepEqual(store.state, start);
  assert.notEqual(store.selection.productId, 'other');
  assert.equal(store.redo(), true);
  assert.equal(store.revision, result.revision);
  assert.equal(store.selection.productId, 'other');
});

test('a rejected edit leaves project, history, selection and revision untouched', () => {
  const { store } = project();
  store.transact(width(1300));
  const before = { state: store.state, revision: store.revision, undo: store.undoCount, selection: store.selection };
  const cases = [
    [width(50), 'INVALID_PARAMETERS'],
    [width(Number.NaN), 'INVALID_VALUE'],
    [draft => { draft.products.push(structuredClone(draft.products[0])); }, 'DUPLICATE_PRODUCT_ID'],
    [draft => { draft.products.length = 0; }, 'EMPTY_PROJECT'],
    [draft => { draft.resources.assemblyPlan.operations[0].kind = 'paint'; }, 'INVALID_PLAN'],
    [draft => { draft.products[0].name = 'x'; throw new Error('stop'); }, 'ACTION_FAILED'],
    [async () => {}, 'ACTION_FAILED'],
  ];
  for (const [mutate, code] of cases) {
    const result = store.transact(mutate, { selection: { productId: 'other' } });
    assert.equal(result.status, 'rejected', code);
    assert.ok(result.errors.some(error => error.code === code), `${code}: ${JSON.stringify(result.errors)}`);
    assert.deepEqual({ state: store.state, revision: store.revision, undo: store.undoCount, selection: store.selection }, before);
  }
});

test('an existing error does not block unrelated edits, and a new one is still refused', () => {
  const { store, integrity } = project();
  const broken = structuredClone(store.state);
  broken.products[0].customParts.push({ id: 'detail-bad', name: '', length: 1, width: 1, thickness: 1, x: 0, y: 0, z: 0 });
  store.reset(broken);
  assert.ok(integrity(store.state).some(error => error.code === 'INVALID_PART'));
  assert.equal(store.transact(width(1300)).status, 'accepted');
  assert.equal(store.transact(width(50)).status, 'rejected');
});

test('a broken joint is a warning: the edit is accepted and stays undoable', () => {
  const { store } = project();
  assert.equal(store.transact(draft => { draft.products[0].connections[0].partB = 'part-missing'; }).status, 'accepted');
  assert.equal(store.undoCount, 1);
});

test('removing a keyed shelf keeps the lost operation; undo restores keys and a new branch gets new ones', () => {
  const { store } = project();
  store.transact(draft => {
    const [product] = draft.products;
    draft.resources.assemblyPlan.operations = activatePanelIdentity(product, draft.resources.assemblyPlan.operations, () => crypto.randomUUID()).operations;
  });
  const shelfKeys = () => panelSlots(store.state.products[0].parameters.panelIdentity).filter(slot => slot.field === 'shelves').map(slot => slot.key);
  const keys = shelfKeys();
  const insert = draft => { insertShelf(draft.products[0], 1, () => crypto.randomUUID()); };
  assert.equal(store.transact(draft => { removeShelf(draft.products[0], 1); }).status, 'accepted');
  assert.ok(store.state.resources.assemblyPlan.operations.some(operation => operation.targetPartId === keys[1]));
  store.transact(insert);
  const first = shelfKeys()[1];
  store.undo();
  store.undo();
  assert.deepEqual(shelfKeys(), keys);
  const revisions = new Set([store.revision]);
  store.transact(draft => { removeShelf(draft.products[0], 1); });
  store.transact(insert);
  revisions.add(store.revision);
  assert.notEqual(shelfKeys()[1], first);
  assert.equal(revisions.size, 2);
  assert.equal(store.redoCount, 0);
});

test('a gesture previews from its start and commits one revision; cancel leaves nothing', () => {
  const { store } = project();
  const revision = store.revision;
  const drag = store.begin();
  for (let value = 1210; value <= 1400; value += 10) assert.equal(drag.update(width(value)).errors.length, 0);
  assert.ok(drag.update(width(99999)).errors.length);
  assert.equal(store.state.products[0].parameters.width, 1200);
  assert.equal(store.transact(width(1500)).errors[0].code, 'GESTURE_OPEN');
  assert.equal(store.undo(), false);
  assert.equal(drag.commit().status, 'accepted');
  assert.equal(store.state.products[0].parameters.width, 1400);
  assert.equal(store.undoCount, 1);
  assert.notEqual(store.revision, revision);
  assert.throws(() => drag.update(width(1300)));

  const cancelled = store.begin();
  cancelled.update(width(2000));
  cancelled.cancel();
  assert.equal(store.state.products[0].parameters.width, 1400);
  assert.equal(store.undoCount, 1);
  const idle = store.begin();
  assert.equal(idle.commit().status, 'unchanged');
});

test('previews, stale confirmations, unchanged edits and rapid edits behave predictably', () => {
  const { store } = project();
  const preview = store.preview(width(1500));
  assert.equal(preview.state.products[0].parameters.width, 1500);
  assert.equal(store.state.products[0].parameters.width, 1200);
  store.transact(width(1300));
  assert.equal(store.transact(width(1500), { baseRevision: preview.baseRevision }).errors[0].code, 'STALE_REVISION');
  assert.equal(store.transact(width(1300)).status, 'unchanged');
  assert.equal(store.undoCount, 1);
  for (let value = 1301; value <= 1310; value++) store.transact(width(value));
  assert.equal(store.undoCount, 11);
  for (let i = 0; i < 11; i++) store.undo();
  assert.equal(store.state.products[0].parameters.width, 1200);
});

test('resources and settings are undone with products, and derived results follow the revision', () => {
  const { store, derivations } = project();
  const first = store.snapshot();
  assert.equal(store.snapshot(), first);
  store.transact(draft => {
    draft.resources.materials.push({ code: 'extra' });
    draft.settings.sheet = '2440x1220';
  });
  assert.equal(store.snapshot().revision, store.revision);
  assert.equal(derivations(), 2);
  store.undo();
  assert.equal(store.state.settings.sheet, '2800x2070');
  assert.ok(!store.state.resources.materials.some(item => item.code === 'extra'));
  assert.deepEqual(store.snapshot().value, first.value);
});

test('editor forms go through one transaction: a rejected edit leaves every object untouched', () => {
  const editor = createEditor();
  editor.context.input = structuredClone(DEMO);
  editor.run('products.push(newCabinet(input,0,0));var shown=[];displayGeometryIssues=issues=>shown.push(...issues);');
  const before = editor.run('JSON.stringify(products)');
  const kept = editor.run('products[0]');
  assert.equal(editor.run('commitEdit(draft=>{draft.products[0].parameters.width=10})'), false);
  assert.equal(editor.run('JSON.stringify(products)'), before);
  assert.ok(editor.run('shown[0]').startsWith('Изменение не применено.'));
  assert.equal(editor.run('commitEdit(draft=>{draft.products[0].parameters.width=1300})'), true);
  assert.equal(editor.run('products[0]'), kept);
  assert.equal(editor.run('products[0].parameters.width'), 1300);
});

test('a saved project with a broken joint opens again and keeps the joint with its warning', async () => {
  const editor = createEditor();
  editor.context.input = structuredClone(DEMO);
  editor.run(`const first=newCabinet(input,0,0);products.push(first);
    const joint={id:'joint',type:'confirmat-joint',name:'Конфірмат',partA:'part-'+encodeURIComponent('Боковина левая'),partB:'part-'+encodeURIComponent('Дно'),edgeInset:50};
    createConfirmatComponents(first,joint,2,50);first.connections.push(joint);
    for(const item of first.hardwareComponents)item.installationPoint.partBId='part-missing';joint.partB='part-missing';`);
  const text = editor.run(`JSON.stringify({format:'furnix.project',version:5,projectId:'x',revision:0,history:[],diagnostics:[],
    resources:{cutSettings:projectResources.cutSettings,materials:projectResources.materials,remnants:[]},products})`);
  const reopened = createEditor();
  await reopened.open(text);
  assert.equal(reopened.run('products[0].connections.length'), 1);
  assert.equal(reopened.run('products[0].connections[0].partB'), 'part-missing');
  assert.ok(reopened.run('validateProject().some(issue=>issue.includes("нет в изделии"))'));
});

test('several cabinets are added in one transaction with their own places, or none at all', () => {
  const editor = createEditor();
  editor.context.input = structuredClone(DEMO);
  editor.run('products.push(newCabinet(input,0,0));frameAssembly=()=>{};var renders=0;selectItem=()=>{renders++;};');
  const added = editor.run('addCabinets([{...input,width:600},{...input,width:400}],{kind:"builtin-library",name:"x"})');
  assert.equal(added.length, 2);
  assert.equal(editor.run('products.length'), 3);
  assert.deepEqual(JSON.parse(editor.run('JSON.stringify(products.map(p=>p.x))')), [0, 1000, 1600]);
  assert.equal(editor.run('renders'), 1);
  assert.equal(editor.run('addCabinets([{...input,width:600},{...input,width:5}])'), null);
  assert.equal(editor.run('products.length'), 3);
});
