import { uuid, nowIso } from '../ids.js';
import { getState } from '../store.js';
import { newTask } from '../logic/tasks.js';
import { missingOccurrences, occurrenceFields, staleOccurrences } from '../logic/recurrence.js';
import { saveAll, softDelete, touch } from './repo.js';

export function newRecurrence(fields, { today }) {
  const now = nowIso();
  return {
    id: uuid(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    title: '',
    areaId: null,
    courseId: null,
    rule: { type: 'daily' },
    estimateMin: null,
    active: true,
    startDate: today,
    kind: 'custom', // 'recall' for the course recall tasks
    ...fields,
  };
}

// Creates the missing occurrence tasks for these days, in one transaction (idempotent).
export async function ensureOccurrences(days) {
  const { recurrences, tasks, today } = getState();
  const missing = missingOccurrences(recurrences, tasks, days, today);
  if (!missing.length) return;
  const now = nowIso();
  await saveAll(missing.map(({ recurrence, day }) => ({
    store: 'tasks',
    record: newTask(occurrenceFields(recurrence, day), { id: uuid(), now }),
  })));
}

// Saves a recurrence and keeps its open occurrences (from today on) in line with it:
// occurrences the new rule no longer covers are removed, the others take the new title and estimate.
export async function saveRecurrence(recurrence) {
  const { tasks, today } = getState();
  const stale = new Set(staleOccurrences(recurrence, tasks, today).map((task) => task.id));
  const entries = [{ store: 'recurrences', record: recurrence }];
  for (const task of tasks) {
    if (task.recurrenceId !== recurrence.id || task.deletedAt || task.status !== 'todo') continue;
    if (stale.has(task.id)) {
      entries.push({ store: 'tasks', record: softDelete(task) });
      continue;
    }
    const synced = task.date === task.occurrenceDate && task.occurrenceDate >= today;
    const fields = {
      title: recurrence.title,
      estimateMin: recurrence.estimateMin,
      areaId: recurrence.areaId,
      courseId: recurrence.courseId,
    };
    if (synced && Object.entries(fields).some(([key, value]) => task[key] !== value)) {
      entries.push({ store: 'tasks', record: touch(task, fields) });
    }
  }
  await saveAll(entries);
  if (recurrence.active) await ensureOccurrences([today]);
}
