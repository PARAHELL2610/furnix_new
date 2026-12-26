import { MODULE_TYPES, TUMBA_UNSUPPORTED_ERROR, validateCreateModule } from './schema.mjs';

// Strict deterministic command grammar: no model, tool calls or network access.
export function parseModuleCommand(text) {
  if (typeof text !== 'string' || text.length > 500) return { errors: ['Введіть команду довжиною до 500 символів.'] };
  const command = text.trim().toLowerCase();
  if (command.includes('тумб') || command.includes('tumba')) return { errors: [TUMBA_UNSUPPORTED_ERROR] };
  const match = command.match(/^(?:створи|створити|создай|создать|create)\s+(?:нижню\s+шафу|нижний\s+шкаф|base\s+cabinet)\s+(\d+)\s*[xх×]\s*(\d+)\s*[xх×]\s*(\d+)(?:\s*мм|\s*mm)?[.!]?$/u);
  if (!match) return { errors: ['Приклад: Створи нижню шафу 600 × 720 × 560 мм (ширина × висота × глибина).'] };
  const args = { module_type: MODULE_TYPES.base_cabinet, width: Number(match[1]), height: Number(match[2]), depth: Number(match[3]) };
  const errors = validateCreateModule(args);
  return errors.length ? { errors } : { args };
}
