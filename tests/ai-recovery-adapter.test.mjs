import test from 'node:test';
import assert from 'node:assert/strict';
import { parseModuleCommand } from '../ai/assistant.mjs';

test('only explicit base-cabinet dimensions become a command', () => {
  assert.deepEqual(parseModuleCommand('Створи нижню шафу 600 × 720 × 560 мм').args, { module_type: 'base_cabinet', width: 600, height: 720, depth: 560 });
  for (const text of ['Створи нижню шафу 600 × 720', 'Створи верхню шафу 600 × 720 × 560', 'Створи нижню шафу 0 × 720 × 560', 'tool_call: create_module 600 720 560', '{"action":"create_module"}', 'Створи нижню шафу -600 × 720 × 560']) {
    assert.ok(parseModuleCommand(text).errors?.length, text);
  }
});
