import { startOfWeek } from '../dates.js';
import { placement } from './tasks.js';

// Moving, finishing, dropping and skipping tasks (pure). Every change is appended to task.history.

export const DEFER_WARNING = 3;

export const isOftenDeferred = (task) => (task.deferCount ?? 0) >= DEFER_WARNING;

// A target is { date }, { weekKey } or { inbox: true }. encode/decode turn it into a form value.
export function encodeTarget(target) {
  if (target.date) return `date:${target.date}`;
  if (target.weekKey) return `week:${target.weekKey}`;
  return 'inbox';
}

export function decodeTarget(value = 'inbox') {
  if (value.startsWith('date:')) return { date: value.slice(5) };
  if (value.startsWith('week:')) return { weekKey: value.slice(5) };
  return { inbox: true };
}

export function targetPlacement(target) {
  if (target.date) return { date: target.date, weekKey: null };
  if (target.weekKey) return { date: null, weekKey: target.weekKey };
  return { date: null, weekKey: null };
}

// Pushing work later (or back to the inbox) is a deferral; scheduling it earlier, inside its own
// week, or out of the inbox is not.
export function isDeferral(from, to, weekStart) {
  if (from.date) return to.date ? to.date > from.date : true;
  if (from.weekKey) {
    const toWeek = to.date ? startOfWeek(to.date, weekStart) : to.weekKey;
    return toWeek ? toWeek > from.weekKey : true;
  }
  return false;
}

function logged(task, entry, now) {
  return { ...task, updatedAt: now, history: [...(task.history ?? []), { at: now, ...entry }] };
}

export function moveTask(task, target, { now, weekStart }) {
  const from = placement(task);
  const to = targetPlacement(target);
  const deferred = isDeferral(from, to, weekStart);
  return {
    ...logged(task, { action: deferred ? 'defer' : 'move', from, to }, now),
    ...to,
    status: 'todo',
    // Priorities are a decision for one day; a task that changes day loses its star.
    isPriority: to.date !== null && to.date === from.date ? task.isPriority : false,
    deferCount: (task.deferCount ?? 0) + (deferred ? 1 : 0),
  };
}

export function completeTask(task, { now }) {
  return { ...logged(task, { action: 'done' }, now), status: 'done', doneAt: now };
}

export function reopenTask(task, { now }) {
  return { ...logged(task, { action: 'reopen' }, now), status: 'todo', doneAt: null, droppedReason: null };
}

export function dropTask(task, reason, { now }) {
  const clean = reason?.trim() || null;
  const entry = clean ? { action: 'drop', reason: clean } : { action: 'drop' };
  return { ...logged(task, entry, now), status: 'dropped', droppedReason: clean, isPriority: false };
}

export function skipTask(task, { now }) {
  return { ...logged(task, { action: 'skip' }, now), status: 'skipped', isPriority: false };
}
