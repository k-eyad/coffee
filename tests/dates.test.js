import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, dayKey, diffDays, isDayKey, isQuarterlyReviewDay, lastFridayOfMonth, nextQuarterlyReview,
  startOfWeek, weekDays, weekday,
} from '../js/dates.js';

test('dayKey keeps the small hours on the previous day', () => {
  assert.equal(dayKey(new Date(2026, 11, 10, 3, 59)), '2026-12-09');
  assert.equal(dayKey(new Date(2026, 11, 10, 4, 0)), '2026-12-10');
  assert.equal(dayKey(new Date(2026, 11, 10, 23, 59)), '2026-12-10');
  assert.equal(dayKey(new Date(2027, 0, 1, 1, 30)), '2026-12-31'); // across the year
  assert.equal(dayKey(new Date(2027, 2, 1, 2, 0)), '2027-02-28'); // across the month
  assert.equal(dayKey(new Date(2027, 0, 1, 1, 30), 0), '2027-01-01'); // dayStartHour 0
});

test('addDays and diffDays cross month, year and leap-day boundaries', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-03-01', -1), '2027-02-28');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
  assert.equal(diffDays('2026-12-25', '2027-01-08'), 14);
  assert.equal(diffDays('2027-01-08', '2026-12-25'), -14);
});

test('weekday and isDayKey', () => {
  assert.equal(weekday('2026-12-10'), 4); // Thursday
  assert.equal(weekday('2026-12-12'), 6); // Saturday
  assert.ok(isDayKey('2028-02-29'));
  for (const bad of ['2027-02-29', '2026-13-01', '2026-1-1', '', null]) assert.equal(isDayKey(bad), false, String(bad));
});

test('weeks start on Saturday', () => {
  for (const day of ['2026-12-05', '2026-12-06', '2026-12-10', '2026-12-11']) {
    assert.equal(startOfWeek(day), '2026-12-05', day);
  }
  assert.equal(startOfWeek('2026-12-12'), '2026-12-12');
  assert.equal(startOfWeek('2027-01-01'), '2026-12-26'); // across the year
  assert.deepEqual(weekDays('2026-12-26'), [
    '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01',
  ]);
});

test('last Friday of the month and the quarterly reviews', () => {
  assert.equal(lastFridayOfMonth(2027, 2), '2027-02-26');
  assert.equal(lastFridayOfMonth(2026, 11), '2026-11-27');
  assert.equal(lastFridayOfMonth(2027, 4), '2027-04-30'); // the last day itself is a Friday
  assert.equal(lastFridayOfMonth(2026, 12), '2026-12-25');
  assert.equal(nextQuarterlyReview('2026-12-10'), '2027-02-26');
  assert.equal(nextQuarterlyReview('2027-02-26'), '2027-02-26');
  assert.equal(nextQuarterlyReview('2027-02-27'), '2027-05-28');
  assert.ok(isQuarterlyReviewDay('2027-02-26'));
  assert.equal(isQuarterlyReviewDay('2027-04-30'), false); // April is not a review month
});
