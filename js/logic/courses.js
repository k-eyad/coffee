// Courses and their recall tasks: every active course with lecture days gets one weekly recurrence
// «استرجاع: <المادة> (10 د)» on its lecture days.

export const RECALL_MINUTES = 10;

// Muted colors that stay distinguishable in both themes (never neon).
export const COURSE_COLORS = ['#6b8fb5', '#b5835a', '#8a7bb8', '#5f9e8f', '#a3767f', '#7f9a5b', '#a8925a', '#8c8c7a'];

export const DEFAULT_WEIGHTS = { formative: 40, midterm: 10, final: 50 };

export function newCourse(fields, { id, now, semesterId }) {
  return {
    id,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    name: '',
    ects: 5,
    color: COURSE_COLORS[0],
    lectureDays: [],
    semesterId,
    active: true,
    weights: { ...DEFAULT_WEIGHTS },
    ...fields,
  };
}

export function recallRule(course) {
  return { type: 'weekdays', days: [...course.lectureDays].sort((a, b) => a - b) };
}

const sameRule = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// What to do with a course's recall recurrence after the course changed.
export function planRecall(course, recurrence, title) {
  const wanted = !course.deletedAt && course.active && course.lectureDays.length > 0;
  if (!wanted) return recurrence?.active ? { type: 'stop' } : { type: 'none' };
  const rule = recallRule(course);
  if (!recurrence) {
    return { type: 'create', fields: { title, rule, courseId: course.id, estimateMin: RECALL_MINUTES, kind: 'recall' } };
  }
  const changed = !recurrence.active || recurrence.title !== title || !sameRule(recurrence.rule, rule);
  return changed ? { type: 'update', patch: { title, rule, active: true } } : { type: 'none' };
}

export function ectsTotal(courses) {
  return courses
    .filter((course) => !course.deletedAt && course.active)
    .reduce((sum, course) => sum + (Number(course.ects) || 0), 0);
}

// The first palette color no active course uses yet.
export function nextCourseColor(courses) {
  const used = new Set(courses.filter((course) => !course.deletedAt).map((course) => course.color));
  return COURSE_COLORS.find((color) => !used.has(color)) ?? COURSE_COLORS[courses.length % COURSE_COLORS.length];
}
