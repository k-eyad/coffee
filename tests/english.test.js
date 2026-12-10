// English routine, writing, prompts, Anki export and the routine rules of focus sessions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CORRECTION_INSTRUCTION, correctionText, countWords, dailyWritingFor, englishMinutesOn, findDuplicate, isUrl, newVocab,
  newWriting, pastWritings, recentValues, searchVocab, shadowingLog, sortMilestones, writeupTarget, writeupsInYear,
} from '../js/logic/english.js';
import {
  doneCount, englishDayFor, fullRoutineDays, isFullRoutine, newEnglishDay, partMinutes, routineMinutes,
} from '../js/logic/routine.js';
import { PROMPTS, STEP, promptFor } from '../js/logic/prompts.js';
import { ANKI_HEADER, csvField, vocabCsv, vocabFileName } from '../js/logic/anki.js';
import { canExtend, checksInterruptions, newSession } from '../js/logic/focus.js';
import { newSrs } from '../js/logic/srs.js';
import { addDays } from '../js/dates.js';
import { daysLeft } from '../js/ui/format.js';

const D = '2026-12-10';

test('the copy-for-correction text uses the exact instruction from the spec', () => {
  assert.equal(CORRECTION_INSTRUCTION, 'Correct my English. List each mistake, explain it briefly in Arabic, then give my text corrected and 3 more natural phrases I can reuse.');
  const text = correctionText('  A queue is a line.  ', 'Explain a queue in three sentences.');
  assert.equal(text, `${CORRECTION_INSTRUCTION}\n\nTopic: Explain a queue in three sentences.\n\nMy text:\nA queue is a line.`);
  assert.equal(correctionText('Hi', ''), `${CORRECTION_INSTRUCTION}\n\nMy text:\nHi`);
});

test('word count', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   '), 0);
  assert.equal(countWords("A queue is FIFO. I don't think it's well-known!"), 9);
  assert.equal(countWords('Explain it in 3 sentences, please.'), 6);
  assert.equal(countWords('line one\nline two'), 4);
  assert.equal(countWords('— , . !'), 0);
});

test('64 distinct prompts, a stable prompt per day, every prompt once in 64 days', () => {
  assert.ok(PROMPTS.length >= 60);
  assert.equal(new Set(PROMPTS).size, PROMPTS.length);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  assert.equal(gcd(STEP, PROMPTS.length), 1, 'STEP must share no factor with the number of prompts');
  assert.equal(promptFor(D), promptFor(D));
  const days = Array.from({ length: PROMPTS.length }, (_, i) => promptFor(addDays(D, i)));
  assert.equal(new Set(days).size, PROMPTS.length);
  assert.notEqual(promptFor(D), promptFor(addDays(D, 1)));
  assert.equal(promptFor(D, 1), promptFor(addDays(D, 1)), '«موضوع آخر» moves along the same order');
  assert.equal(promptFor('2025-06-01'), promptFor(addDays('2025-06-01', PROMPTS.length)), 'days before the epoch work');
  const cs = /\b(code|program|algorithm|data|computer|queue|stack|array|binary|CPU|Git|HTML|recursion|list|Big-O|bug|variable|function|class|RAM|hash|tree|compil|operating system|IP address|website|browser|loop|byte|sort|command line|open source|cybersecurity|pointer|numerical)/i;
  assert.ok(PROMPTS.filter((prompt) => cs.test(prompt)).length >= 32, 'about half of the prompts are about computer science');
});

test('the routine: minutes per part, done parts and full days', () => {
  assert.equal(partMinutes({ englishRoutine: { vocabMin: 10, shadowingMin: 15, writingMin: 5 } }, 'shadowing'), 15);
  assert.equal(partMinutes({}, 'writing'), 5);
  assert.equal(routineMinutes({ englishRoutine: { vocabMin: 20, shadowingMin: 15, writingMin: 5 } }), 40);
  const day = (date, done) => ({ ...newEnglishDay(date, { id: date, now: 'x' }), ...done });
  const full = { vocabDone: true, shadowingDone: true, writingDone: true };
  const days = [
    day(D, full),
    day(addDays(D, -1), { vocabDone: true }),
    day(addDays(D, -6), full),
    day(addDays(D, -7), full), // outside the last 7 days
    day(addDays(D, -29), full),
    day(addDays(D, -30), full), // outside the last 30 days
    { ...day(addDays(D, -2), full), deletedAt: 'x' },
    day(D, full), // a duplicate day (e.g. after a future sync) counts once
  ];
  assert.equal(doneCount(days[1]), 1);
  assert.equal(isFullRoutine(days[0]), true);
  assert.equal(englishDayFor(days, addDays(D, -1)).vocabDone, true);
  assert.equal(englishDayFor(days, addDays(D, -2)), null);
  assert.equal(fullRoutineDays(days, D, 7), 2);
  assert.equal(fullRoutineDays(days, D, 30), 4);
  assert.equal(doneCount(null), 0);
});

