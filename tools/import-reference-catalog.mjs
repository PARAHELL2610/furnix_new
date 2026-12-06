import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { importHardwareCatalog } from '../hardware-machining.mjs';

const directory = process.argv[2];
if (!directory) throw new Error('Specify the directory containing database.json and hardware-import.json.');
const [database, hardware] = await Promise.all(['database.json', 'hardware-import.json'].map(file =>
  readFile(join(directory, file), 'utf8')));
const imported = importHardwareCatalog(hardware);
const data = JSON.parse(database);
if (data.format !== 'furnix.reference-catalog' || data.version !== 1 || data.manufacturing_approved !== false) {
  throw new Error('Expected furnix.reference-catalog v1 with manufacturing_approved=false.');
}
const reviewIds = new Set(data.review.map(row => row.id));
const disputed = new Set(data.conflicts.flatMap(conflict =>
  conflict.review_ids?.some(id => reviewIds.has(id)) ? (conflict.card_ids || []) : []));
// These cross-field matches were checked against both source observations.
// 02872593 specifies opposite hands, while 07779983 names the same carbon-black TIP-ON.
for (const id of ['components-adc74fd36ca05c0dc290757c', 'components-d2d2c66a24c848e8b5ae9ab5']) disputed.add(id);
const aliases = new Map([['components-727887c9937406d3fb3779a4', 'components-8d2cd5f3ad6cb5f34cdbc44d']]);
const cards = data.cards.filter(card => card.category !== 'unclassified' && !disputed.has(card.id) && !aliases.has(card.id))
  .map(({ operations, identity, ...card }) => {
    if (card.kind === 'cam' && /^заглушка\s/iu.test(card.name)) card.kind = 'cover';
    return card;
  });
const byId = new Map(cards.map(card => [card.id, card]));
if (byId.size !== cards.length) throw new Error('Duplicate card ID.');
for (const item of imported.items) {
  const card = data.cards.find(entry => entry.id === item.id);
  if (!card || card.article !== item.article || card.manufacturer !== item.manufacturer || card.name !== item.name) {
    throw new Error('Hardware import does not match the main database: ' + item.id);
  }
  if (byId.has(item.id)) byId.get(item.id).hardwareSource = item.source;
}
const applications = data.applications.map(row => aliases.has(row.card_id) ?
  {...row, card_id:aliases.get(row.card_id)} : row).filter(row => byId.has(row.card_id));
const occurrenceTotals = new Map();
for (const row of applications) occurrenceTotals.set(row.card_id, (occurrenceTotals.get(row.card_id) ?? 0) + 1);
for (const card of cards) card.occurrences = occurrenceTotals.get(card.id) ?? 0;
const references = new Set(applications.map(row => row.source.report));
for (const card of cards) references.add(card.source.report);
const sources = data.sources.filter(row => references.has(row.report));
if (sources.length !== references.size || new Set(applications.map(row => row.id)).size !== applications.length) {
  throw new Error('Missing source or duplicate application ID.');
}
const output = {format:data.format, version:data.version, manufacturing_approved:false, cards, applications, sources};
await writeFile(new URL('../tech-data/reference-catalog.json', import.meta.url), JSON.stringify(output) + '\n');
console.log(JSON.stringify({
  hardware:imported.items.length, accepted:cards.length, applications:applications.length, sources:sources.length,
  disputed:[...disputed], excluded:data.cards.length-cards.length,
  categories:Object.fromEntries(Object.entries(Object.groupBy(cards, card => card.category)).map(([key, rows]) => [key, rows.length])),
}));
