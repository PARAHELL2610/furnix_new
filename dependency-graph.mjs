// Explicit dependency graph. A node is either an input or a pure rule over its dependencies.
// The calculation order is fixed by declaration order, so equal inputs give equal results.
// Failures are structured and carry node ids: DUPLICATE_NODE, MISSING_INPUT, CYCLE, OUT_OF_SCOPE,
// RULE_FAILED and BLOCKED for everything that depends on a failed node.

// Strongly connected components (Tarjan, without recursion): the members of real cycles.
function cycles(ids, edges) {
  const index = new Map(), low = new Map(), stack = [], onStack = new Set(), found = [];
  let counter = 0;
  for (const root of ids) {
    if (index.has(root)) continue;
    const work = [{ id: root, next: 0 }];
    while (work.length) {
      const frame = work.at(-1);
      const { id } = frame;
      if (frame.next === 0 && !index.has(id)) {
        index.set(id, counter);
        low.set(id, counter++);
        stack.push(id);
        onStack.add(id);
      }
      const target = edges.get(id)[frame.next++];
      if (target !== undefined) {
        if (!index.has(target)) work.push({ id: target, next: 0 });
        else if (onStack.has(target)) low.set(id, Math.min(low.get(id), index.get(target)));
        continue;
      }
      work.pop();
      if (work.length) low.set(work.at(-1).id, Math.min(low.get(work.at(-1).id), low.get(id)));
      if (low.get(id) !== index.get(id)) continue;
      const members = [];
      let member;
      do {
        member = stack.pop();
        onStack.delete(member);
        members.push(member);
      } while (member !== id);
      if (members.length > 1 || edges.get(id).includes(id)) found.push(members.reverse());
    }
  }
  return found;
}

export function evaluateGraph(nodes) {
  const errors = [];
  const byId = new Map();
  for (const node of nodes) {
    if (byId.has(node.id)) errors.push({ code: 'DUPLICATE_NODE', nodeId: node.id });
    else byId.set(node.id, node);
  }
  const ids = [...byId.keys()];
  const failed = new Set();
  const fail = error => { errors.push(error); failed.add(error.nodeId); };
  for (const id of ids) {
    const node = byId.get(id);
    for (const reference of node.needs || []) {
      if (!byId.has(reference)) fail({ code: 'MISSING_INPUT', nodeId: id, reference });
    }
    if (!node.rule && node.value === undefined) fail({ code: 'MISSING_INPUT', nodeId: id, reference: id });
  }
  const edges = new Map(ids.map(id => [id, (byId.get(id).needs || []).filter(reference => byId.has(reference))]));
  for (const members of cycles(ids, edges)) {
    for (const nodeId of members) fail({ code: 'CYCLE', nodeId, members });
  }

  const values = new Map();
  const order = [];
  const done = new Set();
  // Depth-first in declaration order: dependencies first, each node once.
  for (const root of ids) {
    const work = [root];
    while (work.length) {
      const id = work.at(-1);
      if (done.has(id)) { work.pop(); continue; }
      const pending = failed.has(id) ? [] : edges.get(id).filter(reference => !done.has(reference));
      if (pending.length) { work.push(...pending.reverse()); continue; }
      work.pop();
      done.add(id);
      if (failed.has(id)) continue;
      const node = byId.get(id);
      const broken = edges.get(id).find(reference => failed.has(reference));
      if (broken !== undefined) { fail({ code: 'BLOCKED', nodeId: id, reference: broken }); continue; }
      const inputs = (node.needs || []).map(reference => values.get(reference));
      try {
        const reason = node.scope?.(...inputs);
        if (reason) { fail({ code: 'OUT_OF_SCOPE', nodeId: id, reason }); continue; }
        const value = node.rule ? node.rule(...inputs) : node.value;
        if (value === undefined) { fail({ code: 'RULE_FAILED', nodeId: id, reason: 'The rule returned no value' }); continue; }
        values.set(id, value);
        order.push(id);
      } catch (error) {
        fail({ code: 'RULE_FAILED', nodeId: id, reason: error.message });
      }
    }
  }
  return { order, values, errors, failed };
}
