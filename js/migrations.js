// Database schema and migrations.
// - SCHEMA describes the latest object stores (keyPath 'id') and their indexes. On upgrade, missing
//   stores and indexes are created (schemaChanges is pure and tested).
// - DATA_MIGRATIONS are per-record transforms { version, store, up(record) }. They run on IndexedDB
//   during an upgrade and on imported backups, so every schema change that alters records needs one.

export const SCHEMA_VERSION = 1;

export const SCHEMA = {
  meta: {},
  settings: {},
  areas: {},
  tracks: {},
  tasks: { date: 'date', weekKey: 'weekKey', status: 'status', recurrence: ['recurrenceId', 'occurrenceDate'] },
  recurrences: {},
  sessions: { startedAt: 'startedAt' },
  dayLogs: { date: 'date' },
  weekReviews: { weekKey: 'weekKey' },
  courses: {},
  assessments: { courseId: 'courseId' },
  exams: { date: 'date' },
  errors: { courseId: 'courseId' },
  notes: { updatedAt: 'updatedAt' },
  ideas: { status: 'status' },
  vocab: { due: 'srs.due' },
  vocabReviews: { vocabId: 'vocabId' },
  writing: { date: 'date' },
  englishDays: { date: 'date' },
  englishTests: { date: 'date' },
  milestones: {},
};

export const DATA_MIGRATIONS = [];

// existing: { storeName: [indexName, …] } → the changes needed to reach SCHEMA.
export function schemaChanges(existing) {
  const changes = [];
  for (const [store, indexes] of Object.entries(SCHEMA)) {
    if (!existing[store]) changes.push({ type: 'createStore', store });
    for (const [name, keyPath] of Object.entries(indexes)) {
      if (!existing[store]?.includes(name)) changes.push({ type: 'createIndex', store, name, keyPath });
    }
  }
  return changes;
}

// Applies the record migrations above `fromVersion` (in order) to one store's records.
export function migrateRecords(store, records, fromVersion, toVersion = SCHEMA_VERSION, migrations = DATA_MIGRATIONS) {
  if (fromVersion > toVersion) throw new Error(`Data comes from a newer version (${fromVersion} > ${toVersion})`);
  const steps = migrations.filter((step) => step.store === store && step.version > fromVersion && step.version <= toVersion);
  return records.map((record) => steps.reduce((current, step) => step.up(current), record));
}

// IndexedDB side, called from onupgradeneeded inside the versionchange transaction.
export function upgradeDatabase(db, tx, oldVersion) {
  const existing = {};
  for (const name of db.objectStoreNames) existing[name] = [...tx.objectStore(name).indexNames];
  for (const change of schemaChanges(existing)) {
    if (change.type === 'createStore') db.createObjectStore(change.store, { keyPath: 'id' });
    else tx.objectStore(change.store).createIndex(change.name, change.keyPath);
  }
  if (oldVersion === 0) return; // a brand-new database has no records to migrate
  const stores = new Set(DATA_MIGRATIONS.filter((step) => step.version > oldVersion).map((step) => step.store));
  for (const store of stores) {
    const request = tx.objectStore(store).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      cursor.update(migrateRecords(store, [cursor.value], oldVersion)[0]);
      cursor.continue();
    };
  }
}
