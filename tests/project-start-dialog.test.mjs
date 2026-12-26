import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectStartDialog } from '../project-start-dialog.mjs';

class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.dataset = {}; this.listeners = {}; this.hidden = false; this.open = false; }
  append(...children) { this.children.push(...children); }
  setAttribute(name, value) { this[name] = value; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  querySelectorAll(selector) {
    const matches = [];
    const visit = node => {
      if (selector === '[data-project-choice]' && node.dataset.projectChoice) matches.push(node);
      node.children.forEach(visit);
    };
    visit(this);
    return matches;
  }
  click() { this.listeners.click?.(); }
  showModal() { this.open = true; }
  close() { this.open = false; }
}

const makeDocument = () => ({ body: new Element('body'), createElement: tag => new Element(tag) });
const button = (dialog, choice) => dialog.root.querySelectorAll('[data-project-choice]')
  .find(item => item.dataset.projectChoice === choice);

test('clean choice is the only path that invokes project clearing', () => {
  const calls = [];
  const dialog = createProjectStartDialog(makeDocument(), {
    onClean: () => calls.push('clean'), onContinue: () => calls.push('continue'), onCancel: () => calls.push('cancel'),
  });
  assert.equal(dialog.requestStart(true), true);
  assert.deepEqual(calls, []);
  button(dialog, 'clean').click();
  assert.deepEqual(calls, ['clean']);
});

test('continue preserves the current project and requests a new construct', () => {
  const calls = [];
  const dialog = createProjectStartDialog(makeDocument(), {
    onClean: () => calls.push('clean'), onContinue: () => calls.push('continue'), onCancel: () => calls.push('cancel'),
  });
  dialog.requestStart(true);
  button(dialog, 'continue').click();
  assert.deepEqual(calls, ['continue']);
});

test('cancel closes the dialog without changing the project', () => {
  const calls = [];
  const dialog = createProjectStartDialog(makeDocument(), {
    onClean: () => calls.push('clean'), onContinue: () => calls.push('continue'), onCancel: () => calls.push('cancel'),
  });
  dialog.requestStart(true);
  button(dialog, 'cancel').click();
  assert.deepEqual(calls, ['cancel']);
  assert.equal(dialog.root.hidden, true);
});

test('an empty project skips the dialog and starts clean', () => {
  const calls = [];
  const dialog = createProjectStartDialog(makeDocument(), {
    onClean: () => calls.push('clean'), onContinue: () => calls.push('continue'), onCancel: () => calls.push('cancel'),
  });
  assert.equal(dialog.requestStart(false), false);
  assert.deepEqual(calls, ['clean']);
});
