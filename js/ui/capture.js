import { h, onAction } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';
import { getState } from '../store.js';
import { addDays, startOfWeek } from '../dates.js';
import { decodeTarget, encodeTarget, targetPlacement } from '../logic/triage.js';
import { addTask, deleteTask } from '../models/tasks.js';
import { openSheet, closeSheet } from './sheet.js';
import { showToast } from './toast.js';
import { maybeRequestPersist } from './storage.js';
import { formatMinutes, placeLabel } from './format.js';
import { choiceChips } from './fields.js';
import { openTaskEditor } from './task-editor.js';

// Quick capture: the floating «+» (inbox by default) and the «أضف» buttons of days and weeks.
// Two taps plus typing: open, type, press Enter.

const QUICK_ESTIMATES = [5, 15, 25, 50];

export function openCapture(preset = { inbox: true }) {
  const { today, settings } = getState();
  const thisWeek = startOfWeek(today, settings.weekStart);
  const targets = [{ inbox: true }, { date: today }, { date: addDays(today, 1) }, { weekKey: thisWeek }];
  if (!targets.some((target) => encodeTarget(target) === encodeTarget(preset))) targets.push(preset);
  const formId = `capture-${Date.now()}`;
  const input = h('input', {
    class: 'input input-large', type: 'text', name: 'title', dir: 'auto', autocomplete: 'off', maxlength: '200',
    enterkeyhint: 'done', placeholder: t('capture.placeholder'), 'aria-label': t('capture.placeholder'),
  });
  const form = h('form', { class: 'capture', id: formId, novalidate: true },
    input,
    h('p', { class: 'field-label' }, t('capture.where')),
    choiceChips('place', targets.map((target) => ({
      value: encodeTarget(target), label: placeLabel(target, today, settings.weekStart),
    })), encodeTarget(preset), { label: t('capture.where') }),
    h('p', { class: 'field-label' }, t('capture.estimate')),
    choiceChips('estimate', [
      { value: '', label: t('capture.noEstimate') },
      ...QUICK_ESTIMATES.map((minutes) => ({ value: String(minutes), label: formatMinutes(minutes) })),
    ], '', { label: t('capture.estimate') }));
  const footer = h('div', { class: 'sheet-actions' },
    h('button', { class: 'btn', type: 'button', 'data-capture': 'details' }, t('capture.details')),
    h('button', { class: 'btn btn-primary', type: 'submit', form: formId }, icon('plus'), t('capture.add')));

  const read = () => ({
    title: input.value.trim(),
    target: decodeTarget(form.elements.namedItem('place').value),
    estimateMin: Number(form.elements.namedItem('estimate').value) || null,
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
      const task = await addTask({ title, estimateMin, ...targetPlacement(target) });
      showToast(t('toast.added', { place: placeLabel(target, today, settings.weekStart) }), { undo: () => deleteTask(task.id) });
      maybeRequestPersist();
    } catch (error) {
      console.error(error);
      showToast(t('toast.saveFailed'));
    }
  });
  footer.addEventListener('click', async (event) => {
    if (!event.target.closest('[data-capture="details"]')) return;
    const draft = read();
    await closeSheet();
    openTaskEditor({ draft, focus: draft.title ? null : 'title' });
  });

  return openSheet({ title: t('capture.title'), body: form, footer, focus: input });
}

export function initCapture() {
  onAction('capture', () => openCapture({ inbox: true }));
  onAction('capture-day', (el) => openCapture({ date: el.dataset.day }));
  onAction('capture-week', (el) => openCapture({ weekKey: el.dataset.week }));
}
