import { addDays, dayKey } from '../dates.js';

// Focus sessions (pure). The timer is computed from timestamps, never by counting ticks, so it
// survives background throttling, a locked screen and an app restart.

export const STUDY_TYPES = ['active', 'passive', 'build', 'meta', 'english', 'other'];
export const QUICK_START_MIN = 5;
export const INTERRUPTION_AFTER_MS = 10 * 1000;
const MINUTE = 60 * 1000;

// A sensible study type for an area (the user can change it before starting).
export function defaultStudyType(areaKey) {
  if (areaKey === 'university') return 'active';
  if (areaKey === 'english') return 'english';
  if (areaKey === 'tech' || areaKey === 'projects') return 'build';
  return 'other';
}

export function newSession(fields, { id, now }) {
  return {
    id,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    taskId: null,
    areaId: null,
    courseId: null,
    trackId: null,
    studyType: 'other',
    plannedMin: 25,
    startedAt: now,
    endedAt: null,
    actualMin: null,
    interruptions: 0,
    focusRating: null,
    note: '',
    manual: false,
    status: 'running', // running | paused | done
    pausedAt: null,
    pausedMs: 0,
    englishPart: null, // vocab | shadowing | writing: a part of the daily English routine
    source: null, // what was shadowed (title or link)
    ...fields,
  };
}

export const plannedMs = (session) => session.plannedMin * MINUTE;

// Working time so far: wall time since the start minus every pause (including a pause in progress).
export function elapsedMs(session, now) {
  const end = session.endedAt ? Date.parse(session.endedAt) : now;
  const pausedNow = session.pausedAt ? Math.max(0, end - Date.parse(session.pausedAt)) : 0;
  return Math.max(0, end - Date.parse(session.startedAt) - (session.pausedMs ?? 0) - pausedNow);
}

export const remainingMs = (session, now) => plannedMs(session) - elapsedMs(session, now);

export const isTimeUp = (session, now) => remainingMs(session, now) <= 0;

export const toMinutes = (ms) => Math.round(ms / MINUTE);

// Minutes to record; capped at the planned length when the end passed unnoticed (app in background).
export function workedMinutes(session, now, { capAtPlanned = false } = {}) {
  const ms = elapsedMs(session, now);
  return toMinutes(capAtPlanned ? Math.min(ms, plannedMs(session)) : ms);
}

export function pauseSession(session, nowIso) {
  if (session.status !== 'running') return session;
  return { ...session, status: 'paused', pausedAt: nowIso, updatedAt: nowIso };
}

export function resumeSession(session, nowIso) {
  if (session.status !== 'paused' || !session.pausedAt) return session;
  const paused = Math.max(0, Date.parse(nowIso) - Date.parse(session.pausedAt));
  return { ...session, status: 'running', pausedAt: null, pausedMs: (session.pausedMs ?? 0) + paused, updatedAt: nowIso };
}

// «تكمل؟» after a 5-minute start: the same session simply continues up to the full length.
export function extendSession(session, plannedMin, nowIso) {
  return { ...session, plannedMin: Math.max(plannedMin, session.plannedMin), updatedAt: nowIso };
}

export function addInterruption(session, nowIso) {
  return { ...session, interruptions: (session.interruptions ?? 0) + 1, updatedAt: nowIso };
}

export function completeSession(session, { nowIso, actualMin, focusRating = null, note = '' }) {
  return {
    ...session,
    status: 'done',
    pausedAt: null,
    endedAt: nowIso,
    actualMin: Math.max(0, Math.round(actualMin)),
    focusRating,
    note: note.trim(),
    updatedAt: nowIso,
  };
}

// More than 10 seconds away from the app counts as "did you leave for something else?".
export const isInterruption = (hiddenMs) => hiddenMs > INTERRUPTION_AFTER_MS;

// Shadowing happens in another app (a video or a podcast), so leaving is not an interruption.
export const checksInterruptions = (session) => session.englishPart !== 'shadowing';

// «ابدأ 5 دقائق» asks «تكمل؟» at the end; a routine part (the 5-minute writing) simply ends.
export const canExtend = (session, sessionMin) => !session.englishPart
  && session.plannedMin === QUICK_START_MIN && sessionMin > QUICK_START_MIN;

// The logical day a session belongs to: its start, with the 04:00 day start.
export const sessionDay = (session, dayStartHour) => dayKey(new Date(session.startedAt), dayStartHour);

export const isCounted = (session) => !session.deletedAt && session.status === 'done' && (session.actualMin ?? 0) > 0;

// Start and end of a manually logged session: ending now for today, around noon for an earlier day.
// Today's session starts no earlier than the day start, so a long session logged in the early morning
// still counts for today.
export function manualTimes(day, minutes, now, dayStartHour) {
  const duration = minutes * MINUTE;
  const [y, m, d] = day.split('-').map(Number);
  if (day === dayKey(now, dayStartHour)) {
    const start = Math.max(now.getTime() - duration, new Date(y, m - 1, d, dayStartHour, 0, 0).getTime());
    return { startedAt: new Date(start).toISOString(), endedAt: new Date(start + duration).toISOString() };
  }
  const start = new Date(y, m - 1, d, 12, 0, 0);
  return { startedAt: start.toISOString(), endedAt: new Date(start.getTime() + duration).toISOString() };
}

export const yesterdayOf = (day) => addDays(day, -1);

// 18:32 or 1:05:09, Western digits.
export function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hours ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}
