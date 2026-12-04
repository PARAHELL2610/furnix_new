import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../assembly-editor.js', import.meta.url), 'utf8');
const pick = name => source.match(new RegExp(`^function ${name}\\([^]*?^\\}`, 'm'))[0];
const context = vm.createContext({});
vm.runInContext(pick('overrideFinish') + '\n' + pick('withRequiredMaterials'), context);
const run = code => JSON.parse(vm.runInContext(`JSON.stringify(${code})`, context));

test('override material and edges are kept, malformed values reject the file', () => {
  assert.deepEqual(run('overrideFinish({material:"graphite",edges:[true,false,false,true],extra:1})'),
    { material: 'graphite', edges: [true, false, false, true] });
  assert.deepEqual(run('overrideFinish({name:"a"})'), {});
  assert.throws(() => run('overrideFinish({material:"<b>"})'));
  assert.throws(() => run('overrideFinish({edges:[true]})'));
  assert.match(source, /\.\.\.overrideFinish\(value\),/);
  assert.match(source, /\{ \.\.\.target\.overrides\[chosen\.value\.id\], \.\.\.value \}/);
});

test('a catalogue without hdf receives the default record and others stay untouched', () => {
  const catalog = '[{code:"oak"},{code:"hdf",name:"HDF"}]';
  assert.deepEqual(run(`withRequiredMaterials([{code:"white"}],${catalog})`).map(m => m.code), ['white', 'hdf']);
  assert.deepEqual(run(`withRequiredMaterials([{code:"hdf",name:"own"}],${catalog})`), [{ code: 'hdf', name: 'own' }]);
});

test('custom panels keep stored ids, repeats reject the file and new ids are never reused', () => {
  const ids = vm.createContext({ crypto: globalThis.crypto });
  vm.runInContext(pick('newDetailId') + '\n' + pick('importedDetailId'), ids);
  const call = code => vm.runInContext(code, ids);
  assert.equal(call('importedDetailId("detail-7",new Set())'), 'detail-7');
  assert.throws(() => call('importedDetailId("detail-7",new Set(["detail-7"]))'));
  assert.match(call('importedDetailId("part-x",new Set())'), /^detail-[0-9a-f-]{36}$/);
  assert.notEqual(call('newDetailId()'), call('newDetailId()'));
  assert.doesNotMatch(source, /detail-\$\{\+\+serial\}/);
});
