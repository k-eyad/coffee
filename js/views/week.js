import { h, onAction, setChildren } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { getState, subscribe } from '../store.js';
import { addDays, startOfWeek, weekDays } from '../dates.js';
import { byCreated, inboxTasks, isOpen, isPlanned, tasksOnDay, weekBacklog } from '../logic/tasks.js';
import { availableMinutes, capacityOf } from '../logic/capacity.js';
import { budgetRows, minutesByArea, plannedByArea, sessionsInWeek, studyMix } from '../logic/budget.js';
import { dayLogFor } from '../models/reviews.js';
import { ensureOccurrences } from '../models/recurrences.js';
import { taskRow } from '../ui/task-row.js';
import { addButton, taskSection } from '../ui/components.js';
import { formatDayShort, formatMinutes, formatWeekRange, periodLabel } from '../ui/format.js';

// «الأسبوع»: Saturday to Friday: time per area against the budget, the week's backlog (no day yet),
// the inbox, and seven collapsible days with their load against capacity.

const priorityFirst = (a, b) => Number(b.isPriority) - Number(a.isPriority) || byCreated(a, b);

// One area: actual focus time against its budget for the current period mode; a mark for the plan.
function budgetRow(row, weekSessions) {
  const { area, budget, actual, planned, isCap, status } = row;
  const hasBar = budget !== null && budget > 0;
  let numbers;
  // A zero ceiling (خارج الخطة) just shows its minutes; a zero target means "not this period".
  if (budget === null || (budget === 0 && isCap)) numbers = formatMinutes(actual);
  else if (budget === 0 && actual === 0) numbers = t('budget.none');
  else numbers = t('budget.of', { actual: formatMinutes(actual), budget: formatMinutes(budget) });
  const fill = h('span', { class: 'bar-fill' });
  const plan = h('span', { class: 'bar-plan' });
  if (hasBar) {
    fill.style.inlineSize = `${Math.min(actual / budget, 1) * 100}%`;
    plan.style.insetInlineStart = `${Math.min(planned / budget, 1) * 100}%`;
  }
  const dot = h('span', { class: 'task-dot', 'aria-hidden': 'true' });
  dot.style.backgroundColor = area.color;
  const mix = area.key === 'university' ? studyMix(weekSessions, area.id) : null;
  const notes = [
    planned > 0 && t('budget.planned', { time: formatMinutes(planned) }),
    mix && mix.activeShare !== null && t('budget.activeShare', { n: Math.round(mix.activeShare * 100) }),
  ].filter(Boolean);
  return h('li', { class: `budget-row is-${status}${area.key === 'offplan' && actual > 0 ? ' is-offplan' : ''}` },
    h('div', { class: 'budget-top' },
      dot,
      h('span', { class: 'budget-name', dir: 'auto' }, area.name),
      isCap && h('span', { class: 'badge' }, t('areas.cap')),
      h('span', { class: 'budget-numbers' }, numbers)),
    hasBar && h('div', { class: 'bar', 'aria-hidden': 'true' }, fill, planned > 0 && plan),
    notes.length > 0 && h('p', { class: 'budget-note' }, notes.join(' · ')));
}

function budgetSection(state, weekKey) {
  const weekSessions = sessionsInWeek(state.sessions, weekKey, state.settings.dayStartHour);
  const actual = minutesByArea(weekSessions);
  const rows = budgetRows(state.areas, { actual, planned: plannedByArea(state.tasks, weekKey) }, state.settings.periodMode);
  const unassigned = actual.get(null) ?? 0;
  return h('section', { class: 'card budget' },
    h('div', { class: 'section-head' },
      h('h2', null, t('budget.title')),
      h('span', { class: 'section-count' }, periodLabel(state.settings.periodMode))),
    rows.length
      ? h('ul', { class: 'budget-list' }, rows.map((row) => budgetRow(row, weekSessions)))
      : h('p', { class: 'section-empty' }, t('budget.noAreas')),
    unassigned > 0 && h('p', { class: 'budget-note' }, t('budget.unassigned', { time: formatMinutes(unassigned) })),
    h('button', { class: 'link-btn', type: 'button', 'data-action': 'focus-manual' }, t('budget.logManual')));
}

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
        ? h('ul', { class: 'task-list' }, dayTasks.map((task) => taskRow(task, { areas: state.areas, courses: state.courses, tracks: state.tracks })))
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
      budgetSection(state, weekKey),
      h('a', { class: 'link-card', href: '#/inbox', 'data-action': 'open', 'data-route': 'inbox' },
        icon('inbox'),
        h('span', { class: 'link-card-label' }, t('week.inbox')),
        inboxCount > 0 && h('span', { class: 'count' }, String(inboxCount)),
        icon('chevron')),
      taskSection({
        title: t('week.backlog'),
        count: backlog.length ? String(backlog.length) : null,
        rows: backlog.map((task) => taskRow(task, { areas: state.areas, courses: state.courses, tracks: state.tracks })),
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
