import { getState } from '../store.js';
import { nowIso } from '../ids.js';
import { saveSingle, touch } from './repo.js';

export async function updateSettings(patch) {
  await saveSingle('settings', touch(getState().settings, patch));
}

export async function updateMeta(patch) {
  const current = getState().meta ?? { id: 'meta', createdAt: nowIso(), deletedAt: null };
  await saveSingle('meta', touch(current, patch));
}
