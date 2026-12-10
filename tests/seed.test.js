import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSettings, seedRecords } from '../js/models/seed.js';
import { ectsTotal } from '../js/logic/courses.js';

test('default settings follow the spec', () => {
  const settings = defaultSettings('2026-12-10');
  assert.equal(settings.weekStart, 6);
  assert.equal(settings.dayStartHour, 4);
  assert.equal(settings.top3Limit, 3);
  assert.equal(settings.strategyLockUntil, '2027-02-26');
  assert.deepEqual(settings.weekdayTypes, { 0: 'uni', 1: 'uni', 2: 'uni', 3: 'uni', 4: 'uni', 5: 'review', 6: 'long' });
  assert.deepEqual(settings.dayTypes.map((type) => type.minutes), [300, 420, 240, 90, 360]);
});

test('the suggested setup: areas, budgets, courses, tracks and milestones', () => {
  let n = 0;
  const seed = seedRecords({ now: 'x', uuid: () => `id-${++n}` });
  const area = (key) => seed.areas.find((item) => item.key === key);
  assert.equal(seed.areas.length, 6);
  assert.deepEqual(area('english').budgets, { semester: 210, exam: 60, midyear: 300, summer: 420, warning: 120 });
  assert.deepEqual(area('tech').budgets, { semester: 300, exam: 0, midyear: 840, summer: 900, warning: 150 });
  assert.equal(area('university').budgets.semester, null);
  assert.equal(area('paid').isCap, true);
  // Extra work per mode = English + Tech + Projects (SPEC §8): 10, 1, 22, 27 and 5 hours.
  const extraHours = (mode) => ['english', 'tech', 'projects'].reduce((sum, key) => sum + area(key).budgets[mode], 0) / 60;
  assert.deepEqual(['semester', 'exam', 'midyear', 'summer', 'warning'].map(extraHours), [10, 1, 22, 27, 5]);
  assert.equal(seed.courses.length, 6);
  assert.equal(ectsTotal(seed.courses), 30);
  assert.ok(seed.courses.every((course) => course.lectureDays.length === 0));
  assert.deepEqual(seed.tracks.filter((track) => track.status === 'active').map((track) => track.name), ['CS50P — Python']);
  assert.deepEqual(seed.milestones.map((milestone) => milestone.targetDate), ['2027-08-31', '2028-08-31', '2030-12-31']);
  const ids = [...seed.areas, ...seed.courses, ...seed.tracks, ...seed.milestones].map((record) => record.id);
  assert.equal(new Set(ids).size, ids.length);
});
