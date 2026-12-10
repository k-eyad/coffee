// Spaced repetition (SM-2-lite): scheduling, the daily queue and the new-card limit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AGAIN, EASY, GOOD, HARD, MAX_INTERVAL, MIN_EASE, START_EASE, newSrs, previewIntervals, reviewIntervals, schedule,
} from '../js/logic/srs.js';
import { advanceQueue, dueSummary, introducedOn, isMature, isNewCard, reviewQueue, vocabStats } from '../js/logic/queue.js';
import { addDays } from '../js/dates.js';

const D = '2026-12-10';

// Answers a card on consecutive due days: [[grade, expected interval], …].
function run(steps, start = D) {
  let srs = newSrs();
  let day = start;
  for (const [grade, interval] of steps) {
    srs = schedule(srs, grade, day);
    assert.equal(srs.intervalDays, interval, `grade ${grade} on ${day}`);
    assert.equal(srs.due, addDays(day, interval));
    day = srs.due;
  }
  return srs;
}

test('a new card: again and hard repeat today, good graduates to tomorrow, easy to 4 days', () => {
  const again = schedule(newSrs(), AGAIN, D);
  assert.deepEqual([again.due, again.intervalDays, again.reps, again.lapses, again.ease], [D, 0, 0, 0, START_EASE]);
  assert.equal(again.introduced, D);
  assert.equal(again.lastReviewed, D);
  const hard = schedule(newSrs(), HARD, D);
  assert.deepEqual([hard.due, hard.reps, hard.ease], [D, 0, START_EASE]);
  const good = schedule(newSrs(), GOOD, D);
  assert.deepEqual([good.due, good.intervalDays, good.reps], ['2026-12-11', 1, 1]);
  const easy = schedule(newSrs(), EASY, D);
  assert.deepEqual([easy.due, easy.intervalDays, easy.reps, easy.ease], ['2026-12-14', 4, 1, START_EASE]);
});

test('good answers grow the interval by the ease: 1, 3, 8, 20, 50 days', () => {
  const srs = run([[GOOD, 1], [GOOD, 3], [GOOD, 8], [GOOD, 20], [GOOD, 50]]);
  assert.equal(srs.reps, 5);
  assert.equal(srs.ease, START_EASE);
  assert.equal(srs.introduced, D);
});

test('hard and easy change the ease; hard < good < easy', () => {
  const learned = schedule(newSrs(), GOOD, D); // interval 1, ease 2.5
  const day = learned.due;
  const hard = schedule(learned, HARD, day);
  const good = schedule(learned, GOOD, day);
  const easy = schedule(learned, EASY, day);
  assert.deepEqual([hard.intervalDays, good.intervalDays, easy.intervalDays], [2, 3, 4]);
  assert.equal(hard.ease, 2.35);
  assert.equal(good.ease, 2.5);
  assert.equal(easy.ease, 2.65);
  const later = reviewIntervals(10, 2.5);
  assert.deepEqual(later, { hard: 12, good: 25, easy: 33 });
});

test('forgetting a learned card is a lapse: back to learning with a lower ease', () => {
  const learned = run([[GOOD, 1], [GOOD, 3], [GOOD, 8]]);
  const lapsed = schedule(learned, AGAIN, learned.due);
  assert.equal(lapsed.lapses, 1);
  assert.equal(lapsed.reps, 0);
  assert.equal(lapsed.intervalDays, 0);
  assert.equal(lapsed.due, learned.due); // shown again the same day
  assert.equal(lapsed.ease, 2.3);
  const relearned = schedule(lapsed, GOOD, lapsed.due);
  assert.equal(relearned.intervalDays, 1);
  assert.equal(relearned.reps, 1);
  assert.equal(relearned.lapses, 1);
  assert.equal(relearned.introduced, D); // the first day stays
});

test('the ease never drops below 1.3 and intervals stop at a year', () => {
  let srs = { ...newSrs(), introduced: D, reps: 3, intervalDays: 10, ease: 1.4, due: D };
  srs = schedule(srs, AGAIN, D);
  assert.equal(srs.ease, MIN_EASE);
  srs = schedule({ ...srs, reps: 2, intervalDays: 5 }, HARD, D);
  assert.equal(srs.ease, MIN_EASE);
  const long = schedule({ ...newSrs(), introduced: D, reps: 9, intervalDays: 300, ease: 2.5 }, EASY, D);
  assert.equal(long.intervalDays, MAX_INTERVAL);
  // Even at the lowest ease every pass moves forward by at least a day.
  const slow = schedule({ ...newSrs(), introduced: D, reps: 1, intervalDays: 1, ease: MIN_EASE }, GOOD, D);
  assert.ok(slow.intervalDays >= 2);
});

test('unknown grades are refused and the input is not changed', () => {
  const srs = newSrs();
  assert.throws(() => schedule(srs, 4, D), RangeError);
  assert.throws(() => schedule(srs, 'good', D), RangeError);
  schedule(srs, GOOD, D);
  assert.deepEqual(srs, newSrs());
});