test('English minutes and the shadowing log come from sessions', () => {
  const at = (h) => new Date(2026, 11, 10, h, 0).toISOString();
  const session = (fields) => newSession({ status: 'done', actualMin: 10, ...fields }, { id: fields.id, now: fields.startedAt ?? at(18) });
  const sessions = [
    session({ id: 'v', englishPart: 'vocab', studyType: 'english', startedAt: at(18) }),
    session({ id: 's', englishPart: 'shadowing', studyType: 'english', actualMin: 15, source: 'BBC', startedAt: at(19) }),
    session({ id: 'area', areaId: 'en', studyType: 'other', actualMin: 7, startedAt: at(20) }),
    session({ id: 'late', englishPart: 'writing', actualMin: 5, startedAt: new Date(2026, 11, 11, 2, 0).toISOString() }), // still the 10th
    session({ id: 'other', areaId: 'uni', studyType: 'active', startedAt: at(12) }),
    session({ id: 'running', englishPart: 'vocab', status: 'running', actualMin: null, startedAt: at(21) }),
    session({ id: 'gone', englishPart: 'shadowing', startedAt: at(9), deletedAt: 'x' }),
  ];
  assert.equal(englishMinutesOn(sessions, D, 4, 'en'), 37);
  assert.equal(englishMinutesOn(sessions, D, 4), 30);
  assert.deepEqual(shadowingLog(sessions).map((s) => s.id), ['s']);
});

test('recent values, links and writing records', () => {
  assert.deepEqual(recentValues(['BBC', ' bbc ', '', null, 'TED', 'Lecture 3'], 2), ['BBC', 'TED']);
  assert.equal(isUrl('https://youtu.be/abc'), true);
  assert.equal(isUrl('javascript:alert(1)'), false);
  assert.equal(isUrl('BBC 6 Minute English'), false);
  const writing = [
    newWriting({ date: D, text: 'old' }, { id: 'a', now: '2026-12-10T10:00:00Z' }),
    newWriting({ date: D, text: 'new' }, { id: 'b', now: '2026-12-10T11:00:00Z' }),
    newWriting({ kind: 'writeup', date: '2026-03-01', title: 'My first README' }, { id: 'w1', now: 'x' }),
    newWriting({ kind: 'writeup', date: '2027-01-05', title: 'Hash tables' }, { id: 'w2', now: 'x' }),
    { ...newWriting({ kind: 'writeup', date: '2027-02-05', title: 'Gone' }, { id: 'w3', now: 'x' }), deletedAt: 'x' },
  ];
  assert.equal(dailyWritingFor(writing, D).id, 'b');
  assert.deepEqual(pastWritings(writing, '2026-12-11').map((w) => w.id).sort(), ['a', 'b']);
  assert.deepEqual(pastWritings(writing, D), [], 'today is not in the past list');
  assert.equal(dailyWritingFor(writing, '2026-12-11'), null);
  assert.deepEqual(writeupsInYear(writing, 2027).map((w) => w.id), ['w2']);
  assert.equal(writeupTarget({}), 10);
  assert.equal(writeupTarget({ writeupTarget: 12 }), 12);
});

