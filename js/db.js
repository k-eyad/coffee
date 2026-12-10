import { SCHEMA, SCHEMA_VERSION, upgradeDatabase } from './migrations.js';

// Tiny IndexedDB wrapper: one object store per entity (keyPath 'id'), transactional writes.
const DB_NAME = 'coffee';
let opening = null;

export function openDb() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, SCHEMA_VERSION);
    request.onupgradeneeded = (event) => upgradeDatabase(request.result, request.transaction, event.oldVersion);
    request.onsuccess = () => {
      const db = request.result;
      // A newer version was opened in another tab: let it upgrade, then reload into the new code.
      db.onversionchange = () => {
        db.close();
        window.location.reload();
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => console.warn('[db] the upgrade waits for another open tab to close');
  });
  return opening;
}

export async function readAll(storeNames = Object.keys(SCHEMA)) {
  const db = await openDb();
  const tx = db.transaction(storeNames, 'readonly');
  const entries = await Promise.all(storeNames.map((name) => new Promise((resolve, reject) => {
    const request = tx.objectStore(name).getAll();
    request.onsuccess = () => resolve([name, request.result]);
    request.onerror = () => reject(request.error);
  })));
  return Object.fromEntries(entries);
}

// ops: [{ store, put: record } | { store, delete: id }]. Resolves once the transaction is committed
// ('strict' durability: flushed to disk, so the data survives closing the app or a restart).
export async function write(ops) {
  if (!ops.length) return;
  const db = await openDb();
  const stores = [...new Set(ops.map((op) => op.store))];
  const tx = db.transaction(stores, 'readwrite', { durability: 'strict' });
  for (const op of ops) {
    const store = tx.objectStore(op.store);
    if ('put' in op) store.put(op.put);
    else store.delete(op.delete);
  }
  await new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

// Every store, tombstones included (for backups).
export const exportAll = () => readAll();
