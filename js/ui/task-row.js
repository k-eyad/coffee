import { h } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';
import { formatDayShort, formatMinutes } from './format.js';
import { isOftenDeferred } from '../logic/triage.js';

// One task line: checkbox, title, meta (area/course color, estimate, priority star, deferral badge),
// ▶ start a focus session, ⋯ all actions (start 5 minutes, priority, move, edit, delete).
// The buttons carry data-action; their handlers live in ui/task-actions.js.
// options: { areas, courses, tracks, details (first step + when/where), showDate, actions }
export function taskRow(task, { areas = [], courses = [], tracks = [], details = false, showDate = false, actions = true } = {}) {
  const done = task.status === 'done';
  const area = areas.find((item) => item.id === task.areaId);
  const course = courses.find((item) => item.id === task.courseId);
  const track = tracks.find((item) => item.id === task.trackId);
  const meta = [];
  const color = course?.color ?? area?.color;
  if (task.isPriority) meta.push(h('span', { class: 'meta-icon meta-star', title: t('task.priority') }, icon('starFilled')));
  if (color) {
    const dot = h('span', { class: 'task-dot', 'aria-hidden': 'true' });
    dot.style.backgroundColor = color;
    meta.push(dot);
  }
  if (course || area) meta.push(h('span', null, (course ?? area).name));
  if (track) meta.push(h('span', { class: 'with-icon meta-track' }, icon('flag'), h('span', { dir: 'auto' }, track.name)));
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
    actions && !done && h('button', {
      class: 'icon-btn play', type: 'button', 'aria-label': t('task.start', { title: task.title }),
      'data-action': 'task-focus', 'data-id': task.id,
    }, icon('play')),
    actions && h('button', {
      class: 'icon-btn', type: 'button', 'aria-label': t('task.more', { title: task.title }),
      'data-action': 'task-more', 'data-id': task.id,
    }, icon('more')));
}
