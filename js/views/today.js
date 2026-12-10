import { h, onAction, setChildren } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { getState, subscribe } from '../store.js';
import { dayKey, diffDays } from '../dates.js';
import { byCreated, overdueTasks, tasksOnDay } from '../logic/tasks.js';
import { availableMinutes, capacityOf, dayTypeOf } from '../logic/capacity.js';
import { isOftenDeferred } from '../logic/triage.js';
import { needsBackupReminder } from '../logic/backup.js';
import { activeTrack, nextTrackTask } from '../logic/tracks.js';
import { doneCount, englishDayFor } from '../logic/routine.js';
import { DEFAULT_NEW_PER_DAY, dueSummary } from '../logic/queue.js';
import { PERIOD_MODES } from '../models/seed.js';
import { areaByKey } from '../models/areas.js';
import { dayLogFor, setDayType } from '../models/reviews.js';
import { updateSettings } from '../models/settings.js';
import { taskRow } from '../ui/task-row.js';
import { routineRows } from '../ui/english-row.js';
import { capacityBar } from '../ui/capacity.js';
import { addButton, taskSection } from '../ui/components.js';
import { openChoiceSheet } from '../ui/choice-sheet.js';
import { mountInstallSlot } from '../ui/install.js';
import { safely } from '../ui/toast.js';
import { daysAgo, formatDayLong, formatDayShort, formatMinutes, periodLabel } from '../ui/format.js';

// «اليوم»: earlier unfinished work first (triage), then the capacity bar, the day's priorities,
// its tasks and recurring tasks, today's English and the active track. Morning planning and the
// evening shutdown arrive in Phase 5.

function header(state, dayLog) {
  const type = dayTypeOf(state.today, state.settings, dayLog);
  return h('header', { class: 'today-header' },
    h('p', { class: 'eyebrow' }, t('nav.today')),
    h('h1', null, formatDayLong(state.today)),
    h('div', { class: 'chip-row' },
      h('button', { class: 'chip chip-button', type: 'button', 'data-action': 'today-day-type' },
        type ? `${type.name} · ${formatMinutes(type.minutes)}` : t('today.noDayType'), icon('chevronDown')),
      h('button', { class: 'chip chip-button', type: 'button', 'data-action': 'today-period' },
        periodLabel(state.settings.periodMode), icon('chevronDown')),
      h('button', { class: 'chip chip-accent', type: 'button', 'data-action': 'focus-setup' }, icon('timer'), t('today.focus'))));
}

// «المسار النشط»: the active self-study track and its next step.
function trackSection(state, rowOptions) {
  const track = activeTrack(state.tracks);
  if (!track) return null;
  const next = nextTrackTask(state.tasks, track.id);
  return h('section', { class: 'task-section' },
    h('div', { class: 'section-head' },
      h('h2', null, t('today.track')),
      h('a', { class: 'section-link', href: '#/tracks', 'data-action': 'open', 'data-route': 'tracks', dir: 'auto' }, track.name)),
    next
      ? h('ul', { class: 'task-list' }, taskRow(next, { ...rowOptions, showDate: next.date !== state.today }))
      : h('p', { class: 'section-empty' }, t('today.trackEmpty')),
    !next && addButton(t('today.trackAdd'), { 'data-action': 'capture-track', 'data-track': track.id, 'data-area': areaByKey('tech')?.id ?? '' }));
}

// «الإنجليزية اليوم»: the three routine parts with their timers, and the words due for review.
function englishSection({ englishDays, vocab, settings, today }) {
  const day = englishDayFor(englishDays, today);
  const due = dueSummary(vocab ?? [], today, settings.newCardsPerDay ?? DEFAULT_NEW_PER_DAY).total;
  return h('section', { class: 'task-section' },
    h('div', { class: 'section-head' },
      h('h2', null, t('today.english')),
      h('span', { class: 'section-count' }, t('english.progress', { n: doneCount(day) })),
      h('a', { class: 'section-link', href: '#/english', 'data-action': 'tab', 'data-tab': 'english' }, t('today.englishOpen'))),
    routineRows(day, settings, { vocab: due > 0 && t('english.due', { n: due }) }));
}

function backupNotice({ meta, settings, tasks, today }) {
  const lastBackupDay = settings.lastBackupAt ? dayKey(new Date(settings.lastBackupAt), settings.dayStartHour) : null;
  const startDay = meta?.onboardedAt ? dayKey(new Date(meta.onboardedAt), settings.dayStartHour) : null;
  const hasData = tasks.some((task) => !task.deletedAt);
  if (!needsBackupReminder({ hasData, lastBackupDay, startDay, today })) return null;
  const text = lastBackupDay
    ? t('backup.reminder', { ago: daysAgo(diffDays(lastBackupDay, today)) })
    : t('backup.never');
  return h('section', { class: 'card notice' },
    h('p', null, text),
    h('button', { class: 'btn btn-small', type: 'button', 'data-action': 'export-backup' }, icon('share'), t('backup.exportNow')));
}

