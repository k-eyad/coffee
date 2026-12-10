import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COURSE_COLORS, ectsTotal, newCourse, nextCourseColor, planRecall } from '../js/logic/courses.js';

const course = (fields) => newCourse({ name: 'هياكل البيانات', lectureDays: [2, 0], ...fields }, {
  id: 'c1', now: 'x', semesterId: 's',
});
const TITLE = 'استرجاع: هياكل البيانات (10 د)';

test('planRecall creates, updates and stops the recall recurrence', () => {
  const create = planRecall(course(), null, TITLE);
  assert.equal(create.type, 'create');
  assert.deepEqual(create.fields.rule, { type: 'weekdays', days: [0, 2] });
  assert.equal(create.fields.estimateMin, 10);
  assert.equal(create.fields.kind, 'recall');
  const existing = { ...create.fields, active: true };
  assert.deepEqual(planRecall(course(), existing, TITLE), { type: 'none' });
  assert.equal(planRecall(course({ lectureDays: [1] }), existing, TITLE).type, 'update');
  assert.equal(planRecall(course(), existing, 'استرجاع: اسم جديد (10 د)').type, 'update');
  assert.equal(planRecall(course(), { ...existing, active: false }, TITLE).type, 'update');
  assert.deepEqual(planRecall(course({ lectureDays: [] }), existing, TITLE), { type: 'stop' });
  assert.deepEqual(planRecall(course({ active: false }), existing, TITLE), { type: 'stop' });
  assert.deepEqual(planRecall({ ...course(), deletedAt: 'x' }, existing, TITLE), { type: 'stop' });
  assert.deepEqual(planRecall(course({ lectureDays: [] }), null, TITLE), { type: 'none' });
});

test('ectsTotal counts active, live courses', () => {
  const courses = [course({ ects: 6 }), course({ ects: 4, active: false }), { ...course({ ects: 5 }), deletedAt: 'x' }, course({ ects: 7 })];
  assert.equal(ectsTotal(courses), 13);
});

test('nextCourseColor picks an unused palette color', () => {
  assert.equal(nextCourseColor([]), COURSE_COLORS[0]);
  assert.equal(nextCourseColor([course({ color: COURSE_COLORS[0] })]), COURSE_COLORS[1]);
});
