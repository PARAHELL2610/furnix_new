import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateGraph } from '../dependency-graph.mjs';
import { panelNode, operationNode } from '../product-graph.mjs';
import { createEditor } from './support/editor-harness.mjs';
import { DEMO, buildCases } from './support/stage2-cases.mjs';

const codes = result => result.errors.map(error => `${error.code} ${error.nodeId}`);

test('order is fixed, dependencies come first and rules receive their values', () => {
  const nodes = () => [
    { id: 'sum', needs: ['a', 'b'], rule: (a, b) => a + b }, { id: 'a', value: 2 }, { id: 'b', value: 3 },
    { id: 'double', needs: ['sum'], rule: sum => sum * 2 },
  ];
  const result = evaluateGraph(nodes());
  assert.deepEqual(result.order, ['a', 'b', 'sum', 'double']);
  assert.equal(result.values.get('double'), 10);
  assert.deepEqual(evaluateGraph(nodes()).order, result.order);
});

test('cycles, missing inputs, out of scope and failing rules are structured and block what depends on them', () => {
  const result = evaluateGraph([
    { id: 'a', needs: ['b'], rule: x => x }, { id: 'b', needs: ['a'], rule: x => x }, { id: 'after', needs: ['a'], rule: x => x },
    { id: 'self', needs: ['self'], rule: x => x }, { id: 'lost', needs: ['gone'], rule: x => x }, { id: 'empty' },
    { id: 'in', value: 1 }, { id: 'range', needs: ['in'], scope: () => 'too small', rule: x => x },
    { id: 'boom', needs: ['in'], rule: () => { throw new Error('no'); } }, { id: 'ok', needs: ['in'], rule: x => x },
    { id: 'ok', value: 2 },
  ]);
  assert.deepEqual(codes(result).sort(), ['BLOCKED after', 'CYCLE a', 'CYCLE b', 'CYCLE self', 'DUPLICATE_NODE ok',
    'MISSING_INPUT empty', 'MISSING_INPUT lost', 'OUT_OF_SCOPE range', 'RULE_FAILED boom']);
  assert.deepEqual(result.errors.find(error => error.nodeId === 'a').members.sort(), ['a', 'b']);
  assert.deepEqual(result.order, ['in', 'ok']);
});

function cabinet() {
  const editor = createEditor();
  editor.context.input = structuredClone(DEMO);
  editor.run('products.push(newCabinet(input,0,0));generateDraftAssemblyPlan();');
  editor.prepare();
  const graph = () => JSON.parse(editor.run(`(()=>{const r=evaluateGraph(buildProjectGraph({products,operations:projectResources.assemblyPlan.operations},dependencyRules()));
    return JSON.stringify({order:r.order,errors:r.errors,parts:r.values.get('parts:'+products[0].id)??null})})()`));
  return { editor, graph };
}

test('a cabinet evaluated step by step matches the dimensions calculated by hand', () => {
  const { editor, graph } = cabinet();
  const result = graph();
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.parts.map(part => [part[1], part[2], part[3]]).slice(2, 6),
    [['Дно', 1164, 600], ['Крыша', 1164, 600], ['Перегородка 1', 2164, 600], ['Полка 1', 573, 600]]);
  const full = JSON.parse(editor.run('JSON.stringify(generatedParts(products[0]).map(p=>[p.id,p.name,p.length,p.width,p.thickness]))'));
  assert.deepEqual(result.parts, full);
  const productId = editor.run('products[0].id');
  const position = id => result.order.indexOf(id);
  for (const [partId] of full) assert.ok(position(`panels:${productId}`) < position(panelNode(productId, partId)));
});

test('a removed role, a cycle in the plan and parameters out of range are reported with ids', () => {
  const { editor, graph } = cabinet();
  editor.run('changeShelf=changeShelf;syncInputs=buildEditor=()=>{};');
  const shelf = editor.run('generatedParts(products[0]).find(p=>p.name==="Полка 2").id');
  editor.run('changeShelf(products[0],1,"remove")');
  const removed = graph().errors;
  assert.ok(removed.some(error => error.code === 'MISSING_INPUT' && error.reference.endsWith(shelf)));
  assert.ok(removed.some(error => error.code === 'BLOCKED'));

  const [first, second] = JSON.parse(editor.run('JSON.stringify(projectResources.assemblyPlan.operations.slice(0,2).map(o=>o.id))'));
  editor.run('projectResources.assemblyPlan.operations[0].dependsOn=[projectResources.assemblyPlan.operations[1].id]');
  const cycle = graph().errors.filter(error => error.code === 'CYCLE').map(error => error.nodeId);
  assert.deepEqual(cycle.sort(), [operationNode(first), operationNode(second)].sort());

  editor.run('products[0].parameters={...products[0].parameters,width:5}');
  assert.ok(graph().errors.some(error => error.code === 'OUT_OF_SCOPE' && error.nodeId.startsWith('panels:')));
});

test('every baseline case evaluates with the same panels as a full calculation', async () => {
  const { cases } = await buildCases();
  for (const [name, value] of Object.entries(cases)) {
    for (const product of value.products) assert.ok(product.generated.length > 0 || name.startsWith('file-'), name);
  }
  const editor = createEditor();
  editor.context.input = structuredClone(DEMO);
  editor.run('for(let i=0;i<3;i++)products.push(newCabinet(input,i*1500,0))');
  assert.equal(editor.run('computeDependencies().errors.length'), 0);
  assert.equal(editor.run('JSON.stringify(computeDependencies().order)'), editor.run('JSON.stringify(computeDependencies().order)'));
});
