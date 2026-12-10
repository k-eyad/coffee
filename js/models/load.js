import { readAll, write } from '../db.js';
import { getState, setState } from '../store.js';
import { dayKey } from '../dates.js';
import { defaultSettings } from './seed.js';

// Stores the app keeps in memory from the start (Today needs them). Bigger stores that only one
// screen uses load with that screen (ensureStores); notes and the error log arrive with their phases.
const STATE_STORES = [
  'meta', 'settings', 'areas', 'courses', 'tracks', 'milestones', 'tasks', 'recurrences', 'dayLogs', 'sessions', 'ideas',
  'vocab', 'englishDays',
];
const TOMBSTONE_DAYS = 90;
const loaded = new Set();

// Reads stores and purges tombstones older than 90 days (soft deletes are kept that long for a
// future sync).
async function readStores(names) {
  const data = await readAll(names);
  const cutoff = new Date(Date.now() - TOMBSTONE_DAYS * 86400000).toISOString();
  const purge = [];
  for (const store of names) {
    data[store] = data[store].filter((record) => {
      const expired = Boolean(record.deletedAt) && record.deletedAt < cutoff;
      if (expired) purge.push({ store, delete: record.id });
      return !expired;
    });
  }
  if (purge.length) await write(purge);
  for (const store of names) loaded.add(store);
  return data;
}

export async function loadState() {
  const data = await readStores(STATE_STORES);
  const meta = data.meta.find((record) => record.id === 'meta') ?? null;
  const savedSettings = data.settings.find((record) => record.id === 'settings') ?? null;
  const today = dayKey(new Date(), savedSettings?.dayStartHour ?? 4);
  // Before onboarding nothing is saved yet; the defaults are written when it finishes.
  const settings = savedSettings ?? defaultSettings(today);
  const lists = Object.fromEntries(STATE_STORES.filter((store) => store !== 'meta' && store !== 'settings')
    .map((store) => [store, data[store]]));
  setState({ ready: true, today, meta, settings, ...lists });
}

// Loads stores a screen needs (once per app start). Screens wait for it before saving into them.
export async function ensureStores(names) {
  const missing = names.filter((name) => !loaded.has(name));
  if (!missing.length) return;
  setState(await readStores(missing));
}

export const isLoaded = (name) => loaded.has(name);

// Re-reads the clock; returns true when the logical day changed (after 04:00 or a long pause).
export function refreshToday() {
  const { settings, today } = getState();
  const current = dayKey(new Date(), settings.dayStartHour);
  if (current === today) return false;
  setState({ today: current });
  return true;
}
