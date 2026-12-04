// One entry point for changing a project: build a candidate, check it, accept it whole or reject it.
// The state is the plain JSON of all project inputs. Camera, panels and price catalogues are not part of it.

const freeze = value => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

// JSON would silently turn NaN and Infinity into null, so they are reported before serialising.
function nonFinite(value, path = '') {
  if (typeof value === 'number') return Number.isFinite(value) ? [] : [path];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, item]) => nonFinite(item, `${path}/${key}`));
}

const errorKey = error => `${error.code}|${error.owner ?? ''}`;

// Builds and checks a candidate from a plain state without keeping anything.
export function prepareCandidate(base, mutate, { normalize = () => {}, integrity = () => [] } = {}) {
  const draft = JSON.parse(JSON.stringify(base));
  try {
    const result = mutate(draft);
    if (typeof result?.then === 'function') throw new Error('A transaction must be synchronous');
    normalize(draft);
  } catch (error) {
    return { errors: [{ code: 'ACTION_FAILED', message: error.message }] };
  }
  const invalid = nonFinite(draft);
  if (invalid.length) {
    return { errors: invalid.map(path => ({ code: 'INVALID_VALUE', owner: path, message: `Not a finite number: ${path}` })) };
  }
  const text = JSON.stringify(draft);
  const next = freeze(JSON.parse(text));
  // Errors the project already had do not block unrelated edits; an edit may not add new ones.
  const known = new Set(integrity(base).map(errorKey));
  return { state: next, text, errors: integrity(next).filter(error => !known.has(errorKey(error))) };
}

export function createProjectStore({ state, selection = null, normalize = () => {}, integrity = () => [], derive, limit = 100 }) {
  let revisions = 0;
  let current, past, future, selected, gesture, cache;

  const candidate = (base, mutate) => prepareCandidate(base.state, mutate, { normalize, integrity });

  function accept(prepared, nextSelection) {
    if (prepared.errors.length) return { status: 'rejected', errors: prepared.errors, revision: current.revision };
    if (prepared.text === current.text) {
      if (nextSelection !== undefined) selected = structuredClone(nextSelection);
      return { status: 'unchanged', errors: [], revision: current.revision };
    }
    past.push({ ...current, selection: selected });
    if (past.length > limit) past.shift();
    future = [];
    // Revision numbers are never reused, so a branch made after undo is distinguishable.
    current = { state: prepared.state, text: prepared.text, revision: ++revisions };
    if (nextSelection !== undefined) selected = structuredClone(nextSelection);
    return { status: 'accepted', errors: [], revision: current.revision };
  }

  function reset(initial, initialSelection = null) {
    const draft = structuredClone(initial);
    normalize(draft);
    const text = JSON.stringify(draft);
    current = { state: freeze(JSON.parse(text)), text, revision: ++revisions };
    past = [];
    future = [];
    selected = structuredClone(initialSelection);
    gesture = null;
    cache = null;
  }
  reset(state, selection);

  const busy = () => ({ status: 'rejected', revision: current.revision,
    errors: [{ code: 'GESTURE_OPEN', message: 'Finish or cancel the current gesture first' }] });

  function step(from, to) {
    if (gesture || !from.length) return false;
    to.push({ ...current, selection: selected });
    const { selection: restored, ...entry } = from.pop();
    current = entry;
    selected = restored;
    return true;
  }

  return {
    get state() { return current.state; },
    get revision() { return current.revision; },
    get selection() { return structuredClone(selected); },
    get undoCount() { return past.length; },
    get redoCount() { return future.length; },
    select(value) { selected = structuredClone(value); },
    reset,

    // `baseRevision` refuses an action prepared against an older project, such as a confirmed preview.
    transact(mutate, { baseRevision, selection: nextSelection } = {}) {
      if (gesture) return busy();
      if (baseRevision !== undefined && baseRevision !== current.revision) {
        return { status: 'rejected', revision: current.revision,
          errors: [{ code: 'STALE_REVISION', message: `Prepared for revision ${baseRevision}` }] };
      }
      return accept(candidate(current, mutate), nextSelection);
    },

    preview(mutate) {
      const { state: draft, errors } = candidate(current, mutate);
      return { state: draft, errors, baseRevision: current.revision };
    },

    // A continuous action such as a drag. Every update starts from the state at its beginning,
    // and committing creates at most one revision.
    begin() {
      if (gesture) throw new Error('A gesture is already open');
      const base = current;
      let latest = null;
      const token = {};
      gesture = token;
      const own = () => { if (gesture !== token) throw new Error('The gesture is closed'); };
      return {
        update(mutate) {
          own();
          const prepared = candidate(base, mutate);
          // A rejected position keeps the last acceptable preview.
          if (!prepared.errors.length) latest = prepared;
          return { state: prepared.state, errors: prepared.errors };
        },
        commit(options = {}) {
          own();
          gesture = null;
          return latest ? accept(latest, options.selection) : { status: 'unchanged', errors: [], revision: current.revision };
        },
        cancel() {
          own();
          gesture = null;
        },
      };
    },

    undo: () => step(past, future),
    redo: () => step(future, past),

    // Derived results belong to exactly one revision and are calculated once for it.
    snapshot() {
      if (!derive) throw new Error('No snapshot calculation was provided');
      if (cache?.revision !== current.revision) cache = { revision: current.revision, value: derive(current.state) };
      return cache;
    },
  };
}
