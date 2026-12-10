import { h, onAction, setChildren } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { getState, subscribe } from '../store.js';
import { ectsTotal } from '../logic/courses.js';
import { deleteCourse, draftCourse, restoreCourse, saveCourse } from '../models/university.js';
import { pageHeader } from '../ui/components.js';
import { openCourseEditor } from '../ui/course-editor.js';
import { colorDot } from '../ui/fields.js';
import { showToast } from '../ui/toast.js';
import { WEEK_ORDER, weekdayName } from '../ui/format.js';

// «الجامعة» (Phase 1 part): manage the semester's courses. Exams, grades and the error log
// arrive in Phase 4.

export function courseCard(course, action = 'course-edit') {
  const days = WEEK_ORDER.filter((day) => course.lectureDays.includes(day)).map(weekdayName);
  return h('button', { class: 'course-card', type: 'button', 'data-action': action, 'data-id': course.id },
    colorDot(course.color, 'course-color'),
    h('span', { class: 'course-body' },
      h('span', { class: 'course-name', dir: 'auto' }, course.name),
      h('span', { class: 'course-meta' },
        h('span', { class: 'badge' }, t('university.ects', { n: course.ects })),
        h('span', null, days.length ? days.join('، ') : t('university.noDays')))),
    icon('edit'));
}

export function mount(root) {
  const save = async (course) => {
    await saveCourse(course);
    showToast(t('course.saved'));
  };
  const remove = async (course) => {
    await deleteCourse(course);
    showToast(t('course.deleted'), { undo: () => restoreCourse(course) });
  };
  const offs = [
    onAction('course-edit', (el) => {
      const course = getState().courses.find((item) => item.id === el.dataset.id);
      if (course) openCourseEditor({ course, onSave: save, onDelete: remove });
    }),
    onAction('course-add', () => openCourseEditor({ course: draftCourse(), isNew: true, onSave: save })),
  ];

  function render() {
    const courses = getState().courses
      .filter((course) => !course.deletedAt)
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    const active = courses.filter((course) => course.active);
    const inactive = courses.filter((course) => !course.active);
    setChildren(root,
      pageHeader({ title: t('university.title'), back: true }),
      h('p', { class: 'page-intro muted' }, t('university.summary', { n: active.length, ects: ectsTotal(courses) })),
      active.length
        ? h('div', { class: 'course-list' }, active.map((course) => courseCard(course)))
        : h('section', { class: 'card empty' }, h('p', { class: 'empty-title' }, t('university.empty'))),
      h('button', { class: 'btn btn-primary btn-block', type: 'button', 'data-action': 'course-add' }, icon('plus'), t('university.add')),
      h('p', { class: 'field-hint with-icon' }, icon('repeat'), t('university.recallHint')),
      inactive.length > 0 && h('section', null,
        h('h2', { class: 'section-title' }, t('university.inactiveTitle')),
        h('div', { class: 'course-list' }, inactive.map((course) => courseCard(course)))),
      h('section', { class: 'card soon' }, icon('school'), h('p', null, t('university.soon'))),
    );
  }

  const unsubscribe = subscribe(render);
  render();
  return () => {
    unsubscribe();
    offs.forEach((off) => off());
  };
}
