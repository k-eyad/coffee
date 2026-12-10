import { uuid, nowIso } from '../ids.js';
import { getState } from '../store.js';
import { newSession } from '../logic/focus.js';
import { save, softDelete } from './repo.js';

// Focus sessions. A running or paused session is saved right away (and on every pause, resume and
// finish), so the timer survives the app being closed.

export const currentSession = () => getState().sessions
  .find((session) => !session.deletedAt && (session.status === 'running' || session.status === 'paused')) ?? null;

export async function createSession(fields) {
  const session = newSession(fields, { id: uuid(), now: nowIso() });
  await save('sessions', session);
  return session;
}

export async function saveSession(session) {
  await save('sessions', session);
  return session;
}

export async function discardSession(session) {
  await save('sessions', softDelete(session));
}
