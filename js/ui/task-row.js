import { h } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';
import { formatDayShort, formatMinutes } from './format.js';
import { isOftenDeferred } from '../logic/triage.js';

// One task line: checkbox, title, area/course color, estimate, deferral badge, star and move.
// Its buttons use data-action; the handlers live in ui/task-actions.js.
// options: { areas, courses, star, move, details (first step + when/where), showDate }
export function taskRow(task, { areas = [], courses = [], star = false, move = true, details = false, showDate = false } = {}) {
  const done = task.status === 'done';
  const area = areas.find((item) => item.id === task.areaId);
  const course = courses.find((item) => item.id === task.courseId);
  const meta = [];
  const color = course?.color ?? area?.color;
  if (color) {
    const dot = h('span', { class: 'task-dot', 'aria-hidden': 'true' });
    dot.style.backgroundColor = color;
    meta.push(dot);
  }
  if (course || area) meta.push(h('span', null, (course ?? area).name));
  if (showDate && task.date) meta.push(h('span', null, formatDayShort(task.date)));
  if (task.estimateMin) meta.push(h('span', null, formatMinutes(task.estimateMin)));
  if (task.subtasks?.length) {
    const doneCount = task.subtasks.filter((sub) => sub.done).length;
    meta.push(h('span', null, t('task.subtasks', { done: doneCount, total: task.subtasks.length })));
  }
  if (task.recurrenceId) meta.push(h('span', { class: 'meta-icon', title: t('task.recurring') }, icon('repeat')));
  if (task.deferCount > 0) {
    const often = isOftenDeferred(task);
    meta.push(h('span', { class: `badge${often ? ' badge-warn' : ''}` },
      often ? t('task.oftenDeferred') : t('task.deferred', { n: task.deferCount })));
  }

  return h('li', { class: `task${done ? ' is-done' : ''}${task.isPriority ? ' is-priority' : ''}` },
    h('button', {
      class: 'check', type: 'button', role: 'checkbox', 'aria-checked': String(done),
      'aria-label': t('task.toggle', { title: task.title }), 'data-action': 'task-toggle', 'data-id': task.id,
    }, icon('check')),
    h('button', { class: 'task-main', type: 'button', 'data-action': 'task-edit', 'data-id': task.id },
      h('span', { class: 'task-title', dir: 'auto' }, task.title),
      meta.length > 0 && h('span', { class: 'task-meta' }, meta),
      details && task.firstStep && h('span', { class: 'task-detail', dir: 'auto' }, t('task.firstStepLine', { text: task.firstStep })),
      details && task.whenWhere && h('span', { class: 'task-detail', dir: 'auto' }, t('task.whenWhereLine', { text: task.whenWhere }))),
    star && task.date && h('button', {
      class: `icon-btn star${task.isPriority ? ' is-on' : ''}`, type: 'button', 'aria-pressed': String(task.isPriority),
      'aria-label': t('task.priorityToggle', { title: task.title }), 'data-action': 'task-star', 'data-id': task.id,
    }, icon(task.isPriority ? 'starFilled' : 'star')),
    move && !done && h('button', {
      class: 'icon-btn', type: 'button', 'aria-label': t('task.move', { title: task.title }),
      'data-action': 'task-move', 'data-id': task.id,
    }, icon('move')));
}
