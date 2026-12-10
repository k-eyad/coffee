import { addDays } from '../dates.js';

// The daily English routine (SPEC §6.4): vocabulary, shadowing, writing. One englishDays record per
// day holds the three checkboxes; the minutes live in sessions. Small on purpose: Today uses it.

export const PARTS = ['vocab', 'shadowing', 'writing'];
export const DEFAULT_ROUTINE = { vocabMin: 10, shadowingMin: 15, writingMin: 5 };

const MINUTES_KEY = { vocab: 'vocabMin', shadowing: 'shadowingMin', writing: 'writingMin' };
const DONE_KEY = { vocab: 'vocabDone', shadowing: 'shadowingDone', writing: 'writingDone' };

export const isPart = (value) => PARTS.includes(value);

export function partMinutes(settings, part) {
  const value = settings?.englishRoutine?.[MINUTES_KEY[part]];
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_ROUTINE[MINUTES_KEY[part]];
}

export const routineMinutes = (settings) => PARTS.reduce((sum, part) => sum + partMinutes(settings, part), 0);

export const doneField = (part) => DONE_KEY[part];

export function newEnglishDay(date, { id, now }) {
  return {
    id,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    date,
    vocabDone: false,
    shadowingDone: false,
    writingDone: false,
    minutes: 0,
    shadowingSource: null,
  };
}

export const englishDayFor = (days, date) => (days ?? []).find((day) => !day.deletedAt && day.date === date) ?? null;

export const isPartDone = (day, part) => Boolean(day?.[DONE_KEY[part]]);

export const doneCount = (day) => PARTS.filter((part) => isPartDone(day, part)).length;

export const isFullRoutine = (day) => doneCount(day) === PARTS.length;

// Distinct days among the last n (today included) with the whole routine done.
export function fullRoutineDays(days, today, n) {
  const from = addDays(today, -(n - 1));
  const dates = (days ?? [])
    .filter((day) => !day.deletedAt && day.date >= from && day.date <= today && isFullRoutine(day))
    .map((day) => day.date);
  return new Set(dates).size;
}
