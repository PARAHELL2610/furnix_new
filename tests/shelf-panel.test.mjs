import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createEditor } from './support/editor-harness.mjs';
import { DEMO } from './support/stage2-cases.mjs';

const source = fs.readFileSync(new URL('../assembly-editor.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('shelf panel follows the facade and drawer panels in the same disclosure group', () => {
  const tabs = source.slice(source.indexOf('appTabs.innerHTML'), source.indexOf('toolbar.insertAdjacentElement("afterend", appTabs)'));
  assert.deepEqual([...tabs.matchAll(/<summary id="tab-([^"]+)"/g)].map(match => match[1]), ['lifts', 'drawers', 'shelves']);
  assert.equal(tabs.match(/name="furnix-calculators"/g).length, 3);
});

test('shelf edits reject out-of-bounds values and survive project save and reopen', async () => {
  const editor = createEditor();
  const { run, context } = editor;
  const downloads = [];
  Object.assign(context, {
    input: { ...DEMO, shelves: 1, doors: 0 },
    FormData: class { constructor(values) { return values; } },
    capture: (name, data) => downloads.push({ name, data }),
  });
  const save = source.indexOf('byId("save").onclick =');
  run(`(() => { ${source.slice(save, source.indexOf('\n};', save) + 4)} })()`);
  run(`products.push(newCabinet(input)); selectItem(products[0].id);
    downloadFile=capture; readResourceForm=()=>projectResources;
    readCollisionForm=()=>projectResources; updateRevisionOptions=()=>{};`);
  const count = () => run('generatedParts(products[0]).length');
  const originalCount = count();
  run('changeShelf(products[0], 1, "insert", refuseByThrowing)');
  assert.equal(count(), originalCount + 1);
  run(`const added = () => generatedParts(products[0]).find(part =>
    part.id === shelfKey(products[0].parameters.panelIdentity, 1));
    const changeHeight = y => {
      const current = added();
      const fields = new Map(Object.entries(current).map(([key, value]) => [key, String(value)]));
      fields.set('y', String(y));
      updateShelf(products[0], current, 1, fields);
    };`);
  run('changeHeight(900)');
  assert.equal(run('partLocalBox(added(), products[0]).center[1]'), 900);
  assert.throws(() => run('changeHeight(3000)'), /виходить за межі/);
  assert.equal(run('added().y'), 900);
  assert.throws(() => run(`updateShelf(products[0], added(), 1, new Map([
    ...Object.entries(added()).map(([key, value]) => [key, String(value)]), ['x', '400'],
  ]))`), /виходить за межі секції/);
  run('updateProjectSpecification()');
  assert.match(run('byId("parts").innerHTML'), /Полиця/);
  assert.equal(Number(run('byId("count").textContent')), originalCount + 1);
  run('byId("save").onclick()');
  await editor.open(downloads[0].data);
  assert.equal(run('added().y'), 900);
  assert.equal(count(), originalCount + 1);
  run('changeShelf(products[0], 1, "remove", refuseByThrowing); updateProjectSpecification()');
  assert.equal(count(), originalCount);
  assert.equal(Number(run('byId("count").textContent')), originalCount);
});
