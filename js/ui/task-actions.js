import { h, onAction } from './dom.js';
import { t } from '../i18n/index.js';
import { getState } from '../store.js';
import { addDays } from '../dates.js';
import { canAddPriority, prioritiesOn } from '../logic/priority.js';
import { findTask, moveTask, restoreTask, setTaskDone, skipTask, updateTask, updateTasks } from '../models/tasks.js';
import { openSheet, closeSheet } from './sheet.js';
import { safely, showToast } from './toast.js';

// Task row actions, registered once for every screen (rows only carry data-action + data-id).
// The editors, the move sheet, the menu and the focus screen load on demand, which keeps startup small.

const failSafe = (promise) => promise.catch((error) => {
  console.error(error);
  showToast(t('common.loadError'));
});

export const openEditor = (options) => failSafe(import('./task-editor.js').then((m) => m.openTaskEditor(options)));
export const openMove = (id) => failSafe(import('./move-sheet.js').then((m) => m.openMoveSheet(id)));
export const openFocusSetup = (options) => failSafe(import('./focus.js').then((m) => m.openFocusSetup(options)));
export const quickStart = (id) => failSafe(import('./focus.js').then((m) => m.quickStart(id)));
const openManualSession = (options) => failSafe(import('./focus.js').then((m) => m.openManualSession(options)));
const openFocusOverlay = () => failSafe(import('./focus.js').then((m) => m.openOverlay()));

function haptic() {
  if (getState().settings?.hapticsEnabled && navigator.vibrate) navigator.vibrate(12);
}

async function toggleDone(id) {
  const before = findTask(id);
  if (!before) return;
  const done = before.status !== 'done';
  await setTaskDone(id, done);
  if (done) {
    haptic();
    showToast(t('toast.done'), { undo: () => restoreTask(before) });
  }
}

// A priority asks for a first step and a when/where; that prompt opens right after the star.
function promptPlan(id) {
  const task = findTask(id);
  if (task && (!task.firstStep || !task.whenWhere)) {
    openEditor({ id, focus: task.firstStep ? 'whenWhere' : 'firstStep', priorityPrompt: true });
  }
}

function openReplacePriority(task, current) {
  const list = h('div', { class: 'choices' }, current.map((item) => h('button', { class: 'choice', type: 'button', 'data-id': item.id },
    h('span', { class: 'choice-label', dir: 'auto' }, item.title),
    h('span', { class: 'choice-hint' }, t('priority.replaceHint')))));
  list.addEventListener('click', safely(async (event) => {
    const button = event.target.closest('.choice');
    if (!button) return;
    await closeSheet();
    await updateTasks([{ id: button.dataset.id, patch: { isPriority: false } }, { id: task.id, patch: { isPriority: true } }]);
    showToast(t('priority.replaced'));
    promptPlan(task.id);
  }));
  return openSheet({
    title: t('priority.limitTitle', { n: current.length }),
    body: h('div', null, h('p', { class: 'sheet-intro' }, t('priority.limitText')), list),
  });
}

export async function togglePriority(id) {
  const task = findTask(id);
  if (!task?.date) return;
  if (task.isPriority) {
    await updateTask(id, { isPriority: false });
    return;
  }
  const { tasks, settings } = getState();
  if (canAddPriority(tasks, task.date, settings.top3Limit)) {
    await updateTask(id, { isPriority: true });
    promptPlan(id);
  } else {
    openReplacePriority(task, prioritiesOn(tasks, task.date));
  }
}

// The quick buttons on the «من أيام سابقة» card: to today, to tomorrow, or skip a recurring one.
async function quickTriage(id, target) {
  const before = findTask(id);
  if (!before) return;
  const { today } = getState();
  if (target === 'skip') {
    await skipTask(id);
    showToast(t('toast.skipped'), { undo: () => restoreTask(before) });
    return;
  }
  const tomorrow = target === 'tomorrow';
  await moveTask(id, { date: tomorrow ? addDays(today, 1) : today });
  showToast(t('toast.moved', { place: tomorrow ? t('place.tomorrow') : t('place.today') }), { undo: () => restoreTask(before) });
}

export function initTaskActions() {
  onAction('task-toggle', safely((el) => toggleDone(el.dataset.id)));
  onAction('task-star', safely((el) => togglePriority(el.dataset.id)));
  onAction('task-move', (el) => openMove(el.dataset.id));
  onAction('task-edit', (el) => openEditor({ id: el.dataset.id }));
  onAction('task-triage', safely((el) => quickTriage(el.dataset.id, el.dataset.target)));
  onAction('task-focus', (el) => openFocusSetup({ taskId: el.dataset.id }));
  onAction('task-more', (el) => failSafe(import('./task-menu.js').then((m) => m.openTaskMenu(el.dataset.id, {
    quick: quickStart,
    focus: (id) => openFocusSetup({ taskId: id }),
    priority: togglePriority,
    move: openMove,
    edit: (id) => openEditor({ id }),
  }))));
  onAction('focus-setup', () => openFocusSetup());
  onAction('focus-manual', () => openManualSession());
  onAction('focus-open', () => openFocusOverlay());
}
