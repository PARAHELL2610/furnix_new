// The AI path accepts only an explicitly sized base cabinet. A tumba is a distinct
// product type and must never fall through to the cabinet implementation.
export const LIMITS = Object.freeze({ width: [300, 3000], height: [300, 3000], depth: [200, 1200] });
export const MODULE_TYPES = Object.freeze({ base_cabinet: 'base_cabinet', tumba: 'tumba' });
export const TUMBA_UNSUPPORTED_ERROR = 'Тип тумба поки не підтримується.';

export function validateCreateModule(args) {
  const errors = [];
  if (!args || typeof args !== 'object' || Array.isArray(args)) return ['Невірний формат команди.'];
  const allowed = ['module_type', 'width', 'height', 'depth'];
  if (Object.keys(args).some(key => !allowed.includes(key))) errors.push('Невідомі параметри команди.');
  if (args.module_type === MODULE_TYPES.tumba) errors.push(TUMBA_UNSUPPORTED_ERROR);
  else if (args.module_type !== MODULE_TYPES.base_cabinet) errors.push('Підтримується лише нижня шафа.');
  for (const [field, [min, max]] of Object.entries(LIMITS)) {
    if (!Number.isInteger(args[field]) || args[field] < min || args[field] > max) errors.push(`${field}: допустимо ${min}–${max} мм.`);
  }
  return errors;
}
