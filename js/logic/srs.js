import { addDays } from '../dates.js';

// Spaced repetition for vocabulary: SM-2-lite (SPEC §6.4), counted in logical days (04:00 start).
// Why SM-2 and not Leitner boxes: the four answers (again / hard / good / easy) map onto it, every
// card keeps its own ease (hard words come back sooner, easy ones drift away), and it behaves like
// Anki, where the cards can be exported. Leitner only knows right or wrong.
//
// Rules (the same as Anki's defaults, without sub-day learning steps):
// - A card in learning (new, or forgotten again) is shown again today after «من جديد» or «صعب»;
//   «جيد» graduates it to tomorrow, «سهل» to 4 days. Its ease does not change while learning.
// - A card in review grows: hard ×1.2, good ×ease, easy ×ease×1.3; each answer is at least one day
//   longer than the one before it, and no interval goes past a year. Hard lowers the ease by 0.15,
//   easy raises it by 0.15.
// - «من جديد» on a card in review is a lapse: back to learning, ease −0.2 (never below 1.3).

export const AGAIN = 0;
export const HARD = 1;
export const GOOD = 2;
export const EASY = 3;
export const GRADES = [AGAIN, HARD, GOOD, EASY];

export const START_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MAX_INTERVAL = 365;
export const EASY_FIRST_INTERVAL = 4;

// due: the day key of the next review (null while the card is new); introduced: the day it was
// first answered (null = new); lastReviewed: the day of the last answer.
export function newSrs() {
  return { due: null, intervalDays: 0, ease: START_EASE, reps: 0, lapses: 0, lastReviewed: null, introduced: null };
}

const round2 = (n) => Math.round(n * 100) / 100;
const lowerEase = (ease, by) => Math.max(MIN_EASE, round2(ease - by));

export const isLearning = (srs) => (srs.reps ?? 0) === 0;

// Next intervals of a card in review. hard < good < easy, each at least a day longer than before.
export function reviewIntervals(intervalDays, ease) {
  const previous = Math.max(1, intervalDays);
  const hard = Math.max(previous + 1, Math.round(previous * 1.2));
  const good = Math.max(hard + 1, Math.round(previous * ease));
  const easy = Math.max(good + 1, Math.round(previous * ease * 1.3));
  return { hard: Math.min(hard, MAX_INTERVAL), good: Math.min(good, MAX_INTERVAL), easy: Math.min(easy, MAX_INTERVAL) };
}

// The card's srs after answering `grade` on `today` (a day key). Pure: returns a new object.
export function schedule(srs, grade, today) {
  if (!GRADES.includes(grade)) throw new RangeError(`Unknown grade: ${grade}`);
  const card = { ...newSrs(), ...srs };
  const base = { ...card, lastReviewed: today, introduced: card.introduced ?? today };
  const learning = isLearning(card);

  if (grade === AGAIN) {
    return {
      ...base,
      reps: 0,
      intervalDays: 0,
      due: today,
      lapses: card.lapses + (learning ? 0 : 1),
      ease: learning ? card.ease : lowerEase(card.ease, 0.2),
    };
  }
  if (learning) {
    if (grade === HARD) return { ...base, intervalDays: 0, due: today };
    const interval = grade === EASY ? EASY_FIRST_INTERVAL : 1;
    return { ...base, reps: 1, intervalDays: interval, due: addDays(today, interval) };
  }
  const next = reviewIntervals(card.intervalDays, card.ease);
  const interval = grade === HARD ? next.hard : grade === GOOD ? next.good : next.easy;
  let { ease } = card;
  if (grade === HARD) ease = lowerEase(ease, 0.15);
  if (grade === EASY) ease = round2(ease + 0.15);
  return { ...base, reps: card.reps + 1, intervalDays: interval, ease, due: addDays(today, interval) };
}

// Days until the card comes back for each answer (0 = again today), shown under the buttons.
export function previewIntervals(srs) {
  const card = { ...newSrs(), ...srs };
  if (isLearning(card)) return { [AGAIN]: 0, [HARD]: 0, [GOOD]: 1, [EASY]: EASY_FIRST_INTERVAL };
  const next = reviewIntervals(card.intervalDays, card.ease);
  return { [AGAIN]: 0, [HARD]: next.hard, [GOOD]: next.good, [EASY]: next.easy };
}
