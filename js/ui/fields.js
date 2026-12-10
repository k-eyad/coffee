import { h } from './dom.js';

// Small form building blocks shared by the editors.

// <label> wrapping its caption and control, so tapping the caption focuses the control.
export function labeled(label, control, hint = null) {
  return h('label', { class: 'field' },
    h('span', { class: 'field-label' }, label),
    control,
    hint && h('span', { class: 'field-hint' }, hint));
}

// A captioned group (chips, lists) that is not a single control.
export function group(label, ...content) {
  return h('div', { class: 'field' }, h('span', { class: 'field-label' }, label), ...content);
}

export function colorDot(color, className = 'chip-dot') {
  const dot = h('span', { class: className, 'aria-hidden': 'true' });
  dot.style.backgroundColor = color;
  return dot;
}

// Native radio/checkbox inputs styled as chips (keyboard and screen readers work as usual).
// options: [{ value, label, color?, attrs? }]; selected: a value (radio) or a list of values (checkbox).
export function choiceChips(name, options, selected, { type = 'radio', label }) {
  const isChecked = (value) => (type === 'radio' ? value === selected : selected.includes(value));
  return h('div', { class: 'chip-row', role: type === 'radio' ? 'radiogroup' : 'group', 'aria-label': label },
    options.map((option) => h('label', { class: 'chip chip-choice', ...(option.attrs ?? {}) },
      h('input', { type, name, value: option.value, checked: isChecked(option.value) }),
      option.color && colorDot(option.color),
      h('span', { dir: 'auto' }, option.label))));
}

export function parseMinutes(value, max = 600) {
  const minutes = Math.round(Number(value));
  return Number.isFinite(minutes) && minutes > 0 ? Math.min(minutes, max) : null;
}
