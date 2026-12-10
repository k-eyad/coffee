import { h, onAction, setChildren } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { getState, subscribe } from '../store.js';
import { startOfWeek } from '../dates.js';
import { doneCount, englishDayFor, fullRoutineDays, routineMinutes } from '../logic/routine.js';
import { DEFAULT_NEW_PER_DAY, dueSummary, vocabStats } from '../logic/queue.js';
import {
  dailyWritingFor, daysUntil, englishMinutesOn, isUrl, shadowingLog, sortMilestones, sortTests, writeupTarget, writeupsInYear,
} from '../logic/english.js';
import { minutesByArea, sessionsInWeek } from '../logic/budget.js';
import { promptFor } from '../logic/prompts.js';
import { ENGLISH_STORES, englishAreaId } from '../models/english.js';
import { ensureStores, isLoaded } from '../models/load.js';
import { areaByKey } from '../models/areas.js';
import { pageHeader } from '../ui/components.js';
import { routineRows } from '../ui/english-row.js';
import {
  exportVocab, openMilestoneEditor, openShadowingLog, openTestEditor, openVocabEditor, openWriteupEditor,
} from '../ui/english.js';
import { safely } from '../ui/toast.js';
import { daysLeft, formatDateFull, formatDayShort, formatMinutes, relativeDay } from '../ui/format.js';
import { sessionDay } from '../logic/focus.js';

// «الإنجليزية» (SPEC §6.4): today's routine, vocabulary, writing, shadowing log, stats, technical
// writeups, milestones and placement tests. Review cards, the word list and the writing editor are
// sub-pages (flashcards, vocab, writing).

const LOG_PREVIEW = 3;

function bar(value, max) {
  const fill = h('span', { class: 'bar-fill' });
  fill.style.inlineSize = `${max > 0 ? Math.min(value / max, 1) * 100 : 0}%`;
  return h('div', { class: 'bar', 'aria-hidden': 'true' }, fill);
}

const openRow = (route, label, count = null) => h('a', { class: 'link-card', href: `#/${route}`, 'data-action': 'open', 'data-route': route },
  h('span', { class: 'link-card-label' }, label),
  count !== null && h('span', { class: 'count' }, String(count)),
  icon('chevron'));

function vocabCard(state) {
  const due = dueSummary(state.vocab, state.today, state.settings.newCardsPerDay ?? DEFAULT_NEW_PER_DAY);
  const stats = vocabStats(state.vocab);
  return h('section', { class: 'card stack' },
    h('div', { class: 'section-head card-head' }, h('h2', null, t('english.vocab'))),
    h('p', { class: 'stat-big' }, due.total ? t('english.due', { n: due.total }) : t('english.dueNone')),
    due.fresh > 0 && h('p', { class: 'muted small' }, t('english.dueNew', { n: due.fresh })),
    h('div', { class: 'chip-row' },
      due.total > 0 && h('a', { class: 'btn btn-primary', href: '#/flashcards', 'data-action': 'open', 'data-route': 'flashcards' }, icon('layers'), t('english.review')),
      h('button', { class: `btn${due.total ? '' : ' btn-primary'}`, type: 'button', 'data-action': 'english-add-word' }, icon('plus'), t('english.addWord'))),
    openRow('vocab', t('english.myWords'), stats.total));
}

function writingCard(state) {
  const record = state.writing ? dailyWritingFor(state.writing, state.today) : null;
  const words = record?.wordCount ?? 0;
  return h('section', { class: 'card stack' },
    h('div', { class: 'section-head card-head' }, h('h2', null, t('english.writing'))),
    h('p', { class: 'prompt', dir: 'ltr', lang: 'en' }, record?.prompt || promptFor(state.today)),
    h('p', { class: 'muted small' }, words ? t('english.words', { n: words }) : t('english.notWritten')),
    h('a', { class: 'btn btn-block', href: '#/writing', 'data-action': 'open', 'data-route': 'writing' }, icon('edit'), words ? t('english.continueWriting') : t('english.write')));
}

