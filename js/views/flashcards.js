import { h, onAction, setChildren } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { getState, subscribe } from '../store.js';
import { AGAIN, EASY, GOOD, GRADES, HARD, previewIntervals } from '../logic/srs.js';
import { DEFAULT_NEW_PER_DAY, advanceQueue, isNewCard, reviewQueue } from '../logic/queue.js';
import { englishDayFor, partMinutes } from '../logic/routine.js';
import { findVocab, reviewVocab, undoReview } from '../models/english.js';
import { currentSession } from '../models/sessions.js';
import { pageHeader } from '../ui/components.js';
import { routineRows } from '../ui/english-row.js';
import { openVocabEditor, tagLabel } from '../ui/english.js';
import { isSheetOpen } from '../ui/sheet.js';
import { showToast } from '../ui/toast.js';
import { daysLeft, formatMinutes } from '../ui/format.js';

// Review cards (SPEC §6.4): the term and its example, «أظهر المعنى», then من جديد / صعب / جيد / سهل.
// The queue is fixed when the screen opens (due cards, then new ones up to the daily limit); a card
// due again today goes to the end. «تراجع» undoes the last answer. Keys: Space shows, 1–4 answer.

const gradeLabel = (grade) => ({
  [AGAIN]: t('review.again'), [HARD]: t('review.hard'), [GOOD]: t('review.good'), [EASY]: t('review.easy'),
}[grade]);

const newPerDay = (settings) => settings.newCardsPerDay ?? DEFAULT_NEW_PER_DAY;

export function mount(root) {
  const start = getState();
  let queue = reviewQueue(start.vocab, start.today, newPerDay(start.settings)).map((card) => card.id);
  let revealed = false;
  let answered = []; // card ids, one per answer (a card answered twice counts once)
  let last = null; // { before, after, review, queue } for «تراجع»
  let busy = false;

  // The card on top of the queue (skipping cards deleted or suspended meanwhile).
  function current() {
    while (queue.length) {
      const card = findVocab(queue[0]);
      if (card && !card.deletedAt && !card.suspended) return card;
      queue = queue.slice(1);
    }
    return null;
  }

  async function answer(grade) {
    const card = current();
    if (!card || !revealed || busy) return;
    busy = true;
    try {
      const result = await reviewVocab(card, grade);
      last = { ...result, queue };
      queue = advanceQueue(queue, card.id, result.after.srs.due === getState().today);
      answered = [...answered, card.id];
      revealed = false;
      if (!queue.length && getState().settings.hapticsEnabled) navigator.vibrate?.(12);
    } catch (error) {
      console.error(error);
      showToast(t('toast.saveFailed'));
    } finally {
      busy = false;
      render();
    }
  }

  async function undo() {
    if (!last || busy) return;
    busy = true;
    try {
      await undoReview(last);
      queue = last.queue;
      answered = answered.slice(0, -1);
      revealed = true;
      last = null;
    } catch (error) {
      console.error(error);
      showToast(t('toast.saveFailed'));
    } finally {
      busy = false;
      render();
    }
  }

  const reveal = () => {
    if (!current()) return;
    revealed = true;
    render();
  };

  const offs = [
    onAction('review-reveal', reveal),
    onAction('review-grade', (el) => answer(Number(el.dataset.grade))),
    onAction('review-undo', undo),
    onAction('review-edit', (el) => {
      const card = findVocab(el.dataset.id);
      if (card) openVocabEditor({ card });
    }),
    onAction('review-add', () => openVocabEditor()),
  ];

  const onKey = (event) => {
    if (isSheetOpen() || event.target.closest?.('input, textarea, select') || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!revealed && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault();
      reveal();
    } else if (revealed && ['1', '2', '3', '4'].includes(event.key)) {
      event.preventDefault();
      answer(Number(event.key) - 1);
    }
  };
  document.addEventListener('keydown', onKey);

  function cardView(card) {
    const intervals = previewIntervals(card.srs);
    return [
      h('article', { class: 'card flashcard' },
        h('p', { class: 'flash-term', dir: 'ltr', lang: 'en' }, card.term),
        card.example && h('p', { class: 'flash-example', dir: 'ltr', lang: 'en' }, card.example),
        h('div', { class: 'flash-meta' },
          isNewCard(card) && h('span', { class: 'badge' }, t('vocab.new')),
          (card.tags ?? []).map((tag) => h('span', { class: 'badge' }, tagLabel(tag))),
          card.source && h('span', { class: 'muted small', dir: 'auto' }, card.source)),
        revealed && h('p', { class: 'flash-meaning', dir: 'auto' }, card.meaningAr || t('review.noMeaning')),
        h('button', { class: 'icon-btn flash-edit', type: 'button', 'data-action': 'review-edit', 'data-id': card.id, 'aria-label': t('vocab.editTitle') }, icon('edit'))),
      revealed
        ? h('div', { class: 'grades' }, GRADES.map((grade) => {
          const when = daysLeft(intervals[grade]);
          return h('button', {
            class: `grade grade-${grade}`, type: 'button', 'data-action': 'review-grade', 'data-grade': String(grade),
            'aria-label': `${gradeLabel(grade)} · ${when}`,
          }, h('span', { class: 'grade-label' }, gradeLabel(grade)), h('span', { class: 'grade-when' }, when));
        }))
        : h('button', { class: 'btn btn-primary btn-block btn-reveal', type: 'button', 'data-action': 'review-reveal' }, t('review.reveal')),
    ];
  }

  const reviewedCount = () => new Set(answered).size;

  function doneView(state) {
    const left = reviewQueue(state.vocab, state.today, Number.MAX_SAFE_INTEGER).filter(isNewCard).length;
    const hasCards = state.vocab.some((card) => !card.deletedAt);
    return h('section', { class: 'card empty review-done' },
      h('p', { class: 'empty-title' }, hasCards ? t('review.doneTitle') : t('review.noCards')),
      answered.length > 0 && h('p', null, t('review.doneCount', { n: reviewedCount() })),
      left > 0 && h('p', null, t('review.newLeft', { n: left, limit: newPerDay(state.settings) })),
      h('button', { class: 'btn', type: 'button', 'data-action': 'review-add' }, icon('plus'), t('english.addWord')));
  }

  function render() {
    const state = getState();
    const card = current();
    const timer = !currentSession() && h('button', { class: 'chip chip-button', type: 'button', 'data-action': 'english-start', 'data-part': 'vocab' },
      icon('timer'), t('review.timer', { time: formatMinutes(partMinutes(state.settings, 'vocab')) }));
    setChildren(root,
      pageHeader({ title: t('review.title'), back: true }),
      h('div', { class: 'review-bar' },
        h('span', { class: 'muted small' }, t('review.left', { n: queue.length, done: reviewedCount() })),
        last && h('button', { class: 'link-btn', type: 'button', 'data-action': 'review-undo' }, t('common.undo')),
        timer),
      card ? cardView(card) : doneView(state),
      !card && h('section', { class: 'task-section' }, routineRows(englishDayFor(state.englishDays, state.today), state.settings, {}, ['vocab'])),
    );
  }

  const unsubscribe = subscribe(render);
  render();
  return () => {
    unsubscribe();
    document.removeEventListener('keydown', onKey);
    offs.forEach((off) => off());
  };
}
