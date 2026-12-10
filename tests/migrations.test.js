import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCHEMA, SCHEMA_VERSION, migrateRecords, schemaChanges } from '../js/migrations.js';

test('a new database gets every store and index', () => {
  const changes = schemaChanges({});
  assert.equal(changes.filter((change) => change.type === 'createStore').length, Object.keys(SCHEMA).length);
  assert.ok(changes.some((change) => change.type === 'createIndex' && change.store === 'tasks' && change.name === 'recurrence'));
});

test('an up-to-date database needs nothing; a partial one only its missing parts', () => {
  const full = Object.fromEntries(Object.entries(SCHEMA).map(([store, indexes]) => [store, Object.keys(indexes)]));
  assert.deepEqual(schemaChanges(full), []);
  const changes = schemaChanges({ ...full, tasks: ['date'] });
  assert.deepEqual(changes.map((change) => change.name).sort(), ['recurrence', 'status', 'weekKey']);
});

test('record migrations run in order and only above the source version', () => {
  const steps = [
    { version: 2, store: 'tasks', up: (record) => ({ ...record, log: [...record.log, 2] }) },
    { version: 3, store: 'tasks', up: (record) => ({ ...record, log: [...record.log, 3] }) },
    { version: 3, store: 'notes', up: (record) => ({ ...record, touched: true }) },
  ];
  assert.deepEqual(migrateRecords('tasks', [{ log: [] }], 1, 3, steps), [{ log: [2, 3] }]);
  assert.deepEqual(migrateRecords('tasks', [{ log: [] }], 2, 3, steps), [{ log: [3] }]);
  assert.deepEqual(migrateRecords('areas', [{ a: 1 }], 1, 3, steps), [{ a: 1 }]);
});

test('data from a newer app version is refused', () => {
  assert.throws(() => migrateRecords('tasks', [], SCHEMA_VERSION + 1), /newer version/);
});
