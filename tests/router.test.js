// Navigation decisions of the hash router (pure functions, no DOM needed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHash, planOpen, planTabSwitch, planUp, toHash } from '../js/router.js';

const route = (name) => ({ name, param: null });

test('parseHash accepts known routes only', () => {
  assert.deepEqual(parseHash('#/week'), { name: 'week', param: null });
  assert.deepEqual(parseHash('#/settings'), { name: 'settings', param: null });
  assert.deepEqual(parseHash('#/notes/%D9%85'), { name: 'notes', param: 'م' });
  const invalid = ['', '#', '#/', '#week', '#/nope', '#/constructor', '#/Week', '#/notes/a/b', '#/notes/%E0%A4%A'];
  for (const hash of invalid) assert.equal(parseHash(hash), null, hash);
});

test('toHash encodes the parameter', () => {
  assert.equal(toHash('week'), '#/week');
  assert.equal(toHash('notes', 'a b'), '#/notes/a%20b');
});

test('leaving Today pushes one entry, then other tabs replace it', () => {
  assert.deepEqual(planTabSwitch(route('today'), null, 'week'),
    { type: 'push', name: 'week', state: { fromStart: true, depth: 0 } });
  assert.deepEqual(planTabSwitch(route('week'), { fromStart: true, depth: 0 }, 'english'),
    { type: 'replace', name: 'english', state: { fromStart: true, depth: 0 } });
});

test('Today goes back when it sits below, otherwise it replaces', () => {
  assert.deepEqual(planTabSwitch(route('english'), { fromStart: true, depth: 0 }, 'today'), { type: 'back' });
  assert.deepEqual(planTabSwitch(route('english'), { fromStart: false, depth: 0 }, 'today'),
    { type: 'replace', name: 'today', state: { fromStart: false, depth: 0 } });
});

test('tapping the current tab does nothing', () => {
  assert.deepEqual(planTabSwitch(route('week'), { fromStart: true, depth: 0 }, 'week'), { type: 'none' });
});

test('switching tabs from a sub-page pops the sub-pages first', () => {
  assert.deepEqual(planTabSwitch(route('settings'), { fromStart: true, depth: 1 }, 'week'),
    { type: 'go', delta: -1, then: 'week' });
});

test('opening a sub-page pushes one level deeper', () => {
  assert.deepEqual(planOpen({ fromStart: true, depth: 0 }, 'settings'),
    { type: 'push', name: 'settings', param: null, state: { fromStart: true, depth: 1 } });
  assert.deepEqual(planOpen(null, 'settings').state, { fromStart: false, depth: 1 });
});

test('the header back button pops, or goes up to the parent tab', () => {
  assert.deepEqual(planUp(route('settings'), { fromStart: true, depth: 1 }), { type: 'back' });
  assert.deepEqual(planUp(route('settings'), null),
    { type: 'replace', name: 'more', state: { fromStart: false, depth: 0 } });
});
