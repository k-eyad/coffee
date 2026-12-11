import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addInterruption, completeSession, defaultStudyType, elapsedMs, extendSession, formatClock, isInterruption,
  isTimeUp, manualTimes, newSession, pauseSession, remainingMs, resumeSession, sessionDay, workedMinutes,
} from '../js/logic/focus.js';

const MIN = 60 * 1000;
const T0 = Date.parse('2026-12-10T10:00:00.000Z');
const iso = (ms) => new Date(ms).toISOString();
const session = (fields = {}) => newSession({ plannedMin: 25, studyType: 'active', ...fields }, { id: 's', now: iso(T0) });

test('elapsed and remaining time come from timestamps', () => {
  const s = session();
  assert.equal(elapsedMs(s, T0 + 10 * MIN), 10 * MIN);
  assert.equal(remainingMs(s, T0 + 10 * MIN), 15 * MIN);
  assert.equal(isTimeUp(s, T0 + 24 * MIN), false);
  assert.equal(isTimeUp(s, T0 + 25 * MIN), true);
});

test('pauses are not working time', () => {
  let s = pauseSession(session(), iso(T0 + 5 * MIN));
  assert.equal(s.status, 'paused');
  assert.equal(elapsedMs(s, T0 + 15 * MIN), 5 * MIN); // still paused
  s = resumeSession(s, iso(T0 + 15 * MIN));
  assert.equal(s.status, 'running');
  assert.equal(s.pausedMs, 10 * MIN);
  assert.equal(elapsedMs(s, T0 + 20 * MIN), 10 * MIN);
  assert.equal(resumeSession(s, iso(T0)), s); // resuming a running session changes nothing
});

test('a 5-minute start continues to the full session', () => {
  const quick = session({ plannedMin: 5 });
  assert.ok(isTimeUp(quick, T0 + 5 * MIN));
  const extended = extendSession(quick, 25, iso(T0 + 5 * MIN));
  assert.equal(extended.plannedMin, 25);
  assert.equal(remainingMs(extended, T0 + 5 * MIN), 20 * MIN);
});

test('worked minutes are capped when the end passed in the background', () => {
  const s = session();
  assert.equal(workedMinutes(s, T0 + 40 * MIN), 40);
  assert.equal(workedMinutes(s, T0 + 40 * MIN, { capAtPlanned: true }), 25);
  assert.equal(workedMinutes(s, T0 + 12 * MIN + 20 * 1000, { capAtPlanned: true }), 12);
});

test('finishing, interruptions and the 10-second rule', () => {
  const done = completeSession(addInterruption(session(), iso(T0)), {
    nowIso: iso(T0 + 25 * MIN), actualMin: 25, focusRating: 3, note: '  جيد ',
  });
  assert.equal(done.status, 'done');
  assert.equal(done.interruptions, 1);
  assert.equal(done.note, 'جيد');
  assert.equal(elapsedMs(done, T0 + 99 * MIN), 25 * MIN); // frozen at endedAt
  assert.equal(isInterruption(10 * 1000), false);
  assert.equal(isInterruption(10 * 1000 + 1), true);
});

test('default study types and the logical day of a session', () => {
  assert.equal(defaultStudyType('university'), 'active');
  assert.equal(defaultStudyType('english'), 'english');
  assert.equal(defaultStudyType('tech'), 'build');
  assert.equal(defaultStudyType(undefined), 'other');
  const late = newSession({}, { id: 'late', now: new Date(2026, 11, 11, 2, 0).toISOString() });
  assert.equal(sessionDay(late, 4), '2026-12-10'); // 02:00 still belongs to the day before
});

test('manual sessions end now today, or start at noon on an earlier day', () => {
  const now = new Date(2026, 11, 10, 18, 0);
  const today = manualTimes('2026-12-10', 30, now, 4);
  assert.equal(today.endedAt, now.toISOString());
  assert.equal(Date.parse(today.endedAt) - Date.parse(today.startedAt), 30 * MIN);
  const earlier = manualTimes('2026-12-08', 45, now, 4);
  assert.equal(earlier.startedAt, new Date(2026, 11, 8, 12, 0).toISOString());
  assert.equal(Date.parse(earlier.endedAt) - Date.parse(earlier.startedAt), 45 * MIN);
});

test('a long session logged early in the morning stays on today', () => {
  const now = new Date(2026, 11, 10, 6, 0);
  const times = manualTimes('2026-12-10', 180, now, 4);
  assert.equal(times.startedAt, new Date(2026, 11, 10, 4, 0).toISOString());
  assert.equal(Date.parse(times.endedAt) - Date.parse(times.startedAt), 180 * MIN);
  assert.equal(sessionDay({ startedAt: times.startedAt }, 4), '2026-12-10');
});

test('clock format', () => {
  assert.equal(formatClock(25 * MIN), '25:00');
  assert.equal(formatClock(61 * 1000 + 500), '01:02'); // rounds up to the next second
  assert.equal(formatClock(65 * MIN + 9 * 1000), '1:05:09');
  assert.equal(formatClock(-5000), '00:00');
});
