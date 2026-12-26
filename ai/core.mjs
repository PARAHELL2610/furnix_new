import { validateCreateModule } from './schema.mjs';

// Host provides a detached preview and an explicit application operation.
export function createAiCore(host) {
  let pending = null;
  return {
    preview(args, snapshot) {
      pending = null;
      const errors = validateCreateModule(args);
      if (errors.length) return { status: 'rejected', errors };
      const result = host.previewModule({ ...args });
      if (!result || result.errors?.length) return { status: 'rejected', errors: result?.errors ?? ['Не вдалося створити перегляд.'] };
      pending = { token: result.token, snapshot };
      const { token, ...view } = result;
      return { status: 'preview', result: view };
    },
    confirm(snapshot) {
      if (!pending) return { status: 'rejected', errors: ['Немає перегляду для застосування.'] };
      const candidate = pending;
      pending = null;
      if (snapshot !== candidate.snapshot) return { status: 'rejected', errors: ['Проєкт змінився; створіть перегляд знову.'] };
      return host.apply(candidate.token);
    },
    cancel() { pending = null; },
  };
}
