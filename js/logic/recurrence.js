import { addDays, weekday } from '../dates.js';
import { isLive } from './tasks.js';

// Recurring tasks. rule: { type: 'daily' } or { type: 'weekdays', days: [0–6] } (0 = Sunday).
// Occurrences are created lazily, one task per (recurrence, occurrenceDate).

export function occursOn(rule, day) {
  if (rule?.type === 'daily') return true;
  if (rule?.type === 'weekdays') return Array.isArray(rule.days) && rule.days.includes(weekday(day));
  return false;
}

export const occurrenceKey = (recurrenceId, day) => `${recurrenceId}|${day}`;

// The (recurrence, day) pairs that still need a task. Idempotent: an existing task for the same
// recurrence and occurrence date blocks a new one, even if it was moved, done, skipped or deleted.
// Only today and later days are filled, and never days before the recurrence started.
export function missingOccurrences(recurrences, tasks, days, today) {
  const seen = new Set(tasks.filter((task) => task.recurrenceId)
    .map((task) => occurrenceKey(task.recurrenceId, task.occurrenceDate)));
  const missing = [];
  for (const recurrence of recurrences) {
    if (!isLive(recurrence) || !recurrence.active) continue;
    for (const day of days) {
      if (day < today || day < recurrence.startDate || !occursOn(recurrence.rule, day)) continue;
      const key = occurrenceKey(recurrence.id, day);
      if (seen.has(key)) continue;
      seen.add(key);
      missing.push({ recurrence, day });
    }
  }
  return missing;
}

export function occurrenceFields(recurrence, day) {
  return {
    title: recurrence.title,
    areaId: recurrence.areaId ?? null,
    courseId: recurrence.courseId ?? null,
    estimateMin: recurrence.estimateMin ?? null,
    date: day,
    recurrenceId: recurrence.id,
    occurrenceDate: day,
  };
}

// Open occurrences the recurrence no longer wants: after a rule change, those from today on that the
// new rule skips; after stopping, those after today (today's stays, the user may still do it).
// Occurrences the user moved to another day are left alone.
export function staleOccurrences(recurrence, tasks, today) {
  const from = recurrence.active ? today : addDays(today, 1);
  return tasks.filter((task) => isLive(task)
    && task.recurrenceId === recurrence.id
    && task.status === 'todo'
    && task.date === task.occurrenceDate
    && task.occurrenceDate >= from
    && (!recurrence.active || !occursOn(recurrence.rule, task.occurrenceDate)));
}
