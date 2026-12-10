import { getState } from '../store.js';
import { nowIso } from '../ids.js';
import { updateMeta } from '../models/settings.js';

// Persistent storage: asks the browser not to evict the app's data under storage pressure.
// Chrome decides silently (an installed app usually gets it); nothing is shown to the user.

export async function storageStatus() {
  const storage = navigator.storage;
  if (!storage?.persist) return { supported: false, persisted: false, usage: null };
  const [persisted, estimate] = await Promise.all([storage.persisted(), storage.estimate ? storage.estimate() : null]);
  return { supported: true, persisted, usage: estimate?.usage ?? null };
}

export async function requestPersist() {
  if (!navigator.storage?.persist) return 'unsupported';
  return (await navigator.storage.persist()) ? 'granted' : 'denied';
}

// Asks once, after the first meaningful use (the first captured task).
export async function maybeRequestPersist() {
  if (getState().meta?.persistRequestedAt) return;
  try {
    await updateMeta({ persistRequestedAt: nowIso() });
    await requestPersist();
  } catch (error) {
    console.warn('[storage] persist request failed', error);
  }
}
