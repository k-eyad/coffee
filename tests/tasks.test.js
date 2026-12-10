// Tasks: creation, selectors, triage (deferral counting) and the Top-3 limit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inboxTasks, newTask, overdueTasks, tasksOnDay, weekBacklog } from '../js/logic/tasks.js';
import {
  completeTask, decodeTarget, dropTask, encodeTarget, isDeferral, isOftenDeferred, moveTask, reopenTask, skipTask,
} from '../js/logic/triage.js';
import { canAddPriority, prioritiesOn } from '../js/logic/priority.js';

const NOW = '2026-12-10T10:00:00.000Z';
const ctx = { now: NOW, weekStart: 6 };
let counter = 0;
const make = (fields) => newTask({ title: 'مهمة', ...fields }, { id: `id-${++counter}`, now: NOW });

test('newTask fills defaults and records where it was created', () => {
  const task = make({ date: '2026-12-10', weekKey: '2026-12-05' });
  assert.equal(task.status, 'todo');
  assert.equal(task.weekKey, null); // a dated task does not also sit in a week bucket
  assert.equal(task.deferCount, 0);
  assert.deepEqual(task.history, [{ at: NOW, action: 'create', to: { date: '2026-12-10', weekKey: null } }]);
});

test('what counts as a deferral', () => {
  const day = (date) => ({ date, weekKey: null });
  const week = (weekKey) => ({ date: null, weekKey });
  const inbox = { date: null, weekKey: null };
  assert.equal(isDeferral(day('2026-12-10'), day('2026-12-11'), 6), true);
  assert.equal(isDeferral(day('2026-12-10'), day('2026-12-09'), 6), false);
  assert.equal(isDeferral(day('2026-12-10'), week('2026-12-05'), 6), true);
  assert.equal(isDeferral(day('2026-12-10'), inbox, 6), true);
  assert.equal(isDeferral(week('2026-12-05'), day('2026-12-08'), 6), false); // scheduled inside its week
  assert.equal(isDeferral(week('2026-12-05'), day('2026-12-12'), 6), true); // pushed to next week
  assert.equal(isDeferral(week('2026-12-05'), inbox, 6), true);
  assert.equal(isDeferral(inbox, day('2026-12-20'), 6), false);
});

test('moving counts deferrals, logs history and resets the priority', () => {
  let task = make({ date: '2026-12-10', isPriority: true });
  task = moveTask(task, { date: '2026-12-11' }, ctx);
  assert.equal(task.date, '2026-12-11');
  assert.equal(task.deferCount, 1);
  assert.equal(task.isPriority, false);
  assert.deepEqual(task.history.at(-1), {
    at: NOW, action: 'defer', from: { date: '2026-12-10', weekKey: null }, to: { date: '2026-12-11', weekKey: null },
  });
  task = moveTask(task, { inbox: true }, ctx);
  task = moveTask(task, { weekKey: '2026-12-12' }, ctx); // inbox → week: scheduling, not deferring
  assert.equal(task.history.at(-1).action, 'move');
  assert.equal(task.deferCount, 2);
  assert.equal(isOftenDeferred(task), false);
  task = moveTask(task, { weekKey: '2026-12-19' }, ctx);
  assert.equal(task.deferCount, 3);
  assert.ok(isOftenDeferred(task));
});

test('targets survive a round trip through a form value', () => {
  for (const target of [{ date: '2026-12-10' }, { weekKey: '2026-12-05' }, { inbox: true }]) {
    assert.deepEqual(decodeTarget(encodeTarget(target)), target);
  }
  assert.deepEqual(decodeTarget(), { inbox: true });
});

test('done, reopen, drop and skip', () => {
  const task = make({ date: '2026-12-10', isPriority: true });
  const done = completeTask(task, ctx);
  assert.equal(done.status, 'done');
  assert.equal(done.doneAt, NOW);
  const reopened = reopenTask(done, ctx);
  assert.equal(reopened.status, 'todo');
  assert.equal(reopened.doneAt, null);
  const dropped = dropTask(task, '  لم تعد مهمة ', ctx);
  assert.equal(dropped.status, 'dropped');
  assert.equal(dropped.droppedReason, 'لم تعد مهمة');
  assert.equal(dropped.isPriority, false);
  assert.deepEqual(dropped.history.at(-1), { at: NOW, action: 'drop', reason: 'لم تعد مهمة' });
  assert.equal(dropTask(task, '', ctx).droppedReason, null);
  const skipped = skipTask(make({ recurrenceId: 'r', occurrenceDate: '2026-12-10', date: '2026-12-10' }), ctx);
  assert.equal(skipped.status, 'skipped');
  assert.equal(skipped.deferCount, 0);
});

test('selectors: day, inbox, week backlog and overdue work', () => {
  const tasks = [
    make({ date: '2026-12-10' }),
    make({ date: '2026-12-09' }), // overdue: yesterday
    make({ date: '2026-12-09', status: 'done' }), // done, so not overdue
    make({ weekKey: '2026-11-28' }), // last week's backlog: overdue
    make({ weekKey: '2026-12-05' }), // this week's backlog
    make({}), // inbox
    { ...make({ date: '2026-12-08' }), deletedAt: NOW }, // deleted
  ];
  assert.equal(tasksOnDay(tasks, '2026-12-10').length, 1);
  assert.equal(inboxTasks(tasks).length, 1);
  assert.equal(weekBacklog(tasks, '2026-12-05').length, 1);
  assert.deepEqual(overdueTasks(tasks, '2026-12-10', 6).map((task) => task.id), [tasks[1].id, tasks[3].id]);
});

test('the Top-3 limit counts done priorities but not dropped ones', () => {
  const day = '2026-12-10';
  const tasks = [
    make({ date: day, isPriority: true }),
    make({ date: day, isPriority: true, status: 'done' }),
    make({ date: day, isPriority: true, status: 'dropped' }),
    make({ date: '2026-12-11', isPriority: true }),
  ];
  assert.equal(prioritiesOn(tasks, day).length, 2);
  assert.equal(canAddPriority(tasks, day, 3), true);
  assert.equal(canAddPriority([...tasks, make({ date: day, isPriority: true })], day, 3), false);
  assert.equal(canAddPriority(tasks, day, 2), false);
});
