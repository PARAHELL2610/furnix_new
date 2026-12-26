// The only supported request is an explicitly sized base cabinet, in millimetres.
export const LIMITS = Object.freeze({ width: [300, 3000], height: [300, 3000], depth: [200, 1200] });

export function validateCreateModule(args) {
  const errors = [];
  if (!args || typeof args !== 'object' || Array.isArray(args)) return ['Невірний формат команди.'];
  const allowed = ['module_type', 'width', 'height', 'depth'];
  if (Object.keys(args).some(key => !allowed.includes(key))) errors.push('Невідомі параметри команди.');
  if (args.module_type !== 'base_cabinet') errors.push('Підтримується лише нижня шафа.');
  for (const [field, [min, max]] of Object.entries(LIMITS)) {
    if (!Number.isInteger(args[field]) || args[field] < min || args[field] > max) errors.push(`${field}: допустимо ${min}–${max} мм.`);
  }
  return errors;
}
