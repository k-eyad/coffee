import { h } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';
import { getState } from '../store.js';
import { uuid } from '../ids.js';
import { addDays, startOfWeek } from '../dates.js';
import { prioritiesOn } from '../logic/priority.js';
import { occursOn } from '../logic/recurrence.js';
import { decodeTarget, encodeTarget, targetPlacement } from '../logic/triage.js';
import { addTask, deleteTask, findTask, restoreTask, updateTasks } from '../models/tasks.js';
import { newRecurrence, saveRecurrence } from '../models/recurrences.js';
import { touch } from '../models/repo.js';
import { universityAreaId } from '../models/university.js';
import { openSheet, closeSheet } from './sheet.js';
import { showToast } from './toast.js';
import { maybeRequestPersist } from './storage.js';
import { WEEK_ORDER, formatMinutes, placeLabel, weekdayName } from './format.js';
import { choiceChips, group, labeled, parseMinutes } from './fields.js';
import { openMoveSheet } from './move-sheet.js';

const ESTIMATES = [5, 15, 25, 50, 90];

// The full task editor (a bottom sheet).
// openTaskEditor({ id })     edits an existing task
// openTaskEditor({ draft })  a new task, e.g. from quick capture: { title, target, estimateMin }
// focus: 'title' | 'firstStep' | 'whenWhere' | 'subtask'; priorityPrompt: ask for first step + when/where
export function openTaskEditor({ id = null, draft = {}, focus = null, priorityPrompt = false } = {}) {
  const state = getState();
  const existing = id ? findTask(id) : null;
  if (id && !existing) return;
  const { today, settings } = state;
  const areas = state.areas.filter((area) => !area.deletedAt && !area.archived).sort((a, b) => a.order - b.order);
  const courses = state.courses
    .filter((course) => !course.deletedAt && course.active)
    .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const universityId = universityAreaId(state.areas);
  const recurrence = existing?.recurrenceId
    ? state.recurrences.find((item) => item.id === existing.recurrenceId) ?? null
    : null;
  const isRecall = recurrence?.kind === 'recall';
  const base = existing ?? {
    title: draft.title ?? '',
    areaId: draft.areaId ?? null,
    courseId: draft.courseId ?? null,
    trackId: draft.trackId ?? null,
    estimateMin: draft.estimateMin ?? null,
    isPriority: false,
    firstStep: '',
    whenWhere: '',
    subtasks: [],
    notes: '',
  };
  let subtasks = (base.subtasks ?? []).map((sub) => ({ ...sub }));
  const formId = `task-editor-${uuid()}`;

  // Title
  const titleInput = h('input', {
    class: 'input', type: 'text', name: 'title', required: true, maxlength: '200', dir: 'auto',
    autocomplete: 'off', value: base.title, placeholder: t('editor.titlePlaceholder'),
  });
  const titleError = h('p', { class: 'field-error', hidden: true }, t('editor.titleRequired'));

  // Placement: a new task chooses it; an existing one shows where it is and offers «انقل…».
  let placementField;
  if (existing) {
    placementField = h('div', { class: 'placement-line' },
      icon('calendar'),
      h('span', null, t('editor.placementNow', { place: placeLabel(existing, today, settings.weekStart) })),
      h('button', { class: 'link-btn', type: 'button', 'data-editor': 'move' }, t('editor.moveLink')));
  } else {
    const thisWeek = startOfWeek(today, settings.weekStart);
    const preset = draft.target ?? { inbox: true };
    const targets = [{ inbox: true }, { date: today }, { date: addDays(today, 1) }, { weekKey: thisWeek }];
    if (!targets.some((target) => encodeTarget(target) === encodeTarget(preset))) targets.push(preset);
    placementField = group(t('editor.placement'), choiceChips('placement', targets.map((target) => ({
      value: encodeTarget(target),
      label: placeLabel(target, today, settings.weekStart),
      attrs: { 'data-dated': String(Boolean(target.date)) },
    })), encodeTarget(preset), { label: t('editor.placement') }));
  }

  // Area and course
  const areaField = group(t('editor.area'), choiceChips('area', [
    { value: '', label: t('editor.noArea') },
    ...areas.map((area) => ({ value: area.id, label: area.name, color: area.color })),
  ], base.areaId ?? '', { label: t('editor.area') }));
  const courseField = group(t('editor.course'), choiceChips('course', [
    { value: '', label: t('editor.noCourse') },
    ...courses.map((course) => ({ value: course.id, label: course.name, color: course.color })),
  ], base.courseId ?? '', { label: t('editor.course') }));
  courseField.hidden = !universityId || base.areaId !== universityId || !courses.length;

  // Track (self-study): open tracks, plus the task's own track even if it is done.
  const tracks = state.tracks.filter((track) => !track.deletedAt && (track.status !== 'done' || track.id === base.trackId));
  const trackField = tracks.length > 0 && group(t('editor.track'), choiceChips('track', [
    { value: '', label: t('editor.noTrack') },
    ...tracks.map((track) => ({ value: track.id, label: track.name })),
  ], base.trackId ?? '', { label: t('editor.track') }));

  // Estimate
  const estimateInput = h('input', {
    class: 'input input-short', type: 'number', name: 'estimateMin', min: '1', max: '600', inputmode: 'numeric',
    value: base.estimateMin ?? '', 'aria-label': t('editor.estimateMinutes'),
  });
  const estimateChips = h('div', { class: 'chip-row' }, ESTIMATES.map((minutes) => h('button', {
    class: 'chip', type: 'button', 'data-minutes': String(minutes), 'aria-pressed': String(base.estimateMin === minutes),
  }, formatMinutes(minutes))));
  const syncEstimateChips = () => {
    const value = Number(estimateInput.value);
    for (const chip of estimateChips.children) chip.setAttribute('aria-pressed', String(Number(chip.dataset.minutes) === value));
  };

  // Priority (Top-3) and its plan: first tiny step + when/where
  const priorityInput = h('input', { class: 'switch', type: 'checkbox', name: 'isPriority', role: 'switch', checked: Boolean(base.isPriority) });
  const priorityRow = h('label', { class: 'switch-row' },
    h('span', { class: 'switch-label' }, icon('star'), t('editor.priority')), priorityInput);
  const replaceBox = h('div', { class: 'replace-box', hidden: true });
  const priorityHint = h('p', { class: 'field-hint priority-hint' }, t('editor.priorityPrompt'));
  const firstStepInput = h('input', {
    class: 'input', type: 'text', name: 'firstStep', dir: 'auto', maxlength: '200',
    value: base.firstStep ?? '', placeholder: t('editor.firstStepPlaceholder'),
  });
  const whenWhereInput = h('input', {
    class: 'input', type: 'text', name: 'whenWhere', dir: 'auto', maxlength: '200',
    value: base.whenWhere ?? '', placeholder: t('editor.whenWherePlaceholder'),
  });
  const planFields = h('div', { class: 'plan-fields' },
    priorityHint,
    labeled(t('editor.firstStep'), firstStepInput),
    labeled(t('editor.whenWhere'), whenWhereInput));

  // Subtasks
  const subtaskList = h('ul', { class: 'subtasks' });
  const renderSubtasks = () => subtaskList.replaceChildren(...subtasks.map((sub) => h('li', { class: `subtask${sub.done ? ' is-done' : ''}` },
    h('button', {
      class: 'check check-small', type: 'button', role: 'checkbox', 'aria-checked': String(sub.done),
      'aria-label': sub.title, 'data-editor': 'sub-toggle', 'data-sid': sub.id,
    }, icon('check')),
    h('span', { class: 'subtask-title', dir: 'auto' }, sub.title),
    h('button', {
      class: 'icon-btn icon-btn-small', type: 'button', 'aria-label': t('editor.subtaskRemove'),
      'data-editor': 'sub-remove', 'data-sid': sub.id,
    }, icon('close')))));
  renderSubtasks();
  const subtaskInput = h('input', {
    class: 'input', type: 'text', dir: 'auto', maxlength: '200', enterkeyhint: 'enter',
    placeholder: t('editor.subtaskPlaceholder'), 'aria-label': t('editor.subtaskPlaceholder'),
  });
  const addSubtask = () => {
    const title = subtaskInput.value.trim();
    if (!title) return;
    subtasks.push({ id: uuid(), title, done: false });
    subtaskInput.value = '';
    renderSubtasks();
    subtaskInput.focus();
  };
  subtaskInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    addSubtask();
  });

  const notesInput = h('textarea', { class: 'input textarea', name: 'notes', rows: '3', dir: 'auto', maxlength: '5000' }, base.notes ?? '');

  // Repeat. Recall tasks follow their course's lecture days, so they are edited from «الجامعة».
  const repeatKind = recurrence ? (recurrence.rule.type === 'daily' ? 'daily' : 'days') : 'none';
  const repeatDays = recurrence?.rule.type === 'weekdays' ? recurrence.rule.days.map(String) : [];
  const dayBox = h('div', { class: 'repeat-days', hidden: repeatKind !== 'days' },
    choiceChips('repeatDay', WEEK_ORDER.map((day) => ({ value: String(day), label: weekdayName(day) })), repeatDays, {
      type: 'checkbox', label: t('editor.repeatDays'),
    }));
  const repeatError = h('p', { class: 'field-error', hidden: true }, t('editor.repeatNeedsDays'));
  let repeatField = null;
  if (isRecall) {
    repeatField = h('p', { class: 'field-hint with-icon' }, icon('repeat'), t('editor.recallNote'));
  } else if (!existing || existing.date || recurrence) {
    repeatField = group(t('editor.repeat'),
      choiceChips('repeat', [
        { value: 'none', label: t('editor.repeatNone') },
        { value: 'daily', label: t('editor.repeatDaily') },
        { value: 'days', label: t('editor.repeatDays') },
      ], repeatKind, { label: t('editor.repeat') }),
      dayBox,
      repeatError,
      recurrence && h('p', { class: 'field-hint' }, t('editor.recurringNote')));
  }

  const form = h('form', { class: 'editor', id: formId, novalidate: true },
    labeled(t('editor.title'), titleInput), titleError,
    placementField,
    areaField,
    courseField,
    trackField,
    group(t('editor.estimate'), h('div', { class: 'estimate' }, estimateChips, estimateInput)),
    priorityRow,
    replaceBox,
    planFields,
    group(t('editor.subtasks'), subtaskList, h('div', { class: 'inline-add' }, subtaskInput,
      h('button', { class: 'icon-btn', type: 'button', 'data-editor': 'sub-add', 'aria-label': t('common.add') }, icon('plus')))),
    labeled(t('editor.notes'), notesInput),
    repeatField);

  const footer = h('div', { class: 'sheet-actions' },
    existing && h('button', { class: 'btn btn-quiet', type: 'button', 'data-editor': 'delete' }, icon('trash'), t('common.delete')),
    h('button', { class: 'btn btn-primary', type: 'submit', form: formId }, t('common.save')));

  const value = (name) => form.elements.namedItem(name)?.value ?? '';
  const dayOfTask = () => (existing ? existing.date : decodeTarget(value('placement')).date ?? null);

  function syncPriority() {
    const day = dayOfTask();
    priorityRow.hidden = !day;
    replaceBox.hidden = true;
    const wanted = Boolean(day) && priorityInput.checked;
    planFields.classList.toggle('is-wanted', wanted || priorityPrompt);
    priorityHint.hidden = !(wanted || priorityPrompt);
    if (!wanted || existing?.isPriority) return;
    const current = prioritiesOn(getState().tasks, day).filter((task) => task.id !== existing?.id);
    if (current.length < settings.top3Limit) return;
    replaceBox.replaceChildren(
      h('p', { class: 'field-hint' }, t('editor.priorityLimit', { n: current.length })),
      choiceChips('replace', current.map((task) => ({ value: task.id, label: task.title })), '', {
        label: t('editor.priorityLimit', { n: current.length }),
      }));
    replaceBox.hidden = false;
  }

  function syncRepeat() {
    const kind = value('repeat') || 'none';
    dayBox.hidden = kind !== 'days';
    repeatError.hidden = true;
    if (!existing) {
      // A repeating task needs a day: hide the inbox and week choices and pick today if needed.
      for (const chip of form.querySelectorAll('[data-dated="false"]')) chip.hidden = kind !== 'none';
      if (kind !== 'none' && !value('placement').startsWith('date:')) {
        const todayChoice = form.querySelector(`input[name="placement"][value="date:${today}"]`);
        if (todayChoice) todayChoice.checked = true;
      }
    }
    syncPriority();
  }

  form.addEventListener('change', (event) => {
    const { name } = event.target;
    if (name === 'area') courseField.hidden = !universityId || value('area') !== universityId || !courses.length;
    else if (name === 'placement' || name === 'isPriority') syncPriority();
    else if (name === 'repeat') syncRepeat();
  });
  estimateInput.addEventListener('input', syncEstimateChips);
  form.addEventListener('click', (event) => {
    const el = event.target.closest('[data-minutes], [data-editor]');
    if (!el) return;
    if (el.dataset.minutes) {
      estimateInput.value = el.dataset.minutes;
      syncEstimateChips();
      return;
    }
    const action = el.dataset.editor;
    if (action === 'sub-add') addSubtask();
    else if (action === 'sub-toggle') {
      const sub = subtasks.find((item) => item.id === el.dataset.sid);
      if (sub) sub.done = !sub.done;
      renderSubtasks();
    } else if (action === 'sub-remove') {
      subtasks = subtasks.filter((item) => item.id !== el.dataset.sid);
      renderSubtasks();
    } else if (action === 'move') submit({ thenMove: true });
  });
  footer.addEventListener('click', (event) => {
    if (event.target.closest('[data-editor="delete"]')) remove();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submit();
  });

  let saving = false;

  async function submit({ thenMove = false } = {}) {
    if (saving) return;
    const title = titleInput.value.trim();
    if (!title) {
      titleError.hidden = false;
      titleInput.focus();
      return;
    }
    const kind = isRecall ? null : value('repeat') || (recurrence ? repeatKind : 'none');
    const days = [...form.querySelectorAll('input[name="repeatDay"]:checked')].map((input) => Number(input.value)).sort((a, b) => a - b);
    if (kind === 'days' && !days.length) {
      repeatError.hidden = false;
      return;
    }
    let rule = null;
    if (kind === 'daily') rule = { type: 'daily' };
    else if (kind === 'days') rule = { type: 'weekdays', days };

    const areaId = value('area') || null;
    const fields = {
      title,
      areaId,
      courseId: areaId && areaId === universityId ? value('course') || null : null,
      trackId: trackField ? value('track') || null : base.trackId ?? null,
      estimateMin: parseMinutes(estimateInput.value),
      firstStep: firstStepInput.value.trim(),
      whenWhere: whenWhereInput.value.trim(),
      notes: notesInput.value.trim(),
      subtasks,
    };

    // The Top-3 limit: a 4th priority must replace one of the day's current priorities.
    const day = dayOfTask();
    const changes = [];
    fields.isPriority = Boolean(day) && priorityInput.checked;
    if (fields.isPriority && !existing?.isPriority) {
      const current = prioritiesOn(getState().tasks, day).filter((task) => task.id !== existing?.id);
      if (current.length >= settings.top3Limit) {
        const replaceId = value('replace');
        if (!replaceId) {
          syncPriority();
          replaceBox.querySelector('input')?.focus();
          return;
        }
        changes.push({ id: replaceId, patch: { isPriority: false } });
      }
    }

    saving = true;
    try {
      await closeSheet();
      if (existing) await saveExisting(fields, changes, rule, thenMove);
      else await saveNew(fields, changes, rule);
    } catch (error) {
      console.error(error);
      showToast(t('toast.saveFailed'));
    }
  }

  async function saveExisting(fields, changes, rule, thenMove) {
    const recurrenceFields = {
      title: fields.title, areaId: fields.areaId, courseId: fields.courseId, estimateMin: fields.estimateMin,
    };
    // This occurrence stays as a one-off when the repetition stops or no longer covers its day,
    // so the task being edited never disappears.
    const detach = recurrence && !isRecall && (!rule || !occursOn(rule, existing.occurrenceDate));
    if (detach) Object.assign(fields, { recurrenceId: null, occurrenceDate: null });
    await updateTasks([...changes, { id: existing.id, patch: fields }]);
    if (recurrence && !isRecall) {
      await saveRecurrence(touch(recurrence, rule ? { ...recurrenceFields, rule, active: true } : { active: false }));
    } else if (!recurrence && rule && existing.date) {
      const created = newRecurrence({ ...recurrenceFields, rule }, { today: existing.date > today ? existing.date : today });
      if (occursOn(rule, existing.date)) {
        await updateTasks([{ id: existing.id, patch: { recurrenceId: created.id, occurrenceDate: existing.date } }]);
      }
      await saveRecurrence(created);
    }
    if (thenMove) openMoveSheet(existing.id);
    else showToast(t('toast.saved'));
  }

  async function saveNew(fields, changes, rule) {
    let target = decodeTarget(value('placement'));
    if (rule && !target.date) target = { date: today };
    let created = null;
    const link = {};
    if (rule) {
      created = newRecurrence({
        title: fields.title, areaId: fields.areaId, courseId: fields.courseId, estimateMin: fields.estimateMin, rule,
      }, { today: target.date });
      if (occursOn(rule, target.date)) Object.assign(link, { recurrenceId: created.id, occurrenceDate: target.date });
    }
    if (changes.length) await updateTasks(changes);
    // The task goes first so creating the recurrence finds this occurrence and does not add a twin.
    const task = await addTask({ ...fields, ...link, ...targetPlacement(target) });
    if (created) await saveRecurrence(created);
    showToast(t('toast.added', { place: placeLabel(target, today, settings.weekStart) }),
      created ? {} : { undo: () => deleteTask(task.id) });
    maybeRequestPersist();
  }

  async function remove() {
    try {
      await closeSheet();
      await deleteTask(existing.id);
      showToast(t('toast.deleted'), { undo: () => restoreTask(existing) });
    } catch (error) {
      console.error(error);
      showToast(t('toast.saveFailed'));
    }
  }

  const focusTargets = { title: titleInput, firstStep: firstStepInput, whenWhere: whenWhereInput, subtask: subtaskInput };
  syncRepeat();
  return openSheet({
    title: existing ? t('editor.editTitle') : t('editor.newTitle'),
    body: form,
    footer,
    focus: focusTargets[focus ?? (existing ? '' : 'title')] ?? null,
  });
}
