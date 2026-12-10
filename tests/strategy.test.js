// Tracks (one active), the strategy lock and the parking lot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activationChanges, activeTrack, newTrack, nextTrackTask } from '../js/logic/tracks.js';
import { canPromote, groupByReview, isLocked, isValidOverride, newIdea, reviewDateFor } from '../js/logic/strategy.js';
import { newTask } from '../js/logic/tasks.js';

test('only one track is active: activating one pauses the current one', () => {
  const tracks = [
    newTrack({ name: 'A', status: 'active', startedAt: 'old' }, { id: 'a', now: 'x' }),
    newTrack({ name: 'B' }, { id: 'b', now: 'x' }),
    newTrack({ name: 'C', status: 'done' }, { id: 'c', now: 'x' }),
  ];
  assert.equal(activeTrack(tracks).id, 'a');
  const changes = activationChanges(tracks, 'b', 'NOW');
  assert.deepEqual(changes.map((track) => [track.id, track.status]), [['a', 'paused'], ['b', 'active']]);
  assert.equal(changes.find((track) => track.id === 'b').startedAt, 'NOW');
  assert.deepEqual(activationChanges(tracks, 'a', 'NOW'), []);
});

test('the next task of a track: dated first, then the week, then the inbox', () => {
  const task = (id, fields, createdAt = '2026-12-01T00:00:00Z') => newTask({ trackId: 'tr', ...fields }, { id, now: createdAt });
  const tasks = [
    task('inbox', {}),
    task('week', { weekKey: '2026-12-05' }),
    task('later', { date: '2026-12-12' }),
    task('soon', { date: '2026-12-09' }),
    task('done', { date: '2026-12-01', status: 'done' }),
    task('other', { date: '2026-12-01', trackId: 'x' }),
  ];
  assert.equal(nextTrackTask(tasks, 'tr').id, 'soon');
  assert.equal(nextTrackTask(tasks.filter((t) => !t.date || t.status === 'done'), 'tr').id, 'week');
  const inbox = [task('second', {}, '2026-12-02T00:00:00Z'), task('first', {}, '2026-12-01T00:00:00Z')];
  assert.equal(nextTrackTask(inbox, 'tr').id, 'first');
  assert.equal(nextTrackTask([], 'tr'), null);
});

test('the strategy lock and override reasons', () => {
  assert.equal(isLocked('2027-02-26', '2026-12-10'), true);
  assert.equal(isLocked('2027-02-26', '2027-02-26'), false);
  assert.equal(isLocked(null, '2026-12-10'), false);
  assert.equal(isValidOverride('  قصير  '), false);
  assert.equal(isValidOverride('فرصة تدريب لا تتكرر'), true);
  assert.equal(reviewDateFor('2027-02-26', '2026-12-10'), '2027-02-26');
  assert.equal(reviewDateFor('2026-11-27', '2026-12-10'), '2026-12-10');
});

test('parked ideas wait for their review date and group by it', () => {
  const idea = (id, reviewAfter, createdAt, fields = {}) => newIdea({ title: id, ...fields }, { id, now: createdAt, reviewAfter });
  assert.equal(canPromote(idea('a', '2027-02-26', 'x'), '2026-12-10'), false);
  assert.equal(canPromote(idea('a', '2027-02-26', 'x'), '2027-02-26'), true);
  const groups = groupByReview([
    idea('late', '2027-05-28', '2026-12-01'),
    idea('old', '2027-02-26', '2026-12-01'),
    idea('new', '2027-02-26', '2026-12-09'),
    idea('gone', '2027-02-26', '2026-12-05', { status: 'discarded' }),
  ]);
  assert.deepEqual(groups.map((group) => [group.reviewAfter, group.items.map((item) => item.id)]), [
    ['2027-02-26', ['new', 'old']],
    ['2027-05-28', ['late']],
  ]);
});
