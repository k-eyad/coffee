import { uuid, nowIso } from '../ids.js';
import { write } from '../db.js';
import { getState, setState, upsert } from '../store.js';
import { manualTimes, sessionDay } from '../logic/focus.js';
import { schedule } from '../logic/srs.js';
import { doneField, englishDayFor, isFullRoutine, newEnglishDay } from '../logic/routine.js';
import { countWords, englishMinutesOn, newVocab, newWriting } from '../logic/english.js';
import { areaByKey } from './areas.js';
import { createSession } from './sessions.js';
import { save, softDelete, touch } from './repo.js';

// English data: vocabulary and its reviews, the daily routine checkboxes, writing and writeups,
// placement tests and milestones. vocab and englishDays load at startup (Today shows them);
// writing and englishTests load with the English screens (models/load.js ensureStores).

export const ENGLISH_STORES = ['writing', 'englishTests'];

export const englishAreaId = () => areaByKey('english')?.id ?? null;

const clean = (fields) => Object.fromEntries(Object.entries(fields)
  .map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]));

// ---------- vocabulary ----------

export const findVocab = (id) => getState().vocab.find((card) => card.id === id) ?? null;

export async function addVocab(fields) {
  const card = newVocab(clean(fields), { id: uuid(), now: nowIso() });
  await save('vocab', card);
  return card;
}

export async function updateVocab(card, patch) {
  const next = touch(card, clean(patch));
  await save('vocab', next);
  return next;
}

export const deleteVocab = (card) => save('vocab', softDelete(card));

export const restoreVocab = (snapshot) => save('vocab', touch(snapshot));

// One answer: the card's next review and a review record, in one transaction. vocabReviews is a log
// that is written but not kept in memory.
export async function reviewVocab(card, grade) {
  const { today } = getState();
  const now = nowIso();
  const next = touch(card, { srs: schedule(card.srs, grade, today) });
  const review = { id: uuid(), createdAt: now, updatedAt: now, deletedAt: null, vocabId: card.id, at: now, day: today, grade };
  await write([{ store: 'vocab', put: next }, { store: 'vocabReviews', put: review }]);
  setState({ vocab: upsert(getState().vocab, next) });
  return { before: card, after: next, review };
}

// Undo the last answer: the card's earlier schedule comes back (an edit made since is kept) and
// the review record is deleted.
export async function undoReview({ before, review }) {
  const card = touch(findVocab(before.id) ?? before, { srs: before.srs });
  await write([{ store: 'vocab', put: card }, { store: 'vocabReviews', put: softDelete(review) }]);
  setState({ vocab: upsert(getState().vocab, card) });
}

// ---------- the routine ----------

async function writePart(day, part, done, extra) {
  const state = getState();
  const existing = englishDayFor(state.englishDays, day);
  const minutes = englishMinutesOn(state.sessions, day, state.settings.dayStartHour, englishAreaId());
  const patch = { [doneField(part)]: done, minutes, ...extra };
  const record = existing ? touch(existing, patch) : { ...newEnglishDay(day, { id: uuid(), now: nowIso() }), ...patch };
  await save('englishDays', record);
  return record;
}

// Writes run one after another, so a quick double tap never creates two records for one day.
let dayWrites = Promise.resolve();

export function setPartDone(day, part, done, extra = {}) {
  const run = dayWrites.then(() => writePart(day, part, done, extra));
  dayWrites = run.catch(() => {});
  return run;
}

// A saved routine session ticks its part for the day it belongs to. Returns true when that
// completed the day's whole routine.
export async function markSessionPart(session) {
  if (!session?.englishPart) return false;
  const { settings, englishDays } = getState();
  const day = sessionDay(session, settings.dayStartHour);
  const wasFull = isFullRoutine(englishDayFor(englishDays, day));
  const extra = session.englishPart === 'shadowing' && session.source ? { shadowingSource: session.source } : {};
  const record = await setPartDone(day, session.englishPart, true, extra);
  return !wasFull && isFullRoutine(record);
}

// Shadowing done without the timer.
export async function logShadowing({ day, minutes, source, note }) {
  const { settings } = getState();
  const session = await createSession({
    areaId: englishAreaId(),
    studyType: 'english',
    englishPart: 'shadowing',
    source: source?.trim() || null,
    note: note?.trim() ?? '',
    plannedMin: minutes,
    actualMin: minutes,
    manual: true,
    status: 'done',
    ...manualTimes(day, minutes, new Date(), settings.dayStartHour),
  });
  return { session, completed: await markSessionPart(session) };
}

// ---------- writing ----------

// The day's writing is created with its first word (an empty editor saves nothing).
export async function saveDailyWriting(existing, { date, prompt, text, selfCheck }) {
  const fields = { prompt, text, wordCount: countWords(text), ...(selfCheck ? { selfCheck } : {}) };
  const record = existing ? touch(existing, fields) : newWriting({ date, ...fields }, { id: uuid(), now: nowIso() });
  await save('writing', record);
  return record;
}

export async function saveWriteup(existing, { title, url, date }) {
  const fields = clean({ title, url, date });
  const record = existing ? touch(existing, fields) : newWriting({ kind: 'writeup', ...fields }, { id: uuid(), now: nowIso() });
  await save('writing', record);
  return record;
}

export const deleteWriting = (record) => save('writing', softDelete(record));

export const restoreWriting = (snapshot) => save('writing', touch(snapshot));

// ---------- placement tests and milestones ----------

export async function saveTest(existing, { date, testName, result }) {
  const now = nowIso();
  const fields = clean({ date, testName, result });
  const record = existing ? touch(existing, fields) : { id: uuid(), createdAt: now, updatedAt: now, deletedAt: null, ...fields };
  await save('englishTests', record);
  return record;
}

export const deleteTest = (record) => save('englishTests', softDelete(record));

export const restoreTest = (snapshot) => save('englishTests', touch(snapshot));

export async function saveMilestone(existing, { title, targetDate, done }) {
  const now = nowIso();
  const doneAt = done ? existing?.doneAt ?? now : null;
  const fields = { title: title.trim(), targetDate, done: Boolean(done), doneAt };
  const record = existing ? touch(existing, fields) : { id: uuid(), createdAt: now, updatedAt: now, deletedAt: null, ...fields };
  await save('milestones', record);
  return record;
}

export const deleteMilestone = (record) => save('milestones', softDelete(record));

export const restoreMilestone = (snapshot) => save('milestones', touch(snapshot));
