import { h } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';
import { deleteTask, findTask, restoreTask } from '../models/tasks.js';
import { openSheet, closeSheet } from './sheet.js';
import { showToast } from './toast.js';

// «⋯» on a task row: every action in one place, so each gesture has a tap equivalent.
// actions: { quick, focus, priority, move, edit } — each receives the task id.
export function openTaskMenu(id, actions) {
  const task = findTask(id);
  if (!task) return undefined;
  const open = task.status === 'todo';
  const items = [
    open && ['quick', 'play', t('menu.quick')],
    open && ['focus', 'timer', t('menu.focus')],
    open && task.date && ['priority', task.isPriority ? 'starFilled' : 'star', task.isPriority ? t('menu.unpriority') : t('menu.priority')],
    open && ['move', 'move', t('menu.move')],
    ['edit', 'edit', t('menu.edit')],
    ['delete', 'trash', t('menu.delete')],
  ].filter(Boolean);
  const list = h('div', { class: 'menu' }, items.map(([key, iconName, label]) => h('button', {
    class: `menu-item${key === 'quick' ? ' is-primary' : ''}`, type: 'button', 'data-menu': key,
  }, icon(iconName), h('span', null, label))));
  list.addEventListener('click', async (event) => {
    const el = event.target.closest('[data-menu]');
    if (!el) return;
    await closeSheet();
    const key = el.dataset.menu;
    try {
      if (key === 'delete') {
        await deleteTask(id);
        showToast(t('toast.deleted'), { undo: () => restoreTask(task) });
      } else {
        await actions[key]?.(id);
      }
    } catch (error) {
      console.error(error);
      showToast(t('toast.saveFailed'));
    }
  });
  return openSheet({ title: task.title, body: list });
}
