import { h, onAction, setChildren } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { getState, subscribe } from '../store.js';
import { canPromote, groupByReview, isLocked } from '../logic/strategy.js';
import { addIdea, discardIdea, promoteIdea, restoreIdea, updateIdea } from '../models/ideas.js';
import { pageHeader } from '../ui/components.js';
import { openLockSheet } from '../ui/lock-sheet.js';
import { openSheet, closeSheet } from '../ui/sheet.js';
import { safely, showToast } from '../ui/toast.js';
import { formatDateFull } from '../ui/format.js';
import { labeled } from '../ui/fields.js';

// «الأفكار المؤجلة» (parking lot): capture fast, review at the quarterly review. Promoting before the
// review date needs a typed reason; discarding asks why.

const findIdea = (id) => getState().ideas.find((idea) => idea.id === id) ?? null;

function openIdeaEditor(idea) {
  const formId = `idea-${idea.id}`;
  const title = h('input', { class: 'input', type: 'text', name: 'title', dir: 'auto', maxlength: '200', value: idea.title });
  const details = h('textarea', { class: 'input textarea', name: 'details', rows: '4', dir: 'auto', maxlength: '2000' }, idea.details ?? '');
  const form = h('form', { class: 'editor', id: formId, novalidate: true },
    labeled(t('ideas.title'), title),
    labeled(t('ideas.details'), details, t('ideas.detailsHint')));
  form.addEventListener('submit', safely(async (event) => {
    event.preventDefault();
    if (!title.value.trim()) {
      title.focus();
      return;
    }
    await closeSheet();
    await updateIdea(idea, { title: title.value.trim(), details: details.value.trim() });
    showToast(t('toast.saved'));
  }));
  return openSheet({
    title: t('ideas.editTitle'),
    body: form,
    footer: h('div', { class: 'sheet-actions' }, h('button', { class: 'btn btn-primary', type: 'submit', form: formId }, t('common.save'))),
  });
}

function openDiscard(idea) {
  const reason = h('input', { class: 'input', type: 'text', name: 'reason', dir: 'auto', maxlength: '200', placeholder: t('ideas.discardPlaceholder') });
  const confirm = h('button', { class: 'btn btn-primary btn-block', type: 'button' }, t('ideas.discardConfirm'));
  confirm.addEventListener('click', safely(async () => {
    await closeSheet();
    await discardIdea(idea, reason.value);
    showToast(t('ideas.discarded'), { undo: () => restoreIdea(idea) });
  }));
  return openSheet({
    title: t('ideas.discardTitle'),
    body: h('div', { class: 'stack' },
      h('p', { class: 'sheet-intro task-title', dir: 'auto' }, idea.title),
      labeled(t('ideas.discardReason'), reason),
      confirm),
    focus: reason,
  });
}

async function promote(idea) {
  if (canPromote(idea, getState().today)) {
    await promoteIdea(idea);
    showToast(t('ideas.promoted'));
    return;
  }
  openLockSheet({
    title: t('ideas.lockedTitle'),
    subject: idea.title,
    until: idea.reviewAfter,
    onOverride: async (reason) => {
      await promoteIdea(idea, reason);
      showToast(t('ideas.promoted'));
    },
  });
}

function ideaCard(idea, today) {
  const ready = canPromote(idea, today);
  return h('article', { class: 'card idea' },
    h('p', { class: 'idea-title', dir: 'auto' }, idea.title),
    idea.details && h('p', { class: 'idea-details', dir: 'auto' }, idea.details),
    h('div', { class: 'idea-actions' },
      h('button', { class: `btn btn-small${ready ? ' btn-primary' : ''}`, type: 'button', 'data-action': 'idea-promote', 'data-id': idea.id },
        !ready && icon('lock'), t('ideas.promote')),
      h('button', { class: 'btn btn-small btn-quiet', type: 'button', 'data-action': 'idea-edit', 'data-id': idea.id }, t('common.edit')),
      h('button', { class: 'btn btn-small btn-quiet', type: 'button', 'data-action': 'idea-discard', 'data-id': idea.id }, t('ideas.discard'))));
}

function historyRow(idea) {
  const promoted = idea.status === 'promoted';
  const note = promoted ? idea.overrideReason && t('ideas.overrideNote', { reason: idea.overrideReason }) : idea.discardReason;
  return h('li', { class: 'history-row' },
    h('span', { class: 'badge' }, promoted ? t('ideas.statusPromoted') : t('ideas.statusDiscarded')),
    h('span', { class: 'history-title', dir: 'auto' }, idea.title),
    note && h('span', { class: 'muted small', dir: 'auto' }, note));
}

export function mount(root) {
  let showHistory = false;
  const input = h('input', {
    class: 'input', type: 'text', name: 'idea', dir: 'auto', maxlength: '200', enterkeyhint: 'done',
    placeholder: t('ideas.placeholder'), 'aria-label': t('ideas.placeholder'),
  });
  const form = h('form', { class: 'inline-add idea-add', novalidate: true },
    input, h('button', { class: 'btn btn-primary', type: 'submit' }, icon('plus'), t('common.add')));
  form.addEventListener('submit', safely(async (event) => {
    event.preventDefault();
    const title = input.value.trim();
    if (!title) return;
    await addIdea({ title });
    input.value = '';
    showToast(t('ideas.added'));
  }));

  const offs = [
    onAction('idea-promote', safely(async (el) => promote(findIdea(el.dataset.id)))),
    onAction('idea-edit', (el) => openIdeaEditor(findIdea(el.dataset.id))),
    onAction('idea-discard', (el) => openDiscard(findIdea(el.dataset.id))),
    onAction('ideas-history', () => {
      showHistory = !showHistory;
      render();
    }),
  ];

  function render() {
    const { ideas, settings, today } = getState();
    const groups = groupByReview(ideas);
    const past = ideas.filter((idea) => !idea.deletedAt && idea.status !== 'parked')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const locked = isLocked(settings.strategyLockUntil, today);
    setChildren(root,
      pageHeader({ title: t('ideas.screenTitle'), back: true }),
      h('p', { class: 'page-intro muted' }, locked
        ? t('ideas.introLocked', { date: formatDateFull(settings.strategyLockUntil) })
        : t('ideas.introOpen')),
      form,
      groups.length
        ? groups.map((group) => h('section', { class: 'task-section' },
          h('div', { class: 'section-head' },
            h('h2', null, t('ideas.reviewOn', { date: formatDateFull(group.reviewAfter) })),
            h('span', { class: 'section-count' }, String(group.items.length))),
          h('div', { class: 'stack' }, group.items.map((idea) => ideaCard(idea, today)))))
        : h('section', { class: 'card empty' }, h('p', { class: 'empty-title' }, t('ideas.empty'))),
      past.length > 0 && h('section', { class: 'task-section' },
        h('button', { class: 'link-btn', type: 'button', 'data-action': 'ideas-history', 'aria-expanded': String(showHistory) },
          showHistory ? t('ideas.historyHide') : t('ideas.historyShow', { n: past.length })),
        showHistory && h('ul', { class: 'history' }, past.map(historyRow))),
    );
  }

  const unsubscribe = subscribe(render);
  render();
  return () => {
    unsubscribe();
    offs.forEach((off) => off());
  };
}
