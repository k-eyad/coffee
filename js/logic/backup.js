import { diffDays } from '../dates.js';

// Backup payload and reminder rules (export only; validated import and merge arrive in Phase 6).

export const BACKUP_APP = 'coffee';
export const BACKUP_REMINDER_DAYS = 7;

export function backupFileName(day) {
  return `coffee-backup-${day}.json`;
}

export function buildBackup(data, { schemaVersion, exportedAt }) {
  return { app: BACKUP_APP, schemaVersion, exportedAt, data };
}

// Remind once there is something to lose and the last backup (or the first setup, if there was
// never one) is more than 7 days old.
export function needsBackupReminder({ hasData, lastBackupDay, startDay, today }) {
  if (!hasData) return false;
  const since = lastBackupDay ?? startDay;
  return Boolean(since) && diffDays(since, today) > BACKUP_REMINDER_DAYS;
}
