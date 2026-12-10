import { write } from '../db.js';
import { getState, setState, upsert } from '../store.js';
import { nowIso } from '../ids.js';

// Persistence helpers shared by the models: write to IndexedDB first, then mirror into the state.
// Records are never hard-deleted by the app; deletes set deletedAt (sync-ready tombstones).

// entries: [{ store, record }] written in one transaction. The state keeps each store as an array.
export async function saveAll(entries) {
  if (!entries.length) return;
  await write(entries.map(({ store, record }) => ({ store, put: record })));
  const patch = {};
  for (const { store, record } of entries) {
    patch[store] = upsert(patch[store] ?? getState()[store] ?? [], record);
  }
  setState(patch);
}

export const save = (store, record) => saveAll([{ store, record }]);

// Single-record stores (settings, meta) are kept in the state as one object.
export async function saveSingle(store, record) {
  await write([{ store, put: record }]);
  setState({ [store]: record });
}

export const touch = (record, patch = {}) => ({ ...record, ...patch, updatedAt: nowIso() });

export const softDelete = (record) => touch(record, { deletedAt: nowIso() });
