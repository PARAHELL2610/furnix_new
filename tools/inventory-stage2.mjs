// Lists the places in assembly-editor.js that write to the project, grouped by their top-level block.
import fs from 'node:fs';

const lines = fs.readFileSync(new URL('../assembly-editor.js', import.meta.url), 'utf8').split(/\r?\n/);
const writes = [
  ['products', /\bproducts\.(push|splice|unshift|pop|shift)\(/],
  ['product', /\b(product|item|clone|drag\.product|chosen\.value|importedProduct)\.(name|parameters|overrides|customParts|connections|hardwareComponents|x|y|z|rotationY|extensions)\b(\[[^\]]*\])?\s*(=[^=]|\.push\(|\.splice\()/],
  ['product', /Object\.assign\((drag\.product|product|chosen\.value)\b|delete product\./],
  ['resources', /\bprojectResources(\.\w+)*\s*(=[^=]|\+\+)|\bprojectResources(\.\w+)+\.(push|splice)\(|projectResources\.\w+\+\+|Object\.assign\(projectResources/],
];
const opening = /^(?:async )?function (\w+)|^byId\("([\w-]+)"\)(?:\.addEventListener\("(\w+)"|\.(on\w+))|^const (\w+) = |^(\w+)\.addEventListener\("(\w+)"|^document\.addEventListener\("(\w+)"/;
let block = '(начало файла)';
const found = new Map();
lines.forEach((line, index) => {
  const match = line.match(opening);
  if (match) {
    block = match[1] || (match[2] ? `#${match[2]} ${match[3] || match[4]}` : null) || match[5] ||
      (match[6] ? `${match[6]} ${match[7]}` : `document ${match[8]}`);
  }
  // Built-in browser self-checks work on their own throwaway objects.
  if (/SelfCheck|selfCheck/.test(block)) return;
  for (const [kind, pattern] of writes) {
    if (!pattern.test(line) || /^\s*(const|let)\s/.test(line)) continue;
    if (!found.has(block)) found.set(block, { lines: new Set(), kinds: new Set() });
    found.get(block).lines.add(index + 1);
    found.get(block).kinds.add(kind);
  }
});
let total = 0;
for (const [name, value] of found) {
  total += value.lines.size;
  console.log(`${name}\t${[...value.kinds].join(',')}\t${[...value.lines].join(' ')}`);
}
console.log(`blocks ${found.size}, lines ${total}`);