test('the buttons preview the next interval', () => {
  assert.deepEqual(previewIntervals(newSrs()), { [AGAIN]: 0, [HARD]: 0, [GOOD]: 1, [EASY]: 4 });
  const learned = schedule(newSrs(), GOOD, D);
  assert.deepEqual(previewIntervals(learned), { [AGAIN]: 0, [HARD]: 2, [GOOD]: 3, [EASY]: 4 });
  // The preview matches what answering really does.
  for (const grade of [HARD, GOOD, EASY]) {
    assert.equal(schedule(learned, grade, learned.due).intervalDays, previewIntervals(learned)[grade]);
  }
});

const card = (id, srs = {}, fields = {}) => ({
  id, createdAt: `2026-12-0${id.length}T10:00:00.000Z`, deletedAt: null, suspended: false,
  srs: { ...newSrs(), ...srs }, ...fields,
});

test('the queue: due cards first (most overdue first), then new cards up to the daily limit', () => {
  const cards = [
    card('n1'), card('n22'), card('n333'),
    card('late', { introduced: '2026-12-01', reps: 2, due: '2026-12-05' }),
    card('due', { introduced: '2026-12-01', reps: 1, due: D }),
    card('later', { introduced: '2026-12-01', reps: 1, due: '2026-12-11' }),
    card('off', { introduced: '2026-12-01', reps: 1, due: D }, { suspended: true }),
    card('gone', { introduced: '2026-12-01', reps: 1, due: D }, { deletedAt: 'x' }),
    card('gone-new', {}, { deletedAt: 'x' }),
  ];
  assert.deepEqual(reviewQueue(cards, D, 10).map((c) => c.id), ['late', 'due', 'n1', 'n22', 'n333']);
  assert.deepEqual(reviewQueue(cards, D, 2).map((c) => c.id), ['late', 'due', 'n1', 'n22']);
  assert.deepEqual(reviewQueue(cards, D, 0).map((c) => c.id), ['late', 'due']);
  assert.deepEqual(dueSummary(cards, D, 2), { total: 4, review: 2, fresh: 2 });
});

test('new cards answered today use up the daily limit, also after a restart', () => {
  const cards = [
    card('a', { introduced: D, reps: 0, due: D }), // answered «من جديد» today: still due today
    card('bb', { introduced: D, reps: 1, due: '2026-12-11' }),
    card('ccc'), card('dddd'), card('eeeee'),
  ];
  assert.equal(introducedOn(cards, D), 2);
  assert.deepEqual(reviewQueue(cards, D, 3).map((c) => c.id), ['a', 'ccc']);
  // Tomorrow the limit starts again.
  const tomorrow = '2026-12-11';
  assert.deepEqual(reviewQueue(cards, tomorrow, 3).map((c) => c.id), ['a', 'bb', 'ccc', 'dddd', 'eeeee']);
});

test('the review session keeps its order and sends repeats to the end', () => {
  assert.deepEqual(advanceQueue(['a', 'b', 'c'], 'a', false), ['b', 'c']);
  assert.deepEqual(advanceQueue(['a', 'b', 'c'], 'a', true), ['b', 'c', 'a']);
  assert.deepEqual(advanceQueue(['a'], 'a', true), ['a']);
  assert.deepEqual(advanceQueue(['a', 'b'], 'x', false), ['a', 'b']);
});

test('six simulated weeks: answering every due card keeps the queue moving', () => {
  let cards = Array.from({ length: 20 }, (_, i) => card(`c${String(i).padStart(2, '0')}`));
  let day = D;
  const seen = new Set();
  for (let i = 0; i < 42; i += 1) {
    let queue = reviewQueue(cards, day, 5).map((c) => c.id);
    let guard = 0;
    while (queue.length && guard++ < 200) {
      const id = queue[0];
      const current = cards.find((c) => c.id === id);
      // A word answered «من جديد» the first time it is seen, «جيد» afterwards.
      const grade = seen.has(id) ? GOOD : AGAIN;
      seen.add(id);
      const srs = schedule(current.srs, grade, day);
      cards = cards.map((c) => (c.id === id ? { ...c, srs } : c));
      queue = advanceQueue(queue, id, srs.due === day);
    }
    assert.equal(reviewQueue(cards, day, 5).length, 0, `nothing left on ${day}`);
    assert.ok(introducedOn(cards, day) <= 5, 'no more than 5 new cards a day');
    day = addDays(day, 1);
  }
  assert.ok(cards.every((c) => !isNewCard(c)), 'all 20 cards introduced within 4 days');
  assert.ok(cards.every((c) => c.srs.lapses === 0), 'failing a card while learning is not a lapse');
  assert.ok(cards.every(isMature), 'after six weeks every card is reviewed 3 weeks apart or more');
  assert.deepEqual(vocabStats(cards).fresh, 0);
});

test('vocabulary stats count live cards only', () => {
  const cards = [
    card('new'),
    card('young', { introduced: D, reps: 1, intervalDays: 3, due: D }),
    card('old', { introduced: D, reps: 5, intervalDays: 40, due: D }),
    card('off', { introduced: D, reps: 5, intervalDays: 40, due: D }, { suspended: true }),
    card('gone', {}, { deletedAt: 'x' }),
  ];
  assert.deepEqual(vocabStats(cards), { total: 4, fresh: 1, mature: 2, suspended: 1 });
});
