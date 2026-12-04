// Times the calculation parts of one full recalculation (no drawing) on demonstration cabinets.
import os from 'node:os';
import { createEditor } from '../tests/support/editor-harness.mjs';
import { DEMO } from '../tests/support/stage2-cases.mjs';

const phases = {
  parts: 'for(const product of products)generatedParts(product)',
  hardwareBom: 'for(const product of products)syncHardwareBom(product)',
  planAnalysis: 'latestAssemblyAnalysis=analyzeAssemblyPlan()',
  validation: 'validateProject()',
  undoSnapshot: 'JSON.stringify({products,assemblyPlan:projectResources.assemblyPlan,diagnostics:projectResources.diagnostics})',
};
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

console.log(`Node ${process.version}, ${os.cpus()[0].model.trim()}`);
console.log(['cabinets', 'operations', ...Object.keys(phases)].join('\t'));
for (const [count, plan] of [[1, false], [10, false], [50, false], [1, true], [10, true], [40, true]]) {
  const editor = createEditor();
  editor.context.input = structuredClone(DEMO);
  editor.run(`for(let i=0;i<${count};i++)products.push(newCabinet(input,i*1500,0))`);
  if (plan) editor.run('generateDraftAssemblyPlan()');
  editor.prepare();
  const row = [count, editor.run('projectResources.assemblyPlan.operations.length')];
  for (const code of Object.values(phases)) {
    const times = [];
    const started = performance.now();
    // Up to seven runs, fewer when a single run is slow.
    while (times.length < 7 && (times.length < 3 || performance.now() - started < 5000)) {
      const before = performance.now();
      editor.run(code);
      times.push(performance.now() - before);
      if (times.at(-1) > 20000) break;
    }
    row.push(`${median(times).toFixed(1)} ms`);
  }
  console.log(row.join('\t'));
}
