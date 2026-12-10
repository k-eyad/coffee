import { uuid, nowIso } from '../ids.js';
import { getState } from '../store.js';
import { newTask } from '../logic/tasks.js';
import * as triage from '../logic/triage.js';
import { save, saveAll, softDelete, touch } from './repo.js';

export const findTask = (id) => getState().tasks.find((task) => task.id === id) ?? null;

const context = () => ({ now: nowIso(), weekStart: getState().settings.weekStart });

export async function addTask(fields) {
  const task = newTask(fields, { id: uuid(), now: nowIso() });
  await save('tasks', task);
  return task;
}

export async function updateTask(id, patch) {
  const task = touch(findTask(id), patch);
  await save('tasks', task);
  return task;
}

// Several task changes in one transaction (for example swapping a priority).
export async function updateTasks(changes) {
  await saveAll(changes.map(({ id, patch }) => ({ store: 'tasks', record: touch(findTask(id), patch) })));
}

export async function setTaskDone(id, done) {
  const task = findTask(id);
  await save('tasks', done ? triage.completeTask(task, context()) : triage.reopenTask(task, context()));
}

export async function moveTask(id, target) {
  await save('tasks', triage.moveTask(findTask(id), target, context()));
}

export async function dropTask(id, reason) {
  await save('tasks', triage.dropTask(findTask(id), reason, context()));
}

export async function skipTask(id) {
  await save('tasks', triage.skipTask(findTask(id), context()));
}

export async function deleteTask(id) {
  await save('tasks', softDelete(findTask(id)));
}

// Undo: write the earlier version back, with a fresh updatedAt so a future sync sees it as newest.
export async function restoreTask(snapshot) {
  await save('tasks', touch(snapshot));
}