test('vocabulary: duplicates and search', () => {
  const card = (id, fields, createdAt) => newVocab(fields, { id, now: createdAt });
  const cards = [
    card('q', { term: 'Queue', meaningAr: 'طابور', example: 'A queue is FIFO.', source: 'محاضرة هياكل البيانات 3', tags: ['tech'] }, '2026-12-01T00:00:00Z'),
    card('s', { term: 'stack', meaningAr: 'مكدّس', example: 'Push and pop.', tags: ['tech'] }, '2026-12-02T00:00:00Z'),
    card('h', { term: 'however', meaningAr: 'ومع ذلك', tags: ['academic'] }, '2026-12-03T00:00:00Z'),
    { ...card('x', { term: 'gone' }, '2026-12-04T00:00:00Z'), deletedAt: 'y' },
  ];
  assert.equal(findDuplicate(cards, '  queue ').id, 'q');
  assert.equal(findDuplicate(cards, 'queue', 'q'), null, 'editing a card is not a duplicate of itself');
  assert.equal(findDuplicate(cards, 'gone'), null);
  assert.deepEqual(searchVocab(cards, '').map((c) => c.id), ['h', 's', 'q'], 'newest first');
  assert.deepEqual(searchVocab(cards, 'TECH').map((c) => c.id), ['s', 'q']);
  assert.deepEqual(searchVocab(cards, 'طابور').map((c) => c.id), ['q']);
  assert.deepEqual(searchVocab(cards, 'هياكل fifo').map((c) => c.id), ['q']);
  assert.deepEqual(searchVocab(cards, 'nothing'), []);
  assert.equal(newVocab({ term: 'a' }, { id: 'i', now: 'n' }).srs.introduced, null);
});

test('milestones: open ones by date first, reached ones after', () => {
  const sorted = sortMilestones([
    { id: 'c1', targetDate: '2030-12-31', done: false },
    { id: 'b1', targetDate: '2027-08-31', done: true, doneAt: '2027-06-01' },
    { id: 'b2', targetDate: '2028-08-31', done: false },
    { id: 'x', targetDate: '2027-01-01', done: false, deletedAt: 'y' },
  ]);
  assert.deepEqual(sorted.map((m) => m.id), ['b2', 'c1', 'b1']);
});

test('countdowns in Arabic follow the number', () => {
  assert.equal(daysLeft(0), 'اليوم');
  assert.equal(daysLeft(1), 'غداً');
  assert.equal(daysLeft(2), 'بعد يومين');
  assert.equal(daysLeft(3), 'بعد 3 أيام');
  assert.equal(daysLeft(10), 'بعد 10 أيام');
  assert.equal(daysLeft(11), 'بعد 11 يوماً');
  assert.equal(daysLeft(264), 'بعد 264 يوماً');
  assert.equal(daysLeft(300), 'بعد 300 يوم');
  assert.equal(daysLeft(105), 'بعد 105 أيام');
});

test('Anki CSV: headers, quoting, tags, live cards only', () => {
  const card = (id, fields) => ({ id, createdAt: `2026-12-0${id}`, deletedAt: null, srs: newSrs(), tags: [], ...fields });
  const csv = vocabCsv([
    card('2', { term: 'queue', meaningAr: 'طابور', example: 'A queue is FIFO, like a line.', tags: ['tech'] }),
    card('1', { term: 'say "hi"', meaningAr: 'قل مرحباً', example: 'line one\nline two', tags: ['general', 'my tag'] }),
    card('3', { term: '#define', meaningAr: '', example: '', tags: [] }),
    card('4', { term: 'gone', deletedAt: 'x' }),
  ]);
  const lines = csv.split('\n');
  assert.deepEqual(lines.slice(0, 4), ANKI_HEADER);
  assert.equal(lines[4], '"say ""hi""",قل مرحباً,"line one');
  assert.equal(lines[5], 'line two",general my_tag');
  assert.equal(lines[6], 'queue,طابور,"A queue is FIFO, like a line.",tech');
  assert.equal(lines[7], '"#define",,,');
  assert.equal(lines.length, 9); // ends with a newline
  assert.ok(!csv.includes('gone'));
  assert.equal(csvField(null), '');
  assert.equal(csvField('plain'), 'plain');
  assert.equal(vocabFileName(D), 'coffee-vocab-2026-12-10.csv');
});

test('routine sessions: shadowing may leave the app, the 5-minute writing does not ask to continue', () => {
  const base = { id: 's', now: '2026-12-10T10:00:00Z' };
  assert.equal(checksInterruptions(newSession({ englishPart: 'shadowing' }, base)), false);
  assert.equal(checksInterruptions(newSession({ englishPart: 'vocab' }, base)), true);
  assert.equal(checksInterruptions(newSession({}, base)), true);
  assert.equal(canExtend(newSession({ plannedMin: 5 }, base), 25), true);
  assert.equal(canExtend(newSession({ plannedMin: 5, englishPart: 'writing' }, base), 25), false);
  assert.equal(canExtend(newSession({ plannedMin: 25 }, base), 25), false);
  assert.equal(canExtend(newSession({ plannedMin: 5 }, base), 5), false);
});
