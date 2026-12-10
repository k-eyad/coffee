import { uuid, nowIso } from '../ids.js';
import { getState } from '../store.js';
import { newTask } from '../logic/tasks.js';
import { newIdea, reviewDateFor } from '../logic/strategy.js';
import { save, saveAll, softDelete, touch } from './repo.js';

// The parking lot («الأفكار المؤجلة»): new ideas wait until the strategy lock ends.

export async function addIdea(fields) {
  const { settings, today } = getState();
  const idea = newIdea(fields, { id: uuid(), now: nowIso(), reviewAfter: reviewDateFor(settings.strategyLockUntil, today) });
  await save('ideas', idea);
  return idea;
}

export async function updateIdea(idea, patch) {
  await save('ideas', touch(idea, patch));
}

// Promotion turns the idea into an inbox task; before the review date it needs a typed reason.
export async function promoteIdea(idea, overrideReason = null) {
  const now = nowIso();
  const task = newTask({ title: idea.title, notes: idea.details ?? '' }, { id: uuid(), now });
  await saveAll([
    { store: 'tasks', record: task },
    { store: 'ideas', record: touch(idea, { status: 'promoted', promotedTaskId: task.id, overrideReason: overrideReason?.trim() || null }) },
  ]);
  return task;
}

export async function discardIdea(idea, reason) {
  await save('ideas', touch(idea, { status: 'discarded', discardReason: reason?.trim() || null }));
}

export async function deleteIdea(idea) {
  await save('ideas', softDelete(idea));
}

// Undo: the earlier version comes back.
export async function restoreIdea(snapshot) {
  await save('ideas', touch(snapshot));
}
