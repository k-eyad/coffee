import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backupFileName, buildBackup, needsBackupReminder } from '../js/logic/backup.js';
import { formatUuid, uuid } from '../js/ids.js';

test('backup file name and payload', () => {
  assert.equal(backupFileName('2026-12-10'), 'coffee-backup-2026-12-10.json');
  assert.deepEqual(buildBackup({ tasks: [] }, { schemaVersion: 1, exportedAt: 'T' }), {
    app: 'coffee', schemaVersion: 1, exportedAt: 'T', data: { tasks: [] },
  });
});

test('the backup reminder appears after 7 days, only when there is data', () => {
  const base = { hasData: true, today: '2026-12-20' };
  assert.equal(needsBackupReminder({ ...base, lastBackupDay: '2026-12-13' }), false); // 7 days
  assert.equal(needsBackupReminder({ ...base, lastBackupDay: '2026-12-12' }), true); // 8 days
  assert.equal(needsBackupReminder({ ...base, lastBackupDay: null, startDay: '2026-12-10' }), true);
  assert.equal(needsBackupReminder({ ...base, lastBackupDay: null, startDay: '2026-12-15' }), false);
  assert.equal(needsBackupReminder({ ...base, hasData: false, lastBackupDay: null, startDay: '2026-12-01' }), false);
});

test('ids are UUID v4, also from the getRandomValues fallback', () => {
  const pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  assert.match(uuid(), pattern);
  assert.match(formatUuid(new Uint8Array(16).fill(255)), pattern);
  assert.match(formatUuid(new Uint8Array(16)), pattern);
});
