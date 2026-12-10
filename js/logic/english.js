import { diffDays } from '../dates.js';
import { isCounted, sessionDay } from './focus.js';
import { newSrs } from './srs.js';

// English screen logic (SPEC §6.4): vocabulary records and search, English minutes, the shadowing
// log, writing (word count, copy for correction, writeups), milestones and placement tests.
// The routine checkboxes are in routine.js, the review queue in queue.js, scheduling in srs.js.

export const DEFAULT_WRITEUP_TARGET = 10;
export const SELF_CHECKS = ['capitals', 'tense', 'articles', 'punctuation'];
export const VOCAB_TAGS = ['tech', 'academic', 'general'];

// Exact text from the spec; «انسخ للتصحيح مع Claude» copies it with the writing.
export const CORRECTION_INSTRUCTION = 'Correct my English. List each mistake, explain it briefly in Arabic, '
  + 'then give my text corrected and 3 more natural phrases I can reuse.';

// A vocabulary card: the English term, its Arabic meaning, an example sentence, where it was met and
// tags (tech, academic, general). srs holds its review schedule.
export function newVocab(fields, { id, now }) {
  return {
    id,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    term: '',
    meaningAr: '',
    example: '',
    source: '',
    tags: [],
    srs: newSrs(),
    suspended: false,
    ...fields,
  };
}

const normalizeTerm = (term) => term.trim().toLowerCase().replace(/\s+/g, ' ');

export const findDuplicate = (cards, term, exceptId = null) => (cards ?? [])
  .find((card) => !card.deletedAt && card.id !== exceptId && normalizeTerm(card.term) === normalizeTerm(term)) ?? null;

// Search in the term, the meaning, the example, the source and the tags (case-insensitive, every
// word must match). Newest first.
export function searchVocab(cards, query) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const live = (cards ?? []).filter((card) => !card.deletedAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!words.length) return live;
  return live.filter((card) => {
    const text = [card.term, card.meaningAr, card.example, card.source, ...(card.tags ?? [])].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

// English study: a routine part, the English study type, or the English area.
export function isEnglishSession(session, englishAreaId = null) {
  if (!isCounted(session)) return false;
  return Boolean(session.englishPart) || session.studyType === 'english' || (englishAreaId !== null && session.areaId === englishAreaId);
}

export function englishMinutesOn(sessions, day, dayStartHour, englishAreaId = null) {
  return sessions
    .filter((session) => isEnglishSession(session, englishAreaId) && sessionDay(session, dayStartHour) === day)
    .reduce((sum, session) => sum + session.actualMin, 0);
}

// The shadowing log: counted shadowing sessions (source, minutes, note), newest first.
export function shadowingLog(sessions) {
  return sessions
    .filter((session) => isCounted(session) && session.englishPart === 'shadowing')
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

// Recent distinct values, newest first (sources to pick again).
export function recentValues(values, limit = 6) {
  const seen = new Set();
  const out = [];
  for (const value of values) {
    const text = (value ?? '').trim();
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= limit) break;
  }
  return out;
}

// Only http(s) links become links; anything else stays plain text.
export const isUrl = (text) => /^https?:\/\/\S+$/i.test((text ?? '').trim());

// Words in a text: runs of letters or digits, with inner apostrophes and hyphens (don't, well-known).
export function countWords(text) {
  return (String(text ?? '').match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []).length;
}

// What «انسخ للتصحيح مع Claude» copies: the instruction, the topic and the text.
export function correctionText(text, prompt = '') {
  const parts = [CORRECTION_INSTRUCTION];
  if (prompt.trim()) parts.push(`Topic: ${prompt.trim()}`);
  parts.push(`My text:\n${text.trim()}`);
  return parts.join('\n\n');
}

// Writing records: kind 'daily' (one per day, the 5-minute writing) or 'writeup' (a technical
// writeup in English: title, link, date).
export function newWriting(fields, { id, now }) {
  return {
    id,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    kind: 'daily',
    date: null,
    prompt: '',
    text: '',
    wordCount: 0,
    selfCheck: {},
    title: '',
    url: '',
    ...fields,
  };
}

export const isDaily = (record) => !record.deletedAt && (record.kind ?? 'daily') === 'daily';

export const dailyWritingFor = (writing, date) => (writing ?? [])
  .filter((record) => isDaily(record) && record.date === date)
  .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;

// Earlier daily writings that have text, newest first.
export const pastWritings = (writing, today) => (writing ?? [])
  .filter((record) => isDaily(record) && record.date < today && record.text.trim())
  .sort((a, b) => b.date.localeCompare(a.date));

export function writeupsInYear(writing, year) {
  return (writing ?? [])
    .filter((record) => !record.deletedAt && record.kind === 'writeup' && record.date?.startsWith(`${year}-`))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

export const writeupTarget = (settings) => {
  const value = settings?.writeupTarget;
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_WRITEUP_TARGET;
};

// Milestones: open ones by date, then the reached ones (latest first).
export function sortMilestones(milestones) {
  const live = (milestones ?? []).filter((milestone) => !milestone.deletedAt);
  const open = live.filter((milestone) => !milestone.done).sort((a, b) => a.targetDate.localeCompare(b.targetDate));
  const done = live.filter((milestone) => milestone.done).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''));
  return [...open, ...done];
}

export const daysUntil = (targetDate, today) => diffDays(today, targetDate);

export function sortTests(tests) {
  return (tests ?? []).filter((item) => !item.deletedAt)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}