function logRow(session, state) {
  const day = sessionDay(session, state.settings.dayStartHour);
  const source = session.source;
  return h('li', { class: 'log-row' },
    h('div', { class: 'log-top' },
      h('span', { class: 'log-day' }, relativeDay(day, state.today)),
      h('span', { class: 'muted small' }, formatMinutes(session.actualMin))),
    source && (isUrl(source)
      ? h('a', { class: 'log-source', href: source, target: '_blank', rel: 'noopener noreferrer', dir: 'ltr' }, source)
      : h('span', { class: 'log-source', dir: 'auto' }, source)),
    session.note && h('span', { class: 'muted small', dir: 'auto' }, session.note));
}

function shadowingCard(state, showAll) {
  const log = shadowingLog(state.sessions);
  const visible = showAll ? log : log.slice(0, LOG_PREVIEW);
  return h('section', { class: 'card stack' },
    h('div', { class: 'section-head card-head' }, h('h2', null, t('english.shadowing'))),
    h('p', { class: 'muted small' }, t('shadowing.how')),
    log.length
      ? h('ul', { class: 'log' }, visible.map((session) => logRow(session, state)))
      : h('p', { class: 'section-empty' }, t('shadowing.empty')),
    log.length > LOG_PREVIEW && h('button', { class: 'link-btn', type: 'button', 'data-action': 'shadowing-all', 'aria-expanded': String(showAll) },
      showAll ? t('shadowing.less') : t('shadowing.all', { n: log.length })),
    h('button', { class: 'btn btn-small', type: 'button', 'data-action': 'shadowing-log' }, icon('plus'), t('shadowing.logLink')));
}

function statsCard(state) {
  const { today, settings } = state;
  const area = areaByKey('english');
  const weekSessions = sessionsInWeek(state.sessions, startOfWeek(today, settings.weekStart), settings.dayStartHour);
  const week = area
    ? minutesByArea(weekSessions).get(area.id) ?? 0
    : weekSessions.filter((session) => session.studyType === 'english' || session.englishPart).reduce((sum, session) => sum + session.actualMin, 0);
  const budget = area?.budgets?.[settings.periodMode] ?? null;
  const stats = vocabStats(state.vocab);
  return h('section', { class: 'card stack' },
    h('div', { class: 'section-head card-head' }, h('h2', null, t('english.statsTitle'))),
    h('p', null, t('english.fullDays', { week: fullRoutineDays(state.englishDays, today, 7), month: fullRoutineDays(state.englishDays, today, 30) })),
    h('div', null,
      h('p', null, budget ? t('english.weekOf', { time: formatMinutes(week), budget: formatMinutes(budget) }) : t('english.week', { time: formatMinutes(week) })),
      budget > 0 && bar(week, budget)),
    h('p', null, t('english.learned', { mature: stats.mature, total: stats.total })),
    h('p', { class: 'field-hint' }, t('english.learnedHint')));
}

function writeupsCard(state) {
  const year = state.today.slice(0, 4);
  const items = writeupsInYear(state.writing, year);
  const target = writeupTarget(state.settings);
  return h('section', { class: 'card stack' },
    h('div', { class: 'section-head card-head' },
      h('h2', null, t('writeups.title', { year })),
      h('span', { class: 'section-count' }, t('writeups.count', { n: items.length, target }))),
    bar(items.length, target),
    items.length > 0 && h('ul', { class: 'log' }, items.map((item) => h('li', null,
      h('button', { class: 'row-btn', type: 'button', 'data-action': 'writeup-edit', 'data-id': item.id },
        h('span', { class: 'log-source', dir: 'auto' }, item.title),
        h('span', { class: 'muted small' }, formatDayShort(item.date)))))),
    h('p', { class: 'field-hint' }, t('writeups.hint')),
    h('button', { class: 'btn btn-small', type: 'button', 'data-action': 'writeup-add' }, icon('plus'), t('writeups.add')));
}

