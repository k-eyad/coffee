import { h } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';
import { COURSE_COLORS } from '../logic/courses.js';
import { openSheet, closeSheet } from './sheet.js';
import { showToast } from './toast.js';
import { WEEK_ORDER, weekdayName } from './format.js';
import { choiceChips, colorDot, group, labeled } from './fields.js';

const MIN_ECTS = 1;
const MAX_ECTS = 30;

// Course editor sheet: name, ECTS, color, lecture days, "this semester" switch.
// It works on a plain object and hands the result to onSave(course) / onDelete(course), so the same
// sheet serves the University screen (saves to the database) and onboarding (edits a draft).
export function openCourseEditor({ course, isNew = false, onSave, onDelete = null }) {
  let ects = Number(course.ects) || 5;
  const formId = `course-editor-${course.id}`;
  const nameInput = h('input', {
    class: 'input', type: 'text', name: 'name', required: true, maxlength: '80', dir: 'auto', autocomplete: 'off',
    value: course.name, placeholder: t('course.namePlaceholder'),
  });
  const nameError = h('p', { class: 'field-error', hidden: true }, t('course.nameRequired'));
  const ectsOutput = h('output', { class: 'stepper-value', 'aria-live': 'polite' }, String(ects));
  const stepper = h('div', { class: 'stepper' },
    h('button', { class: 'icon-btn', type: 'button', 'data-course': 'ects-dec', 'aria-label': t('course.decrease') }, icon('minus')),
    ectsOutput,
    h('button', { class: 'icon-btn', type: 'button', 'data-course': 'ects-inc', 'aria-label': t('course.increase') }, icon('plus')));
  const swatches = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': t('course.color') },
    COURSE_COLORS.map((color, index) => h('label', { class: 'swatch' },
      h('input', { type: 'radio', name: 'color', value: color, checked: color === course.color, 'aria-label': t('course.colorLabel', { n: index + 1 }) }),
      colorDot(color, 'swatch-dot'))));
  const activeInput = h('input', { class: 'switch', type: 'checkbox', name: 'active', role: 'switch', checked: course.active !== false });

  const form = h('form', { class: 'editor', id: formId, novalidate: true },
    labeled(t('course.name'), nameInput), nameError,
    group(t('course.ects'), stepper),
    group(t('course.color'), swatches),
    group(t('course.days'),
      choiceChips('day', WEEK_ORDER.map((day) => ({ value: String(day), label: weekdayName(day) })),
        course.lectureDays.map(String), { type: 'checkbox', label: t('course.days') }),
      h('p', { class: 'field-hint' }, t('course.daysHint'))),
    h('label', { class: 'switch-row' }, h('span', { class: 'switch-label' }, t('course.active')), activeInput));

  const footer = h('div', { class: 'sheet-actions' },
    !isNew && onDelete && h('button', { class: 'btn btn-quiet', type: 'button', 'data-course': 'delete' }, icon('trash'), t('common.delete')),
    h('button', { class: 'btn btn-primary', type: 'submit', form: formId }, t('common.save')));

  form.addEventListener('click', (event) => {
    const el = event.target.closest('[data-course]');
    if (!el) return;
    if (el.dataset.course === 'ects-dec') ects = Math.max(MIN_ECTS, ects - 1);
    if (el.dataset.course === 'ects-inc') ects = Math.min(MAX_ECTS, ects + 1);
    ectsOutput.textContent = String(ects);
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    if (!name) {
      nameError.hidden = false;
      nameInput.focus();
      return;
    }
    const updated = {
      ...course,
      name,
      ects,
      color: form.elements.namedItem('color').value || course.color,
      lectureDays: [...form.querySelectorAll('input[name="day"]:checked')].map((input) => Number(input.value)).sort((a, b) => a - b),
      active: activeInput.checked,
    };
    try {
      await closeSheet();
      await onSave(updated);
    } catch (error) {
      console.error(error);
      showToast(t('toast.saveFailed'));
    }
  });

  footer.addEventListener('click', async (event) => {
    if (!event.target.closest('[data-course="delete"]')) return;
    try {
      await closeSheet();
      await onDelete(course);
    } catch (error) {
      console.error(error);
      showToast(t('toast.saveFailed'));
    }
  });

  return openSheet({ title: isNew ? t('course.newTitle') : t('course.editTitle'), body: form, footer, focus: isNew ? nameInput : null });
}
