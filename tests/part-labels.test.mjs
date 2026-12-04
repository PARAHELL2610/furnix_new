import test from 'node:test';
import assert from 'node:assert/strict';
import { partLabel } from '../part-labels.mjs';
import { createEditor } from './support/editor-harness.mjs';

test('generated panel names are shown in Ukrainian and other names stay as typed', () => {
  assert.deepEqual(['Боковина левая', 'Крыша', 'Полка 3', 'Полка', 'Шухляда 2 боковина правая', 'Моя деталь'].map(partLabel),
    ['Боковина ліва', 'Кришка', 'Полиця 3', 'Полиця', 'Шухляда 2 боковина права', 'Моя деталь']);
});

test('every generated panel of a cabinet has a label without Russian letters', () => {
  const names = createEditor().run(`generatedParts(newCabinet({name:'Шафа',width:1200,height:2200,depth:600,thickness:18,
    shelves:3,divider:true,doors:2,drawers:2,back:true,color:'oak'},0,0)).map(part=>part.name)`);
  assert.ok(names.length > 10);
  for (const name of names) assert.doesNotMatch(partLabel(name), /[ыэъё]|левая|правая|Крыша|Полка|стенка/i, name);
});
