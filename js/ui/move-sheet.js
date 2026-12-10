import { h } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';
import { getState } from '../store.js';
import { addDays, isDayKey, startOfWeek } from '../dates.js';
import { isInbox } from '../logic/tasks.js';
import { isOftenDeferred } from '../logic/triage.js';
import { dropTask, findTask, moveTask, restoreTask, skipTask } from '../models/tasks.js';
import { openSheet, closeSheet } from './sheet.js';
import { showToast } from './toast.js';
import { formatDayShort, placeLabel } from './format.js';
import { openTaskEditor } from './task-editor.js';

// «انقل»: today, tomorrow, another day, this week, next week, the inbox, skip (recurring) or drop.
// Nothing moves on its own; every move later than planned counts as a deferral.
export function openMoveSheet(id) {
  const task = findTask(id);
  if (!task) return undefined;
  const { today, settings } = getState();
  const tomorrow = addDays(today, 1);
  const thisWeek = startOfWeek(today, settings.weekStart);
  const nextWeek = addDays(thisWeek, 7);

  const option = (kind, label, iconName) => h('button', { class: 'move-option', type: 'button', 'data-move': kind },
    icon(iconName), h('span', null, label));
  const options = [
    task.date !== today && option('today', t('move.today'), 'calendar'),
    task.date !== tomorrow && option('tomorrow', t('move.tomorrow'), 'calendar'),
    option('pick', t('move.pickDay'), 'calendar'),
    (task.date || task.weekKey !== thisWeek) && option('week', t('move.thisWeek'), 'calendar'),
    task.weekKey !== nextWeek && option('next-week', t('move.nextWeek'), 'calendar'),
    !isInbox(task) && option('inbox', t('move.inbox'), 'inbox'),
    task.recurrenceId && option('skip', t('move.skip'), 'repeat'),
    option('drop', t('move.drop'), 'trash'),
  ];

  const dayChips = Array.from({ length: 12 }, (_, i) => addDays(today, i + 2))
    .filter((day) => day !== task.date)
    .map((day) => h('button', { class: 'chip', type: 'button', 'data-move': 'day', 'data-day': day }, formatDayShort(day)));
  const dateInput = h('input', { class: 'input', type: 'date', name: 'date', min: today, 'aria-label': t('move.otherDate') });
  const dayPicker = h('div', { class: 'move-panel', hidden: true },
    h('div', { class: 'chip-row' }, dayChips),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, t('move.otherDate')), dateInput));
  const reasonInput = h('input', { class: 'input', type: 'text', name: 'reason', dir: 'auto', maxlength: '200' });
  const dropPanel = h('div', { class: 'move-panel', hidden: true },
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, t('move.dropReason')), reasonInput),
    h('button', { class: 'btn btn-quiet', type: 'button', 'data-move': 'drop-confirm' }, icon('trash'), t('move.dropConfirm')));
  const warning = isOftenDeferred(task) && h('section', { class: 'notice' },
    h('p', { class: 'notice-title' }, t('move.oftenTitle', { n: task.deferCount })),
    h('p', null, t('move.oftenText')),
    h('div', { class: 'chip-row' },
      h('button', { class: 'chip chip-button', type: 'button', 'data-move': 'split' }, t('move.split')),
      h('button', { class: 'chip chip-button', type: 'button', 'data-move': 'when-where' }, t('move.whenWhere')),
      h('button', { class: 'chip chip-button', type: 'button', 'data-move': 'drop' }, t('move.dropIt'))));

  const body = h('div', { class: 'move' },
    h('p', { class: 'sheet-intro task-title', dir: 'auto' }, task.title),
    warning,
    h('div', { class: 'move-options' }, options),
    dayPicker,
    dropPanel);

  const done = async (message) => showToast(message, { undo: () => restoreTask(task) });
  const moveTo = async (target) => {
    await closeSheet();
    await moveTask(id, target);
    await done(t('toast.moved', { place: placeLabel(target, today, settings.weekStart) }));
  };

  const handle = async (kind, el) => {
    if (kind === 'today') await moveTo({ date: today });
    else if (kind === 'tomorrow') await moveTo({ date: tomorrow });
    else if (kind === 'day') await moveTo({ date: el.dataset.day });
    else if (kind === 'week') await moveTo({ weekKey: thisWeek });
    else if (kind === 'next-week') await moveTo({ weekKey: nextWeek });
    else if (kind === 'inbox') await moveTo({ inbox: true });
    else if (kind === 'pick') {
      dayPicker.hidden = !dayPicker.hidden;
      dropPanel.hidden = true;
    } else if (kind === 'drop') {
      dropPanel.hidden = false;
      dayPicker.hidden = true;
      reasonInput.focus();
    } else if (kind === 'drop-confirm') {
      await closeSheet();
      await dropTask(id, reasonInput.value);
      await done(t('toast.dropped'));
    } else if (kind === 'skip') {
      await closeSheet();
      await skipTask(id);
      await done(t('toast.skipped'));
    } else if (kind === 'split') {
      await closeSheet();
      openTaskEditor({ id, focus: 'subtask' });
    } else if (kind === 'when-where') {
      await closeSheet();
      openTaskEditor({ id, focus: 'whenWhere' });
    }
  };

  body.addEventListener('click', async (event) => {
    const el = event.target.closest('[data-move]');
    if (!el) return;
    try {
      await handle(el.dataset.move, el);
    } catch (error) {
      console.error(error);
      showToast(t('toast.saveFailed'));
    }
  });
  dateInput.addEventListener('change', () => {
    if (!isDayKey(dateInput.value) || dateInput.value < today) return;
    moveTo({ date: dateInput.value }).catch((error) => {
      console.error(error);
      showToast(t('toast.saveFailed'));
    });
  });
  reasonInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    handle('drop-confirm').catch(console.error);
  });

  return openSheet({ title: t('move.title'), body });
}
