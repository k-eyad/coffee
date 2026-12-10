import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missingOccurrences, occurrenceFields, occursOn, staleOccurrences } from '../js/logic/recurrence.js';
import { newTask } from '../js/logic/tasks.js';

const recurrence = (fields) => ({
  id: 'r1', active: true, deletedAt: null, startDate: '2026-12-01', title: 'مراجعة',
  rule: { type: 'daily' }, estimateMin: 10, ...fields,
});
const occurrence = (day, id = day, rec = recurrence()) => newTask(occurrenceFields(rec, day), { id, now: 'x' });

test('occursOn handles daily and weekday rules', () => {
  assert.ok(occursOn({ type: 'daily' }, '2026-12-10'));
  const sundayTuesday = { type: 'weekdays', days: [0, 2] };
  assert.ok(occursOn(sundayTuesday, '2026-12-13'));
  assert.ok(occursOn(sundayTuesday, '2026-12-15'));
  assert.equal(occursOn(sundayTuesday, '2026-12-14'), false);
  assert.equal(occursOn(null, '2026-12-14'), false);
});

test('missing occurrences are idempotent and never in the past', () => {
  const days = ['2026-12-09', '2026-12-10', '2026-12-11'];
  const first = missingOccurrences([recurrence()], [], days, '2026-12-10');
  assert.deepEqual(first.map((item) => item.day), ['2026-12-10', '2026-12-11']);
  const created = first.map(({ day }) => occurrence(day));
  assert.deepEqual(missingOccurrences([recurrence()], created, days, '2026-12-10'), []);
});

test('a moved, skipped or deleted occurrence is not created again', () => {
  const moved = { ...occurrence('2026-12-10'), date: '2026-12-12' };
  const skipped = { ...occurrence('2026-12-11'), status: 'skipped' };
  const deleted = { ...occurrence('2026-12-12'), deletedAt: 'x' };
  const days = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];
  const missing = missingOccurrences([recurrence()], [moved, skipped, deleted], days, '2026-12-10');
  assert.deepEqual(missing.map((item) => item.day), ['2026-12-13']);
});

test('inactive, deleted or not-yet-started recurrences create nothing', () => {
  const days = ['2026-12-10'];
  assert.deepEqual(missingOccurrences([recurrence({ active: false })], [], days, '2026-12-10'), []);
  assert.deepEqual(missingOccurrences([recurrence({ deletedAt: 'x' })], [], days, '2026-12-10'), []);
  assert.deepEqual(missingOccurrences([recurrence({ startDate: '2026-12-11' })], [], days, '2026-12-10'), []);
});

test('stale occurrences after a rule change or a stop', () => {
  const sundaysOnly = recurrence({ rule: { type: 'weekdays', days: [0] } });
  const todayOne = occurrence('2026-12-10', 'today');
  const tuesday = occurrence('2026-12-15', 'tue');
  const sunday = occurrence('2026-12-13', 'sun');
  const movedWednesday = { ...occurrence('2026-12-16', 'wed'), date: '2026-12-17' };
  const past = occurrence('2026-12-08', 'past');
  const all = [todayOne, tuesday, sunday, movedWednesday, past];
  assert.deepEqual(staleOccurrences(sundaysOnly, all, '2026-12-10').map((task) => task.id), ['today', 'tue']);
  // Stopping keeps today's occurrence and removes the later open ones.
  const stopped = { ...sundaysOnly, active: false };
  assert.deepEqual(staleOccurrences(stopped, all, '2026-12-10').map((task) => task.id), ['tue', 'sun']);
});
