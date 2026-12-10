import { h, onAction, setChildren } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { getState, subscribe } from '../store.js';
import { updateSettings } from '../models/settings.js';
import { pageHeader } from '../ui/components.js';
import { safely } from '../ui/toast.js';
import { WEEK_ORDER, formatMinutes, weekdayName } from '../ui/format.js';

// «الوقت المتاح»: minutes outside lectures for each day type, and which type each weekday is.
// These feed the capacity bar on Today and the Week screen.

const STEP = 15;
const MAX_MINUTES = 16 * 60;

export function mount(root) {
  const offs = [
    onAction('daytype-step', safely(async (el) => {
      const { settings } = getState();
      const delta = Number(el.dataset.delta);
      const dayTypes = settings.dayTypes.map((type) => (type.key === el.dataset.key
        ? { ...type, minutes: Math.min(MAX_MINUTES, Math.max(0, type.minutes + delta)) }
        : type));
      await updateSettings({ dayTypes });
    })),
  ];
  const onChange = safely(async (event) => {
    const weekday = event.target.dataset.weekday;
    if (weekday === undefined) return;
    await updateSettings({ weekdayTypes: { ...getState().settings.weekdayTypes, [weekday]: event.target.value } });
  });
  root.addEventListener('change', onChange);

  function render() {
    const { settings } = getState();
    setChildren(root,
      pageHeader({ title: t('daytypes.title'), back: true }),
      h('p', { class: 'page-intro muted' }, t('daytypes.intro')),
      h('h2', { class: 'section-title' }, t('daytypes.types')),
      h('ul', { class: 'list' }, settings.dayTypes.map((type) => h('li', { class: 'setting-line' },
        h('span', { class: 'list-row-label' }, type.name),
        h('div', { class: 'stepper' },
          h('button', { class: 'icon-btn', type: 'button', 'data-action': 'daytype-step', 'data-key': type.key, 'data-delta': String(-STEP), 'aria-label': t('daytypes.less', { name: type.name }), disabled: type.minutes <= 0 }, icon('minus')),
          h('output', { class: 'stepper-value stepper-wide' }, formatMinutes(type.minutes)),
          h('button', { class: 'icon-btn', type: 'button', 'data-action': 'daytype-step', 'data-key': type.key, 'data-delta': String(STEP), 'aria-label': t('daytypes.more', { name: type.name }), disabled: type.minutes >= MAX_MINUTES }, icon('plus')))))),
      h('h2', { class: 'section-title' }, t('daytypes.weekdays')),
      h('ul', { class: 'list' }, WEEK_ORDER.map((weekday) => h('li', { class: 'setting-line' },
        h('label', { class: 'list-row-label', for: `weekday-${weekday}` }, weekdayName(weekday)),
        h('select', { class: 'input select', id: `weekday-${weekday}`, 'data-weekday': String(weekday) },
          settings.dayTypes.map((type) => h('option', { value: type.key, selected: settings.weekdayTypes[weekday] === type.key }, type.name)))))),
      h('p', { class: 'field-hint' }, t('daytypes.hint')),
    );
  }

  const unsubscribe = subscribe(render);
  render();
  return () => {
    unsubscribe();
    root.removeEventListener('change', onChange);
    offs.forEach((off) => off());
  };
}
