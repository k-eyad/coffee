import { uuid, nowIso } from '../ids.js';
import { getState } from '../store.js';
import { activationChanges, activeTrack, newTrack } from '../logic/tracks.js';
import { save, saveAll, softDelete, touch } from './repo.js';

// Self-study tracks: one active at a time; a new track starts active only if none is.

export const liveTracks = () => getState().tracks.filter((track) => !track.deletedAt);

export async function addTrack({ name, notes = '', overrideReason = null }) {
  const now = nowIso();
  const isFirst = !activeTrack(getState().tracks);
  const track = newTrack({
    name, notes, overrideReason, status: isFirst ? 'active' : 'paused', startedAt: isFirst ? now : null,
  }, { id: uuid(), now });
  await save('tracks', track);
  return track;
}

export async function activateTrack(id) {
  const changes = activationChanges(getState().tracks, id, nowIso());
  await saveAll(changes.map((record) => ({ store: 'tracks', record })));
}

export async function updateTrack(track, patch) {
  await save('tracks', touch(track, patch));
}

export async function deleteTrack(track) {
  await save('tracks', softDelete(track));
}

export async function restoreTrack(snapshot) {
  await save('tracks', touch(snapshot));
}
