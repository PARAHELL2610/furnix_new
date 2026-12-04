// Rewrites the stage 2 baseline. Run it only to accept an intended change of results.
import fs from 'node:fs';
import { buildCases } from '../tests/support/stage2-cases.mjs';

const target = new URL('../tests/fixtures/stage2/baseline.json', import.meta.url);
const result = await buildCases();
fs.mkdirSync(new URL('.', target), { recursive: true });
// One case per line keeps differences readable.
const body = Object.entries(result.cases).map(([name, value]) => `${JSON.stringify(name)}:${JSON.stringify(value)}`).join(',\n');
fs.writeFileSync(target, `{"skippedTemplates":${JSON.stringify(result.skippedTemplates)},"cases":{\n${body}\n}}\n`);
console.log(`cases: ${Object.keys(result.cases).length}, skipped templates: ${result.skippedTemplates.length}`);
