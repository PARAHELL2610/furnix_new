// Inputs of the stage 2 baseline. Expected values are stored separately in tests/fixtures/stage2.
import fs from 'node:fs';
import { createEditor } from './editor-harness.mjs';
import { loadAssemblyTemplates } from '../../tech-data/assembly-adapter.mjs';
import { PROFILE_BASE, PROFILE_MATERIALS } from '../../cad-precision-profile.mjs';
import { insertPanel, newLayout } from '../../sketch-mode.js';

const root = new URL('../../', import.meta.url);
export const DEMO = Object.freeze({ name: 'Шафа — демонстрація', width: 1200, height: 2200, depth: 600, thickness: 18,
  shelves: 4, divider: true, back: true, color: 'oak', doors: 2, drawers: 0, x: 0, z: 0 });

function cabinet(editor, parameters, x = 0) {
  editor.context.input = structuredClone(parameters);
  editor.run(`products.push(newCabinet(input, ${x}, 0))`);
}

export async function templates() {
  const editor = createEditor();
  const fetcher = async path => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(new URL(path, root), 'utf8')) });
  return loadAssemblyTemplates(parameters => {
    editor.context.input = parameters;
    return editor.run('validCabinet(input)');
  }, fetcher);
}

function sketched() {
  const base = { ...DEMO, name: 'Эскиз', width: 900, height: 900, shelves: 0, divider: false, doors: 0, layout: newLayout() };
  const shelf = insertPanel(base, 'n1', 'y', 450);
  const next = { ...base, layout: shelf.layout };
  const opening = shelf.layout.root.children[0].node.id;
  return { ...next, layout: insertPanel(next, opening, 'x', 450).layout };
}

export async function buildCases() {
  const cases = {};
  const record = async (name, prepare) => {
    const editor = createEditor();
    await prepare(editor);
    cases[name] = editor.snapshot();
  };
  await record('demo', editor => cabinet(editor, DEMO));
  await record('demo-draft-plan', editor => {
    cabinet(editor, DEMO);
    editor.run('generateDraftAssemblyPlan()');
  });
  await record('sketch', editor => cabinet(editor, sketched()));
  await record('precision-3860-2SB', editor => {
    editor.context.materials = structuredClone(PROFILE_MATERIALS);
    editor.run('projectResources.materials.push(...materials)');
    cabinet(editor, { ...structuredClone(PROFILE_BASE), x: 0, z: 0 });
  });
  for (const name of ['v1', 'v2', 'v3', 'v4', 'v4-extensions']) {
    await record(`file-${name}`, editor => editor.open(fs.readFileSync(new URL(`tests/fixtures/migration/${name}.json`, root), 'utf8')));
  }
  const library = await templates();
  for (const template of library.templates) await record(`template-${template.id}`, editor => cabinet(editor, template.parameters));
  return { skippedTemplates: library.skipped, cases };
}
