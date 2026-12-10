import { h, onAction, setChildren } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { getState, subscribe } from '../store.js';
import { VOCAB_TAGS, searchVocab } from '../logic/english.js';
import { findVocab } from '../models/english.js';
import { pageHeader } from '../ui/components.js';
import { exportVocab, openVocabEditor, tagLabel, vocabStatus } from '../ui/english.js';
import { safely } from '../ui/toast.js';

// «كلماتي»: search (term, meaning, example, source, tags), filter by tag, tap a word to edit it.
// Long lists render in pages of 60. The search field is built once so typing never loses focus.

const PAGE = 60;

export function mount(root) {
  let query = '';
  let filter = 'all';
  let limit = PAGE;
  let timer = null;

  const input = h('input', {
    class: 'input', type: 'search', name: 'q', dir: 'auto', autocomplete: 'off', enterkeyhint: 'search',
    placeholder: t('vocab.search'), 'aria-label': t('vocab.search'),
  });
  const filters = h('div', { class: 'chip-row', role: 'group', 'aria-label': t('vocab.tags') });
  const count = h('p', { class: 'muted small', 'aria-live': 'polite' });
  const list = h('div');
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      query = input.value;
      limit = PAGE;
      renderList();
    }, 150);
  });

  const offs = [
    onAction('vocab-add', () => openVocabEditor()),
    onAction('vocab-export', safely(() => exportVocab())),
    onAction('vocab-edit', (el) => {
      const card = findVocab(el.dataset.id);
      if (card) openVocabEditor({ card });
    }),
    onAction('vocab-filter', (el) => {
      filter = el.dataset.filter;
      limit = PAGE;
      renderList();
    }),
    onAction('vocab-more', () => {
      limit += PAGE;
      renderList();
    }),
  ];

  const matchesFilter = (card) => {
    if (filter === 'all') return true;
    if (filter === 'suspended') return Boolean(card.suspended);
    return (card.tags ?? []).includes(filter);
  };

  const row = (card, today) => h('li', null,
    h('button', { class: 'vocab-row', type: 'button', 'data-action': 'vocab-edit', 'data-id': card.id },
      h('span', { class: 'vocab-term', dir: 'ltr', lang: 'en' }, card.term),
      card.meaningAr && h('span', { class: 'vocab-meaning', dir: 'auto' }, card.meaningAr),
      h('span', { class: 'task-meta' },
        h('span', null, vocabStatus(card, today)),
        (card.tags ?? []).map((tag) => h('span', { class: 'badge' }, tagLabel(tag))))));

  function renderList() {
    const { vocab, today } = getState();
    const options = [['all', t('vocab.all')], ...VOCAB_TAGS.map((tag) => [tag, tagLabel(tag)]), ['suspended', t('vocab.suspendedFilter')]];
    setChildren(filters, options.map(([value, label]) => h('button', {
      class: 'chip', type: 'button', 'data-action': 'vocab-filter', 'data-filter': value, 'aria-pressed': String(filter === value),
    }, label)));
    const total = vocab.filter((card) => !card.deletedAt).length;
    const results = searchVocab(vocab, query).filter(matchesFilter);
    count.textContent = query || filter !== 'all' ? t('vocab.found', { n: results.length, total }) : t('english.words', { n: total });
    setChildren(list,
      results.length
        ? h('ul', { class: 'list vocab-list' }, results.slice(0, limit).map((card) => row(card, today)))
        : h('p', { class: 'section-empty' }, total ? t('vocab.noResults') : t('vocab.empty')),
      results.length > limit && h('button', { class: 'btn btn-block', type: 'button', 'data-action': 'vocab-more' }, t('vocab.more', { n: results.length - limit })));
  }

  setChildren(root,
    pageHeader({ title: t('vocab.title'), back: true }),
    h('div', { class: 'chip-row page-actions' },
      h('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'vocab-add' }, icon('plus'), t('english.addWord')),
      h('button', { class: 'btn', type: 'button', 'data-action': 'vocab-export' }, icon('share'), t('vocab.exportShort'))),
    h('div', { class: 'vocab-tools' }, input, filters, count),
    list);

  const unsubscribe = subscribe(renderList);
  renderList();
  return () => {
    clearTimeout(timer);
    unsubscribe();
    offs.forEach((off) => off());
  };
}
