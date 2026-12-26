import test from 'node:test';
import assert from 'node:assert/strict';
import { createChangeWizard } from '../change-wizard-ui.mjs';

class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.dataset = {}; this.listeners = {}; this.textContent = ''; this.disabled = false; }
  append(...children) { this.children.push(...children); }
  setAttribute(name, value) { this[name] = value; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  replaceChildren(...children) { this.children = children; }
  get childElementCount() { return this.children.length; }
}
const document = { createElement: tag => new Element(tag) };
const find = (node, predicate) => [node, ...node.children.flatMap(child => typeof child === 'object' ? find(child, predicate) : [])].filter(predicate);

test('AI wizard fields are read-only and validation prevents apply', () => {
  let applied = 0, cancelled = 0;
  const wizard = createChangeWizard(document, { apply: () => applied++, cancel: () => cancelled++, setField() {}, setChoice() {} });
  wizard.show({ title: 'AI', kind: 'create', values: { name: 'Шафа', width: 600, height: 720, depth: 560 }, readOnly: true, errors: ['Помилка'], previewParts: ['Боковина'] });
  const inputs = find(wizard.root, n => n.tag === 'input');
  assert.ok(inputs.length > 0 && inputs.every(input => input.readOnly));
  const apply = find(wizard.root, n => n.dataset.wizard === 'apply')[0];
  const cancel = find(wizard.root, n => n.dataset.wizard === 'cancel')[0];
  assert.equal(apply.textContent, 'Застосувати');
  assert.equal(apply.disabled, true);
  assert.equal(applied, 0);
  cancel.listeners.click();
  assert.equal(cancelled, 1);
  assert.ok(find(wizard.root, n => n.textContent === 'Боковина').length);
});
