import { h, onAction } from './dom.js';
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
import { formatDateFull, formatMinutes, placeLabel } from './format.js';
import { choiceChips } from './fields.js';

// Quick capture: the floating «+» (inbox by default), «أضف» buttons of days and weeks, and
// «فكرة طارئة» inside a focus session. Two taps plus typing. A new idea goes to the parking lot.
// extra: fields for a new task (e.g. { trackId, areaId } from the active track card).

const QUICK_ESTIMATES = [5, 15, 25, 50];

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
  const taskFields = h('div', { class: 'capture-task' },
    h('p', { class: 'field-label' }, t('capture.where')),
    choiceChips('place', targets.map((target) => ({
      value: encodeTarget(target), label: placeLabel(target, today, settings.weekStart),
    })), encodeTarget(preset), { label: t('capture.where') }),
    h('p', { class: 'field-label' }, t('capture.estimate')),
    choiceChips('estimate', [
      { value: '', label: t('capture.noEstimate') },
      ...QUICK_ESTIMATES.map((minutes) => ({ value: String(minutes), label: formatMinutes(minutes) })),
    ], '', { label: t('capture.estimate') }));
  const ideaHint = h('p', { class: 'field-hint', hidden: true }, t('capture.ideaHint', { date: formatDateFull(settings.strategyLockUntil ?? today) }));
  const form = h('form', { class: 'capture', id: formId, novalidate: true },
    input,
    choiceChips('kind', [
      { value: 'task', label: t('capture.kindTask') },
      { value: 'idea', label: t('capture.kindIdea') },
    ], 'task', { label: t('capture.kind') }),
    taskFields,
    ideaHint);
  const details = h('button', { class: 'btn', type: 'button', 'data-capture': 'details' }, t('capture.details'));
  const footer = h('div', { class: 'sheet-actions' },
    details,
    h('button', { class: 'btn btn-primary', type: 'submit', form: formId }, icon('plus'), t('capture.add')));

  const value = (name) => form.elements.namedItem(name)?.value ?? '';
  const read = () => ({
    title: input.value.trim(),
    target: decodeTarget(value('place')),
    estimateMin: Number(value('estimate')) || null,
  });

  form.addEventListener('change', (event) => {
    if (event.target.name !== 'kind') return;
    const isIdea = value('kind') === 'idea';
    taskFields.hidden = isIdea;
    details.hidden = isIdea;
    ideaHint.hidden = !isIdea;
    input.focus();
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
      if (value('kind') === 'idea') {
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
    const draft = { ...read(), ...extra };
    await closeSheet();
    const { openTaskEditor } = await import('./task-editor.js');
    openTaskEditor({ draft, focus: draft.title ? null : 'title' });
  });

  return openSheet({ title: t('capture.title'), body: form, footer, focus: input });
}

export function initCapture() {
  onAction('capture', () => openCapture({ inbox: true }));
  onAction('capture-day', (el) => openCapture({ date: el.dataset.day }));
  onAction('capture-week', (el) => openCapture({ weekKey: el.dataset.week }));
  onAction('capture-track', (el) => openCapture({ inbox: true }, { trackId: el.dataset.track, areaId: el.dataset.area || null }));
}