function overdueCard(tasks) {
  const row = (task) => {
    const often = isOftenDeferred(task);
    return h('li', { class: 'overdue-row' },
      h('div', { class: 'overdue-text' },
        h('span', { class: 'task-title', dir: 'auto' }, task.title),
        h('span', { class: 'task-meta' },
          h('span', null, task.date ? formatDayShort(task.date) : t('overdue.lastWeek')),
          task.deferCount > 0 && h('span', { class: `badge${often ? ' badge-warn' : ''}` },
            often ? t('task.oftenDeferred') : t('task.deferred', { n: task.deferCount })))),
      h('div', { class: 'overdue-actions' },
        task.recurrenceId && h('button', { class: 'btn btn-small', type: 'button', 'data-action': 'task-triage', 'data-target': 'skip', 'data-id': task.id }, t('overdue.skip')),
        h('button', { class: 'btn btn-small', type: 'button', 'data-action': 'task-triage', 'data-target': 'today', 'data-id': task.id }, t('overdue.today')),
        !task.recurrenceId && h('button', { class: 'btn btn-small', type: 'button', 'data-action': 'task-triage', 'data-target': 'tomorrow', 'data-id': task.id }, t('overdue.tomorrow')),
        h('button', { class: 'icon-btn', type: 'button', 'data-action': 'task-move', 'data-id': task.id, 'aria-label': t('overdue.more') }, icon('move'))));
  };
  return h('section', { class: 'card overdue' },
    h('h2', null, t('overdue.title', { n: tasks.length })),
    h('p', { class: 'muted' }, t('overdue.hint')),
    h('ul', { class: 'overdue-list' }, tasks.map(row)));
}

export function mount(root) {
  const installSlot = h('div', { class: 'install-slot' });
  let showDone = false;

  const chooseDayType = () => {
    const { today, settings, dayLogs } = getState();
    const current = dayLogFor(today, dayLogs)?.dayType ?? '';
    const usual = dayTypeOf(today, settings, null);
    openChoiceSheet({
      title: t('today.dayTypeTitle'),
      intro: t('today.dayTypeHint'),
      options: [
        { value: '', label: t('today.dayTypeDefault'), hint: usual ? `${usual.name} · ${formatMinutes(usual.minutes)}` : '', selected: !current },
        ...settings.dayTypes.map((type) => ({ value: type.key, label: type.name, hint: formatMinutes(type.minutes), selected: current === type.key })),
      ],
      onChoose: safely((value) => setDayType(today, value || null)),
    });
  };

  const choosePeriod = () => {
    const { settings } = getState();
    openChoiceSheet({
      title: t('period.title'),
      intro: t('period.hint'),
      options: PERIOD_MODES.map((mode) => ({ value: mode, label: periodLabel(mode), selected: settings.periodMode === mode })),
      onChoose: safely((value) => updateSettings({ periodMode: value })),
    });
  };

  const offs = [
    onAction('today-day-type', chooseDayType),
    onAction('today-period', choosePeriod),
    onAction('today-toggle-done', () => {
      showDone = !showDone;
      render();
    }),
  ];

  function render() {
    const state = getState();
    const { today, settings, tasks, areas, courses } = state;
    const dayLog = dayLogFor(today, state.dayLogs);
    const dayTasks = tasksOnDay(tasks, today).sort(byCreated);
    const visible = dayTasks.filter((task) => task.status === 'todo' || task.status === 'done');
    const priorities = visible.filter((task) => task.isPriority);
    const open = visible.filter((task) => !task.isPriority && task.status === 'todo');
    const done = visible.filter((task) => !task.isPriority && task.status === 'done');
    const overdue = overdueTasks(tasks, today, settings.weekStart)
      .sort((a, b) => (a.date ?? a.weekKey).localeCompare(b.date ?? b.weekKey));
    const capacity = capacityOf(dayTasks, availableMinutes(today, settings, dayLog));
    const rowOptions = { areas, courses, tracks: state.tracks };
    const recurring = open.filter((task) => task.recurrenceId);

    setChildren(root,
      header(state, dayLog),
      backupNotice(state),
      installSlot,
      overdue.length > 0 && overdueCard(overdue),
      capacityBar(capacity),
      taskSection({
        title: t('today.priorities'),
        count: t('today.prioritiesCount', { n: priorities.length, limit: settings.top3Limit }),
        rows: priorities.map((task) => taskRow(task, { ...rowOptions, details: true })),
        empty: t('today.prioritiesEmpty', { limit: settings.top3Limit }),
        className: 'priorities',
      }),
      taskSection({
        title: t('today.tasks'),
        rows: open.filter((task) => !task.recurrenceId).map((task) => taskRow(task, rowOptions)),
        empty: t('today.tasksEmpty'),
        footer: addButton(t('today.add'), { 'data-action': 'capture-day', 'data-day': today }),
      }),
      recurring.length > 0 && taskSection({
        title: t('today.recurring'),
        rows: recurring.map((task) => taskRow(task, rowOptions)),
      }),
      englishSection(state),
      trackSection(state, rowOptions),
      done.length > 0 && h('section', { class: 'task-section done-section' },
        h('button', { class: 'link-btn', type: 'button', 'data-action': 'today-toggle-done', 'aria-expanded': String(showDone) },
          showDone ? t('today.doneHide') : t('today.doneShow', { n: done.length })),
        showDone && h('ul', { class: 'task-list' }, done.map((task) => taskRow(task, rowOptions)))),
    );
  }

  const unsubscribe = subscribe(render);
  const stopInstall = mountInstallSlot(installSlot, { asCard: true });
  render();
  return () => {
    unsubscribe();
    stopInstall();
    offs.forEach((off) => off());
  };
}