function milestonesCard(state) {
  const milestones = sortMilestones(state.milestones);
  const tests = sortTests(state.englishTests);
  const countdown = (milestone) => {
    if (milestone.done) return t('milestones.reached');
    const days = daysUntil(milestone.targetDate, state.today);
    return days < 0 ? t('milestones.passed') : daysLeft(days);
  };
  return h('section', { class: 'card stack' },
    h('div', { class: 'section-head card-head' }, h('h2', null, t('milestones.title'))),
    milestones.length
      ? h('ul', { class: 'log' }, milestones.map((milestone) => h('li', null,
        h('button', { class: `row-btn${milestone.done ? ' is-done' : ''}`, type: 'button', 'data-action': 'milestone-edit', 'data-id': milestone.id },
          h('span', { class: 'log-source', dir: 'auto' }, milestone.title),
          h('span', { class: 'row-side' },
            h('span', { class: milestone.done ? 'badge' : 'countdown' }, countdown(milestone)),
            h('span', { class: 'muted small' }, formatDateFull(milestone.targetDate)))))))
      : h('p', { class: 'section-empty' }, t('milestones.empty')),
    h('button', { class: 'btn btn-small', type: 'button', 'data-action': 'milestone-add' }, icon('plus'), t('milestones.add')),
    h('h3', { class: 'sub-title' }, t('tests.title')),
    tests.length
      ? h('ul', { class: 'log' }, tests.map((item) => h('li', null,
        h('button', { class: 'row-btn', type: 'button', 'data-action': 'test-edit', 'data-id': item.id },
          h('span', { class: 'log-source', dir: 'auto' }, item.testName),
          h('span', { class: 'row-side' },
            h('span', { class: 'badge', dir: 'auto' }, item.result),
            h('span', { class: 'muted small' }, formatDateFull(item.date)))))))
      : h('p', { class: 'field-hint' }, t('tests.empty')),
    h('button', { class: 'btn btn-small', type: 'button', 'data-action': 'test-add' }, icon('plus'), t('tests.add')));
}

export function mount(root) {
  let showLog = false;
  const find = (list, id) => (getState()[list] ?? []).find((item) => item.id === id) ?? null;
  const offs = [
    onAction('english-add-word', () => openVocabEditor()),
    onAction('english-export', safely(() => exportVocab())),
    onAction('shadowing-log', () => openShadowingLog()),
    onAction('shadowing-all', () => {
      showLog = !showLog;
      render();
    }),
    onAction('writeup-add', () => openWriteupEditor()),
    onAction('writeup-edit', (el) => openWriteupEditor(find('writing', el.dataset.id))),
    onAction('milestone-add', () => openMilestoneEditor()),
    onAction('milestone-edit', (el) => openMilestoneEditor(find('milestones', el.dataset.id))),
    onAction('test-add', () => openTestEditor()),
    onAction('test-edit', (el) => openTestEditor(find('englishTests', el.dataset.id))),
  ];

  function render() {
    const state = getState();
    const { today, settings } = state;
    const day = englishDayFor(state.englishDays, today);
    const ready = ENGLISH_STORES.every(isLoaded);
    const due = dueSummary(state.vocab, today, settings.newCardsPerDay ?? DEFAULT_NEW_PER_DAY).total;
    const minutes = englishMinutesOn(state.sessions, today, settings.dayStartHour, englishAreaId());
    const lastSource = shadowingLog(state.sessions)[0]?.source;
    const written = ready ? dailyWritingFor(state.writing, today)?.wordCount : 0;
    setChildren(root,
      pageHeader({ title: t('nav.english') }),
      h('section', { class: 'task-section routine' },
        h('div', { class: 'section-head' },
          h('h2', null, t('english.routine')),
          h('span', { class: 'section-count' }, t('english.progress', { n: doneCount(day) }))),
        routineRows(day, settings, {
          vocab: due > 0 && t('english.due', { n: due }),
          shadowing: lastSource && h('span', { dir: 'auto' }, lastSource),
          writing: written > 0 && t('english.words', { n: written }),
        }),
        h('p', { class: 'section-note' }, t('english.minutesToday', { time: formatMinutes(minutes), total: formatMinutes(routineMinutes(settings)) }))),
      vocabCard(state),
      ready && writingCard(state),
      shadowingCard(state, showLog),
      statsCard(state),
      ready && writeupsCard(state),
      ready && milestonesCard(state),
      h('button', { class: 'btn btn-block btn-quiet', type: 'button', 'data-action': 'english-export' }, icon('share'), t('vocab.export')),
    );
  }

  const unsubscribe = subscribe(render);
  render();
  ensureStores(ENGLISH_STORES).catch(console.error); // its setState re-renders (while mounted)
  return () => {
    unsubscribe();
    offs.forEach((off) => off());
  };
}
