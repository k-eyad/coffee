import { readAll, write } from '../db.js';
import { getState, setState } from '../store.js';
import { dayKey } from '../dates.js';
import { defaultSettings } from './seed.js';

// Stores the app keeps in memory. The others (notes, vocab, …) load with their phases.
const STATE_STORES = [
  'meta', 'settings', 'areas', 'courses', 'tracks', 'milestones', 'tasks', 'recurrences', 'dayLogs', 'sessions', 'ideas',
];
const TOMBSTONE_DAYS = 90;

export async function loadState() {
  const data = await readAll(STATE_STORES);
  const meta = data.meta.find((record) => record.id === 'meta') ?? null;
  const savedSettings = data.settings.find((record) => record.id === 'settings') ?? null;
  const today = dayKey(new Date(), savedSettings?.dayStartHour ?? 4);
  // Before onboarding nothing is saved yet; the defaults are written when it finishes.
  const settings = savedSettings ?? defaultSettings(today);

  // Purge tombstones older than 90 days (soft deletes are kept that long for a future sync).
  const cutoff = new Date(Date.now() - TOMBSTONE_DAYS * 86400000).toISOString();
  const purge = [];
  for (const store of STATE_STORES) {
    data[store] = data[store].filter((record) => {
      const expired = Boolean(record.deletedAt) && record.deletedAt < cutoff;
      if (expired) purge.push({ store, delete: record.id });
      return !expired;
    });
  }
  if (purge.length) await write(purge);

  setState({
    ready: true,
    today,
    meta,
    settings,
    areas: data.areas,
    courses: data.courses,
    tracks: data.tracks,
    milestones: data.milestones,
    tasks: data.tasks,
    recurrences: data.recurrences,
    dayLogs: data.dayLogs,
    sessions: data.sessions,
    ideas: data.ideas,
  });
}

// Re-reads the clock; returns true when the logical day changed (after 04:00 or a long pause).
export function refreshToday() {
  const { settings, today } = getState();
  const current = dayKey(new Date(), settings.dayStartHour);
  if (current === today) return false;
  setState({ today: current });
  return true;
}
