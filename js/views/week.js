import { h, onAction, setChildren } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { getState, subscribe } from '../store.js';
import { addDays, startOfWeek, weekDays } from '../dates.js';
import { byCreated, inboxTasks, isOpen, isPlanned, tasksOnDay, weekBacklog } from '../logic/tasks.js';
import { availableMinutes, capacityOf } from '../logic/capacity.js';
import { dayLogFor } from '../models/reviews.js';
import { ensureOccurrences } from '../models/recurrences.js';
import { taskRow } from '../ui/task-row.js';
import { addButton, taskSection } from '../ui/components.js';
import { formatDayShort, formatMinutes, formatWeekRange } from '../ui/format.js';

// «الأسبوع»: Saturday to Friday, the week's backlog (no day yet), the inbox, and seven collapsible
// days with their load against capacity. Tasks move through the move sheet.

const priorityFirst = (a, b) => Number(b.isPriority) - Number(a.isPriority) || byCreated(a, b);

export function mount(root) {
  const { today, settings } = getState();
  let weekKey = startOfWeek(today, settings.weekStart);
  const open = new Set([today]);

  const refresh = () => {
    render();
    ensureOccurrences(weekDays(weekKey)).catch(console.error);
  };
  const offs = [
    onAction('week-prev', () => {
      weekKey = addDays(weekKey, -7);
      refresh();
    }),
    onAction('week-next', () => {
      weekKey = addDays(weekKey, 7);
      refresh();
    }),
    onAction('week-current', () => {
      const state = getState();
      weekKey = startOfWeek(state.today, state.settings.weekStart);
      refresh();
    }),
  ];
  // <details> toggles don't bubble; listen in the capture phase to remember which days are open.
  const onToggle = (event) => {
    const el = event.target;
    if (!(el instanceof HTMLDetailsElement) || !el.dataset.day) return;
    if (el.open) open.add(el.dataset.day);
    else open.delete(el.dataset.day);
  };
  root.addEventListener('toggle', onToggle, true);

  function daySection(day, state) {
    const dayTasks = tasksOnDay(state.tasks, day).filter(isPlanned).sort(priorityFirst);
    const capacity = capacityOf(dayTasks, availableMinutes(day, state.settings, dayLogFor(day, state.dayLogs)));
    const openCount = dayTasks.filter(isOpen).length;
    const isToday = day === state.today;
    const isPast = day < state.today;
    return h('details', { class: `day${isToday ? ' is-today' : ''}${isPast ? ' is-past' : ''}`, 'data-day': day, open: open.has(day) },
      h('summary', { class: 'day-summary' },
        h('span', { class: 'day-name' }, formatDayShort(day)),
        isToday && h('span', { class: 'chip chip-small' }, t('day.today')),
        h('span', { class: `day-load is-${capacity.level}` }, t('week.load', {
          planned: formatMinutes(capacity.planned),
          available: formatMinutes(capacity.available),
        })),
        h('span', { class: 'day-count', title: t('week.openCount', { n: openCount }) }, String(openCount)),
        icon('chevronDown')),
      dayTasks.length
        ? h('ul', { class: 'task-list' }, dayTasks.map((task) => taskRow(task, { areas: state.areas, courses: state.courses, star: !isPast })))
        : h('p', { class: 'section-empty' }, t('week.dayEmpty')),
      !isPast && addButton(t('week.addToDay'), { 'data-action': 'capture-day', 'data-day': day }));
  }

  function render() {
    const state = getState();
    const currentWeek = startOfWeek(state.today, state.settings.weekStart);
    const backlog = weekBacklog(state.tasks, weekKey).sort(byCreated);
    const inboxCount = inboxTasks(state.tasks).length;
    setChildren(root,
      h('header', { class: 'page-header' }, h('h1', null, t('nav.week'))),
      h('div', { class: 'week-nav' },
        h('button', { class: 'icon-btn', type: 'button', 'data-action': 'week-prev', 'aria-label': t('week.prev') }, icon('back')),
        h('p', { class: 'week-range' }, formatWeekRange(weekKey)),
        h('button', { class: 'icon-btn', type: 'button', 'data-action': 'week-next', 'aria-label': t('week.next') }, icon('chevron')),
        weekKey !== currentWeek && h('button', { class: 'chip chip-button', type: 'button', 'data-action': 'week-current' }, t('week.current'))),
      h('a', { class: 'link-card', href: '#/inbox', 'data-action': 'open', 'data-route': 'inbox' },
        icon('inbox'),
        h('span', { class: 'link-card-label' }, t('week.inbox')),
        inboxCount > 0 && h('span', { class: 'count' }, String(inboxCount)),
        icon('chevron')),
      taskSection({
        title: t('week.backlog'),
        count: backlog.length ? String(backlog.length) : null,
        rows: backlog.map((task) => taskRow(task, { areas: state.areas, courses: state.courses })),
        empty: t('week.backlogEmpty'),
        footer: addButton(t('week.addToWeek'), { 'data-action': 'capture-week', 'data-week': weekKey }),
      }),
      h('div', { class: 'days' }, weekDays(weekKey).map((day) => daySection(day, state))),
    );
  }

  const unsubscribe = subscribe(render);
  refresh();
  return () => {
    unsubscribe();
    root.removeEventListener('toggle', onToggle, true);
    offs.forEach((off) => off());
  };
}
