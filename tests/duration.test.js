import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  durationFields, ESTIMATE_PRESETS, joinMinutes, MAX_ESTIMATE_MIN, QUICK_ESTIMATE_PRESETS,
} from '../js/ui/duration.js';

test('hours and minutes become whole minutes', () => {
  assert.equal(joinMinutes('2', '30'), 150);
  assert.equal(joinMinutes('3', ''), 180);
  assert.equal(joinMinutes('', '45'), 45);
  assert.equal(joinMinutes('', '90'), 90); // minutes may pass 59
  assert.equal(joinMinutes('1.5', ''), 90);
  assert.equal(joinMinutes(' 1 ', '5'), 65);
});

test('nothing, zero or a bad value is no duration', () => {
  assert.equal(joinMinutes('', ''), null);
  assert.equal(joinMinutes('0', '0'), null);
  assert.equal(joinMinutes(null, undefined), null);
  assert.equal(joinMinutes('-1', '30'), null);
  assert.equal(joinMinutes('abc', '10'), null);
});

test('a duration is capped at the maximum', () => {
  assert.equal(joinMinutes('30', '', MAX_ESTIMATE_MIN), 24 * 60);
  assert.equal(joinMinutes('5', '', 240), 240);
  assert.equal(joinMinutes('3', '59', 240), 239);
});

test('the fields show hours and minutes, leaving a zero part empty', () => {
  assert.deepEqual(durationFields(150), { hours: '2', minutes: '30' });
  assert.deepEqual(durationFields(120), { hours: '2', minutes: '' });
  assert.deepEqual(durationFields(25), { hours: '', minutes: '25' });
  assert.deepEqual(durationFields(null), { hours: '', minutes: '' });
  assert.deepEqual(durationFields(0), { hours: '', minutes: '' });
  for (const minutes of [5, 59, 60, 61, 135, 1440]) {
    const fields = durationFields(minutes);
    assert.equal(joinMinutes(fields.hours, fields.minutes), minutes);
  }
});

test('estimate presets go past an hour and stay within the maximum', () => {
  for (const presets of [ESTIMATE_PRESETS, QUICK_ESTIMATE_PRESETS]) {
    assert.deepEqual(presets, [...presets].sort((a, b) => a - b));
    assert.ok(presets.some((minutes) => minutes >= 180), 'a long task has a preset');
    assert.ok(presets.every((minutes) => minutes > 0 && minutes <= MAX_ESTIMATE_MIN));
  }
});
