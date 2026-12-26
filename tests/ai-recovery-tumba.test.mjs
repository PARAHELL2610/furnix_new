import test from 'node:test';
import assert from 'node:assert/strict';
import { parseModuleCommand } from '../ai/assistant.mjs';
import { validateCreateModule } from '../ai/schema.mjs';

test('tumba is a distinct unsupported type and never becomes a cabinet', () => {
  const parsed = parseModuleCommand('Створи тумбу 600 × 720 × 560 мм');
  assert.deepEqual(parsed.errors, ['Тип тумба поки не підтримується.']);
  assert.equal(parsed.args, undefined);
  assert.deepEqual(validateCreateModule({ module_type: 'tumba', width: 600, height: 720, depth: 560 }), ['Тип тумба поки не підтримується.']);
});
