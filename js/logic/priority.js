import { isLive, isPlanned } from './tasks.js';

// Priorities are a per-day decision: at most `limit` (default 3) tasks of one day, done ones included.

export function prioritiesOn(tasks, day) {
  return tasks.filter((task) => isLive(task) && task.date === day && task.isPriority && isPlanned(task));
}

export function canAddPriority(tasks, day, limit) {
  return prioritiesOn(tasks, day).length < limit;
}
