import { startOfWeek } from '../dates.js';

// Pure task helpers. Status: 'todo' | 'done' | 'dropped' | 'skipped'.
// 'skipped' is a recurring occurrence the user chose not to do this time (never a deferral).
// Placement: a day (date), a week without a day (weekKey = that week's Saturday), or the inbox (neither).

export const isLive = (record) => !record.deletedAt;

export const isOpen = (task) => task.status === 'todo';

// Counts toward a day's plan (capacity, priorities): still to do, or already done.
export const isPlanned = (task) => task.status === 'todo' || task.status === 'done';

export const isInbox = (task) => !task.date && !task.weekKey;

export const placement = (task) => ({
  date: task.date ?? null,
  weekKey: task.date ? null : task.weekKey ?? null,
});

export function newTask(fields, { id, now }) {
  const task = {
    id,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    title: '',
    areaId: null,
    trackId: null,
    courseId: null,
    date: null,
    weekKey: null,
    status: 'todo',
    isPriority: false,
    estimateMin: null,
    firstStep: '',
    whenWhere: '',
    subtasks: [],
    notes: '',
    recurrenceId: null,
    occurrenceDate: null,
    deferCount: 0,
    history: [],
    doneAt: null,
    droppedReason: null,
    ...fields,
  };
  if (task.date) task.weekKey = null;
  task.history = [{ at: now, action: 'create', to: placement(task) }];
  return task;
}

export function tasksOnDay(tasks, day) {
  return tasks.filter((task) => isLive(task) && task.date === day);
}

export function inboxTasks(tasks) {
  return tasks.filter((task) => isLive(task) && isOpen(task) && isInbox(task));
}

export function weekBacklog(tasks, weekKey) {
  return tasks.filter((task) => isLive(task) && isOpen(task) && !task.date && task.weekKey === weekKey);
}

// Unfinished work from earlier days or weeks. Nothing moves on its own: the user triages it.
export function overdueTasks(tasks, today, weekStart) {
  const thisWeek = startOfWeek(today, weekStart);
  return tasks.filter((task) => isLive(task) && isOpen(task)
    && ((task.date && task.date < today) || (!task.date && task.weekKey && task.weekKey < thisWeek)));
}

export function byCreated(a, b) {
  if (a.createdAt === b.createdAt) return 0;
  return a.createdAt < b.createdAt ? -1 : 1;
}
