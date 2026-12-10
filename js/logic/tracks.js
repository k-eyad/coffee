import { isLive, isOpen } from './tasks.js';

// Self-study tracks. Only one can be active at a time (SPEC §3.7).

export const TRACK_STATUSES = ['active', 'paused', 'done'];

export const activeTrack = (tracks) => tracks.find((track) => isLive(track) && track.status === 'active') ?? null;

export function newTrack(fields, { id, now }) {
  return {
    id,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    name: '',
    status: 'paused',
    startedAt: null,
    notes: '',
    overrideReason: null,
    ...fields,
  };
}

// The records to save when activating a track: it becomes active, the current one is paused.
export function activationChanges(tracks, id, now) {
  const changes = [];
  for (const track of tracks) {
    if (!isLive(track)) continue;
    if (track.id === id && track.status !== 'active') {
      changes.push({ ...track, status: 'active', startedAt: track.startedAt ?? now, updatedAt: now });
    } else if (track.id !== id && track.status === 'active') {
      changes.push({ ...track, status: 'paused', updatedAt: now });
    }
  }
  return changes;
}

// The track's next step: dated work first (earliest date, overdue included), then the week backlog,
// then the inbox; ties by creation.
export function nextTrackTask(tasks, trackId) {
  const rank = (task) => (task.date ? 0 : task.weekKey ? 1 : 2);
  const key = (task) => task.date ?? task.weekKey ?? '';
  return tasks
    .filter((task) => isLive(task) && isOpen(task) && task.trackId === trackId)
    .sort((a, b) => rank(a) - rank(b) || key(a).localeCompare(key(b)) || a.createdAt.localeCompare(b.createdAt))[0] ?? null;
}
