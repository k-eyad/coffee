import { test } from 'node:test';
import assert from 'node:assert/strict';
import { availableMinutes, capacityLevel, capacityOf, dayTypeOf } from '../js/logic/capacity.js';
import { defaultSettings } from '../js/models/seed.js';

const settings = defaultSettings('2026-12-10');

test('available minutes follow the weekday type unless the day overrides it', () => {
  assert.equal(availableMinutes('2026-12-12', settings), 420); // Saturday: long session
  assert.equal(availableMinutes('2026-12-13', settings), 300); // Sunday: university day
  assert.equal(availableMinutes('2026-12-11', settings), 240); // Friday: review day
  assert.equal(availableMinutes('2026-12-13', settings, { dayType: 'exam' }), 360);
  assert.equal(dayTypeOf('2026-12-13', settings, { dayType: 'light' }).name, 'يوم خفيف');
});

test('capacity levels switch above 80% and above 100%', () => {
  assert.equal(capacityLevel(240, 300), 'ok');
  assert.equal(capacityLevel(241, 300), 'high');
  assert.equal(capacityLevel(300, 300), 'high');
  assert.equal(capacityLevel(301, 300), 'over');
  assert.equal(capacityLevel(10, 0), 'over');
  assert.equal(capacityLevel(0, 0), 'ok');
});

test('capacityOf sums planned estimates and counts unestimated tasks', () => {
  const tasks = [
    { status: 'todo', estimateMin: 50 },
    { status: 'done', estimateMin: 25 },
    { status: 'dropped', estimateMin: 90 },
    { status: 'skipped', estimateMin: 10 },
    { status: 'todo', estimateMin: null },
  ];
  const result = capacityOf(tasks, 60);
  assert.equal(result.planned, 75);
  assert.equal(result.level, 'over');
  assert.equal(result.overBy, 15);
  assert.equal(result.unestimated, 1);
  assert.equal(capacityOf([], 0).ratio, 0);
});
