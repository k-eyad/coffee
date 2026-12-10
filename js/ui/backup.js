import { h, onAction } from './dom.js';
import { t } from '../i18n/index.js';
import { exportAll } from '../db.js';
import { SCHEMA_VERSION } from '../migrations.js';
import { dayKey } from '../dates.js';
import { getState } from '../store.js';
import { backupFileName, buildBackup } from '../logic/backup.js';
import { updateSettings } from '../models/settings.js';
import { showToast } from './toast.js';

// JSON backup export (import and merge arrive in Phase 6). Shared through the Android share sheet
// when the browser can share the file, downloaded otherwise.

function download(file) {
  const url = URL.createObjectURL(file);
  const link = h('a', { href: url, download: file.name, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Returns false when the user cancelled the share sheet.
export async function exportBackup() {
  const now = new Date();
  const payload = buildBackup(await exportAll(), { schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString() });
  const name = backupFileName(dayKey(now, getState().settings.dayStartHour));
  const file = new File([JSON.stringify(payload, null, 2)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
    } catch (error) {
      if (error.name === 'AbortError') return false;
      download(file);
    }
  } else {
    download(file);
  }
  await updateSettings({ lastBackupAt: now.toISOString() });
  return true;
}

export function initBackup() {
  onAction('export-backup', async () => {
    try {
      if (await exportBackup()) showToast(t('backup.done'));
    } catch (error) {
      console.error(error);
      showToast(t('backup.failed'));
    }
  });
}
