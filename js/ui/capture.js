import { h } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';
import { getState } from '../store.js';
import { addDays, startOfWeek } from '../dates.js';
import { decodeTarget, encodeTarget, targetPlacement } from '../logic/triage.js';
import { addTask, deleteTask } from '../models/tasks.js';
import { addIdea, deleteIdea } from '../models/ideas.js';
import { openSheet, closeSheet } from './sheet.js';
import { showToast } from './toast.js';
import { maybeRequestPersist } from './storage.js';
import { formatDateFull, placeLabel } from './format.js';
import { choiceChips } from './fields.js';
import { durationField, MAX_ESTIMATE_MIN, QUICK_ESTIMATE_PRESETS } from './duration.js';

// Quick capture: the floating «+» (inbox by default), «أضف» buttons of days and weeks, and
// «فكرة طارئة» inside a focus session. Two taps plus typing. A new idea goes to the parking lot; an
// English word goes to the vocabulary (the default kind on the English screens).
// extra: fields for a new task (e.g. { trackId, areaId } from the active track card).

const ENGLISH_ROUTES = ['english', 'vocab', 'flashcards', 'writing'];

// The word is saved by models/english.js, loaded only when a word is captured.
async function captureWord(term, meaningAr) {
  const [{ addVocab, deleteVocab }, { findDuplicate }] = await Promise.all([import('../models/english.js'), import('../logic/english.js')]);
  if (findDuplicate(getState().vocab, term)) {
    showToast(t('vocab.exists'));
    return;
  }
  const card = await addVocab({ term, meaningAr });
  showToast(t('vocab.added'), { undo: () => deleteVocab(card) });
}

export function openCapture(preset = { inbox: true }, extra = {}) {
  const { today, settings } = getState();
  const thisWeek = startOfWeek(today, settings.weekStart);
  const targets = [{ inbox: true }, { date: today }, { date: addDays(today, 1) }, { weekKey: thisWeek }];
  if (!targets.some((target) => encodeTarget(target) === encodeTarget(preset))) targets.push(preset);
  const formId = `capture-${Date.now()}`;
  const input = h('input', {
    class: 'input input-large', type: 'text', name: 'title', dir: 'auto', autocomplete: 'off', maxlength: '200',
    enterkeyhint: 'done', placeholder: t('capture.placeholder'), 'aria-label': t('capture.placeholder'),
  });
  const estimate = durationField({
    name: 'estimate', presets: QUICK_ESTIMATE_PRESETS, max: MAX_ESTIMATE_MIN, label: t('capture.estimate'),
    none: t('capture.noEstimate'), compact: true,
  });
  const taskFields = h('div', { class: 'capture-task' },
    h('p', { class: 'field-label' }, t('capture.where')),
    choiceChips('place', targets.map((target) => ({
      value: encodeTarget(target), label: placeLabel(target, today, settings.weekStart),
    })), encodeTarget(preset), { label: t('capture.where') }),
    h('p', { class: 'field-label' }, t('capture.estimate')),
    estimate.element);
  const ideaHint = h('p', { class: 'field-hint', hidden: true }, t('capture.ideaHint', { date: formatDateFull(settings.strategyLockUntil ?? today) }));
  const meaning = h('input', {
    class: 'input', type: 'text', name: 'meaning', dir: 'auto', autocomplete: 'off', maxlength: '200',
    enterkeyhint: 'done', placeholder: t('capture.meaningPlaceholder'), 'aria-label': t('capture.meaningPlaceholder'),
  });
  const wordFields = h('div', { class: 'capture-word', hidden: true }, meaning);
  const startKind = ENGLISH_ROUTES.includes(document.body.dataset.route) && !extra.trackId ? 'word' : 'task';
  const form = h('form', { class: 'capture', id: formId, novalidate: true },
    input,
    choiceChips('kind', [
      { value: 'task', label: t('capture.kindTask') },
      { value: 'idea', label: t('capture.kindIdea') },
      { value: 'word', label: t('capture.kindWord') },
    ], startKind, { label: t('capture.kind') }),
    taskFields,
    ideaHint,
    wordFields);
  const details = h('button', { class: 'btn', type: 'button', 'data-capture': 'details' }, t('capture.details'));
  const footer = h('div', { class: 'sheet-actions' },
    details,
    h('button', { class: 'btn btn-primary', type: 'submit', form: formId }, icon('plus'), t('capture.add')));

  const value = (name) => form.elements.namedItem(name)?.value ?? '';
  const read = () => ({
    title: input.value.trim(),
    target: decodeTarget(value('place')),
    estimateMin: estimate.read(),
  });

  // An English word is typed left to right, without automatic capitals.
  const applyKind = () => {
    const kind = value('kind');
    taskFields.hidden = kind !== 'task';
    details.hidden = kind === 'idea';
    ideaHint.hidden = kind !== 'idea';
    wordFields.hidden = kind !== 'word';
    input.dir = kind === 'word' ? 'ltr' : 'auto';
    if (kind === 'word') input.lang = 'en';
    else input.removeAttribute('lang');
    input.autocapitalize = kind === 'word' ? 'none' : 'sentences';
    input.placeholder = kind === 'word' ? t('capture.wordPlaceholder') : t('capture.placeholder');
    input.enterKeyHint = kind === 'word' ? 'next' : 'done';
  };
  applyKind();
  form.addEventListener('change', (event) => {
    if (event.target.name !== 'kind') return;
    applyKind();
    input.focus();
  });
  // Enter in the word moves to its meaning (the meaning is optional).
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || value('kind') !== 'word' || !input.value.trim() || meaning.value.trim()) return;
    event.preventDefault();
    meaning.focus();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const { title, target, estimateMin } = read();
    if (!title) {
      input.focus();
      return;
    }
    try {
      await closeSheet();
      if (value('kind') === 'word') {
        await captureWord(title, meaning.value.trim());
      } else if (value('kind') === 'idea') {
        const idea = await addIdea({ title });
        showToast(t('toast.parked', { date: formatDateFull(idea.reviewAfter) }), { undo: () => deleteIdea(idea) });
      } else {
        const task = await addTask({ title, estimateMin, ...targetPlacement(target), ...extra });
        showToast(t('toast.added', { place: placeLabel(target, today, settings.weekStart) }), { undo: () => deleteTask(task.id) });
      }
      maybeRequestPersist();
    } catch (error) {
      console.error(error);
      showToast(t('toast.saveFailed'));
    }
  });
  footer.addEventListener('click', async (event) => {
    if (!event.target.closest('[data-capture="details"]')) return;
    if (value('kind') === 'word') {
      const draft = { term: input.value.trim(), meaningAr: meaning.value.trim() };
      await closeSheet();
      const { openVocabEditor } = await import('./english.js');
      openVocabEditor({ draft });
      return;
    }
    const draft = { ...read(), ...extra };
    await closeSheet();
    const { openTaskEditor } = await import('./task-editor.js');
    openTaskEditor({ draft, focus: draft.title ? null : 'title' });
  });

  return openSheet({ title: t('capture.title'), body: form, footer, focus: input });
}

// The «+» and «أضف» actions are registered in app.js; this module loads on the first tap.
