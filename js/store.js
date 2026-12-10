// In-memory app state, mirrored from IndexedDB by the models. Never mutate it: setState() merges a
// patch into a new object and notifies subscribers (views re-render from state).
let state = { ready: false };
const listeners = new Set();

export const getState = () => state;

export function setState(patch) {
  state = { ...state, ...patch };
  for (const listener of [...listeners]) listener(state);
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Insert or replace a record (matched by id) in a list, returning a new list.
export function upsert(list, record) {
  const index = list.findIndex((item) => item.id === record.id);
  if (index === -1) return [...list, record];
  const next = list.slice();
  next[index] = record;
  return next;
}
