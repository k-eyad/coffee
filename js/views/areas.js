import { h, onAction, setChildren } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { getState, subscribe } from '../store.js';
import { MODES, hoursValue, parseHours } from '../logic/budget.js';
import { COURSE_COLORS } from '../logic/courses.js';
import { isLocked } from '../logic/strategy.js';
import { draftArea, saveArea } from '../models/areas.js';
import { addIdea } from '../models/ideas.js';
import { pageHeader } from '../ui/components.js';
import { openLockSheet } from '../ui/lock-sheet.js';
import { openSheet, closeSheet } from '../ui/sheet.js';
import { safely, showToast } from '../ui/toast.js';
import { formatMinutes, periodLabel } from '../ui/format.js';
import { colorDot, group, labeled } from '../ui/fields.js';

// «المجالات والميزانيات»: weekly budgets per period mode (hours), ceilings, archiving.
// New areas are locked during the strategy lock (parking lot or a typed reason).

const findArea = (id) => getState().areas.find((area) => area.id === id) ?? null;

function budgetText(area, mode) {
  const minutes = area.budgets?.[mode];
  if (minutes === null || minutes === undefined) return t('areas.noBudget');
  const time = formatMinutes(minutes);
  return area.isCap ? t('areas.capPerWeek', { time }) : t('areas.perWeek', { time });
}

function openAreaEditor(area, isNew = false) {
  const formId = `area-${area.id}`;
  const name = h('input', { class: 'input', type: 'text', name: 'name', dir: 'auto', maxlength: '60', value: area.name, placeholder: t('areas.namePlaceholder') });
  const error = h('p', { class: 'field-error', hidden: true }, t('areas.nameRequired'));
  const swatches = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': t('course.color') },
    COURSE_COLORS.map((color, index) => h('label', { class: 'swatch' },
      h('input', { type: 'radio', name: 'color', value: color, checked: color === area.color, 'aria-label': t('course.colorLabel', { n: index + 1 }) }),
      colorDot(color, 'swatch-dot'))));
  const budgetInputs = MODES.map((mode) => h('label', { class: 'budget-input' },
    h('span', null, periodLabel(mode)),
    h('input', {
      class: 'input input-short', type: 'number', name: `budget-${mode}`, min: '0', max: '80', step: '0.5', inputmode: 'decimal',
      value: hoursValue(area.budgets?.[mode]), placeholder: '—',
    })));
  const capInput = h('input', { class: 'switch', type: 'checkbox', name: 'isCap', role: 'switch', checked: Boolean(area.isCap) });
  const archivedInput = h('input', { class: 'switch', type: 'checkbox', name: 'archived', role: 'switch', checked: Boolean(area.archived) });
  const form = h('form', { class: 'editor', id: formId, novalidate: true },
    labeled(t('areas.name'), name), error,
    group(t('course.color'), swatches),
    group(t('areas.budgets'), h('div', { class: 'budget-grid' }, budgetInputs), h('p', { class: 'field-hint' }, t('areas.budgetsHint'))),
    h('label', { class: 'switch-row' }, h('span', { class: 'switch-label' }, t('areas.isCap')), capInput),
    h('p', { class: 'field-hint' }, t('areas.isCapHint')),
    !isNew && h('label', { class: 'switch-row' }, h('span', { class: 'switch-label' }, t('areas.archived')), archivedInput));
  const footer = h('div', { class: 'sheet-actions' }, h('button', { class: 'btn btn-primary', type: 'submit', form: formId }, t('common.save')));

  form.addEventListener('submit', safely(async (event) => {
    event.preventDefault();
    if (!name.value.trim()) {
      error.hidden = false;
      name.focus();
      return;
    }
    const updated = {
      ...area,
      name: name.value.trim(),
      color: form.elements.namedItem('color').value || area.color,
      budgets: Object.fromEntries(MODES.map((mode) => [mode, parseHours(form.elements.namedItem(`budget-${mode}`).value)])),
      isCap: capInput.checked,
      archived: isNew ? false : archivedInput.checked,
    };
    await closeSheet();
    const { settings, today } = getState();
    if (!isNew || !isLocked(settings.strategyLockUntil, today)) {
      await saveArea(updated);
      showToast(t('toast.saved'));
      return;
    }
    openLockSheet({
      title: t('areas.lockedTitle'),
      subject: updated.name,
      until: settings.strategyLockUntil,
      onPark: async () => {
        await addIdea({ title: updated.name });
        showToast(t('ideas.added'));
      },
      onOverride: async (reason) => {
        await saveArea({ ...updated, overrideReason: reason });
        showToast(t('toast.saved'));
      },
    });
  }));
  return openSheet({ title: isNew ? t('areas.newTitle') : t('areas.editTitle'), body: form, footer, focus: isNew ? name : null });
}

export function mount(root) {
  const offs = [
    onAction('area-edit', (el) => openAreaEditor(findArea(el.dataset.id))),
    onAction('area-add', () => openAreaEditor(draftArea(), true)),
  ];

  const areaCard = (area, mode) => h('button', { class: 'course-card', type: 'button', 'data-action': 'area-edit', 'data-id': area.id },
    colorDot(area.color, 'course-color'),
    h('span', { class: 'course-body' },
      h('span', { class: 'course-name', dir: 'auto' }, area.name),
      h('span', { class: 'course-meta' },
        area.isCap && h('span', { class: 'badge' }, t('areas.cap')),
        h('span', null, budgetText(area, mode)))),
    icon('edit'));

  function render() {
    const { areas, settings, today } = getState();
    const live = areas.filter((area) => !area.deletedAt).sort((a, b) => a.order - b.order);
    const mode = settings.periodMode;
    const locked = isLocked(settings.strategyLockUntil, today);
    setChildren(root,
      pageHeader({ title: t('areas.title'), back: true }),
      h('p', { class: 'page-intro muted' }, t('areas.intro', { period: periodLabel(mode) })),
      h('div', { class: 'course-list' }, live.filter((area) => !area.archived).map((area) => areaCard(area, mode))),
      h('button', { class: 'btn btn-block', type: 'button', 'data-action': 'area-add' }, locked ? icon('lock') : icon('plus'), t('areas.add')),
      live.some((area) => area.archived) && h('section', null,
        h('h2', { class: 'section-title' }, t('areas.archivedTitle')),
        h('div', { class: 'course-list' }, live.filter((area) => area.archived).map((area) => areaCard(area, mode)))),
    );
  }

  const unsubscribe = subscribe(render);
  render();
  return () => {
    unsubscribe();
    offs.forEach((off) => off());
  };
}
