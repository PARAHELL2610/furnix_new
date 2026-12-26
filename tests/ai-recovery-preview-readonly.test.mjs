import test from 'node:test';
import assert from 'node:assert/strict';
import { createChangeWizard } from '../change-wizard-ui.mjs';

class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.dataset = {}; this.listeners = {}; this.textContent = ''; this.disabled = false; this.readOnly = false; }
  append(...children) { this.children.push(...children); }
  setAttribute(name, value) { this[name] = value; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  replaceChildren(...children) { this.children = children; }
  get childElementCount() { return this.children.length; }
}
const document = { createElement: tag => new Element(tag) };
const find = (node, predicate) => [node, ...node.children.flatMap(child => typeof child === 'object' ? find(child, predicate) : [])].filter(predicate);

test('AI preview refresh keeps name and dimensions read-only and exposes a fixed type', () => {
  const wizard = createChangeWizard(document, { apply() {}, cancel() {}, setField() {}, setChoice() {} });
  wizard.show({ title: 'AI', kind: 'create', values: { name: 'Шафа', width: 600, height: 720, depth: 560 }, readOnly: false, errors: [] });
  wizard.show({ title: 'AI', kind: 'create', values: { name: 'Нижня шафа', width: 800, height: 900, depth: 600 }, readOnly: true, moduleTypeLabel: 'нижня шафа', errors: [], previewParts: [] });
  const inputs = find(wizard.root, n => n.tag === 'input');
  assert.deepEqual(inputs.map(input => input.name), ['name', 'width', 'height', 'depth', 'shelves', 'doors', 'drawers']);
  assert.ok(inputs.slice(0, 4).every(input => input.readOnly));
  assert.equal(inputs.find(input => input.name === 'width').value, '800');
  assert.ok(find(wizard.root, n => n.textContent === 'Тип: нижня шафа').length);
  assert.equal(find(wizard.root, n => n.tag === 'select').length, 0);
});
