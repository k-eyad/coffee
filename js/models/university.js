import { uuid, nowIso } from '../ids.js';
import { getState } from '../store.js';
import { t } from '../i18n/index.js';
import { newCourse, nextCourseColor, planRecall } from '../logic/courses.js';
import { SEMESTER_ID } from './seed.js';
import { newRecurrence, saveRecurrence } from './recurrences.js';
import { save, softDelete, touch } from './repo.js';

export const recallTitle = (name) => t('recall.title', { name });

export const liveCourses = () => getState().courses.filter((course) => !course.deletedAt);

export function universityAreaId(areas = getState().areas) {
  return areas.find((area) => area.key === 'university' && !area.deletedAt)?.id ?? null;
}

// A new, unsaved course (the editor saves it).
export function draftCourse(fields = {}, courses = liveCourses()) {
  return newCourse({ color: nextCourseColor(courses), ...fields }, { id: uuid(), now: nowIso(), semesterId: SEMESTER_ID });
}

const recallOf = (courseId) => getState().recurrences
  .find((recurrence) => !recurrence.deletedAt && recurrence.kind === 'recall' && recurrence.courseId === courseId) ?? null;

// Keeps the course's «استرجاع» recurrence in line with its lecture days, name and state.
async function syncRecall(course) {
  const existing = recallOf(course.id);
  const plan = planRecall(course, existing, recallTitle(course.name));
  if (plan.type === 'create') {
    await saveRecurrence(newRecurrence({ ...plan.fields, areaId: universityAreaId() }, { today: getState().today }));
  } else if (plan.type === 'update') {
    await saveRecurrence(touch(existing, plan.patch));
  } else if (plan.type === 'stop') {
    await saveRecurrence(touch(existing, { active: false }));
  }
}

export async function saveCourse(course) {
  const record = touch(course);
  await save('courses', record);
  await syncRecall(record);
}

export async function deleteCourse(course) {
  const record = softDelete(course);
  await save('courses', record);
  await syncRecall(record);
}

// Undo a delete.
export async function restoreCourse(snapshot) {
  await saveCourse(snapshot);
}
