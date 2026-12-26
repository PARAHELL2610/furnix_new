import test from 'node:test';
import assert from 'node:assert/strict';
import { createAiCore } from '../ai/core.mjs';

test('preview never applies implicitly and cancellation or project changes prevent applying', () => {
  let applied = 0;
  const core = createAiCore({ previewModule: () => ({ token: 42, parts: [1] }), apply: () => { applied++; return { status: 'applied' }; } });
  const args = { module_type: 'base_cabinet', width: 600, height: 720, depth: 560 };
  assert.equal(core.preview(args, 'original').status, 'preview');
  assert.equal(applied, 0);
  core.cancel();
  assert.equal(core.confirm('original').status, 'rejected');
  assert.equal(core.preview({ ...args, width: 0 }, 'original').status, 'rejected');
  assert.equal(core.preview({ ...args, module_type: 'wall' }, 'original').status, 'rejected');
  assert.equal(core.preview(args, 'original').status, 'preview');
  assert.equal(core.confirm('changed').status, 'rejected');
  assert.equal(applied, 0);
  assert.equal(core.preview(args, 'original').status, 'preview');
  assert.equal(core.confirm('original').status, 'applied');
  assert.equal(applied, 1);
});
