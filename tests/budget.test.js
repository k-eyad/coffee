import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  budgetRows, budgetStatus, hoursValue, minutesByArea, parseHours, plannedByArea, sessionsInWeek, studyMix,
} from '../js/logic/budget.js';
import { completeSession, newSession } from '../js/logic/focus.js';
import { newTask } from '../js/logic/tasks.js';

let n = 0;
const done = (areaId, minutes, start, studyType = 'active') => completeSession(
  newSession({ areaId, studyType }, { id: `s${++n}`, now: start.toISOString() }),
  { nowIso: start.toISOString(), actualMin: minutes },
);

test('sessions count in the week of their logical day', () => {
  const sessions = [
    done('a', 30, new Date(2026, 11, 5, 9)), // Saturday, first day of the week
    done('a', 20, new Date(2026, 11, 12, 2)), // 02:00 Saturday still belongs to Friday 11
    done('a', 50, new Date(2026, 11, 12, 9)), // next week
    { ...done('a', 40, new Date(2026, 11, 6, 9)), deletedAt: 'x' },
    newSession({ areaId: 'a' }, { id: 'running', now: new Date(2026, 11, 6, 9).toISOString() }),
  ];
  const inWeek = sessionsInWeek(sessions, '2026-12-05', 4);
  assert.equal(inWeek.length, 2);
  assert.equal(minutesByArea(inWeek).get('a'), 50);
});

test('planned minutes come from the estimates of the week tasks', () => {
  const task = (fields) => newTask(fields, { id: `t${++n}`, now: 'x' });
  const planned = plannedByArea([
    task({ areaId: 'a', date: '2026-12-07', estimateMin: 25 }),
    task({ areaId: 'a', weekKey: '2026-12-05', estimateMin: 50 }),
    task({ areaId: 'a', date: '2026-12-14', estimateMin: 90 }), // next week
    task({ areaId: 'a', date: '2026-12-08', estimateMin: 15, status: 'dropped' }),
    task({ areaId: 'b', date: '2026-12-09' }), // no estimate
  ], '2026-12-05');
  assert.equal(planned.get('a'), 75);
  assert.equal(planned.get('b'), undefined);
});

test('budget status: targets, ceilings, no budget and zero budgets', () => {
  assert.equal(budgetStatus({ budget: 210, actual: 100, isCap: false }), 'under');
  assert.equal(budgetStatus({ budget: 210, actual: 210, isCap: false }), 'met');
  assert.equal(budgetStatus({ budget: 180, actual: 200, isCap: true }), 'over');
  assert.equal(budgetStatus({ budget: 180, actual: 180, isCap: true }), 'ok');
  assert.equal(budgetStatus({ budget: null, actual: 300, isCap: false }), 'none');
  assert.equal(budgetStatus({ budget: 0, actual: 0, isCap: false }), 'ok');
  assert.equal(budgetStatus({ budget: 0, actual: 15, isCap: false }), 'over');
});

test('budget rows follow the area order and the current period mode', () => {
  const areas = [
    { id: 'en', name: 'E', order: 1, budgets: { semester: 210, exam: 60 }, isCap: false },
    { id: 'uni', name: 'U', order: 0, budgets: { semester: null, exam: null }, isCap: false },
    { id: 'old', name: 'O', order: 2, budgets: {}, archived: true },
  ];
  const rows = budgetRows(areas, { actual: new Map([['en', 70]]), planned: new Map([['en', 120]]) }, 'exam');
  assert.deepEqual(rows.map((row) => [row.area.id, row.budget, row.actual, row.planned, row.status]), [
    ['uni', null, 0, 0, 'none'],
    ['en', 60, 70, 120, 'met'],
  ]);
});

test('the active share of university study', () => {
  const now = new Date(2026, 11, 10, 9);
  const mix = studyMix([
    done('uni', 40, now, 'active'),
    done('uni', 60, now, 'passive'),
    done('uni', 30, now, 'meta'),
    done('en', 20, now, 'english'),
  ], 'uni');
  assert.deepEqual([mix.active, mix.passive, mix.other], [40, 60, 30]);
  assert.equal(mix.activeShare, 0.4);
  assert.equal(studyMix([], 'uni').activeShare, null);
});

test('budget hours parse and format', () => {
  assert.equal(parseHours('3.5'), 210);
  assert.equal(parseHours('2,5'), 150);
  assert.equal(parseHours('0'), 0);
  assert.equal(parseHours(''), null);
  assert.equal(parseHours('-1'), null);
  assert.equal(parseHours('abc'), null);
  assert.equal(hoursValue(210), '3.5');
  assert.equal(hoursValue(20), '0.33');
  assert.equal(hoursValue(null), '');
});
