import { h } from './dom.js';
import { openSheet, closeSheet } from './sheet.js';

// A sheet listing options; onChoose(value) runs after the sheet has closed.
// options: [{ value, label, hint?, selected? }]
export function openChoiceSheet({ title, intro = null, options, onChoose }) {
  const list = h('div', { class: 'choices' }, options.map((option) => h('button', {
    class: 'choice', type: 'button', 'aria-pressed': String(Boolean(option.selected)), 'data-value': option.value,
  },
  h('span', { class: 'choice-label', dir: 'auto' }, option.label),
  option.hint && h('span', { class: 'choice-hint' }, option.hint))));
  list.addEventListener('click', async (event) => {
    const button = event.target.closest('.choice');
    if (!button) return;
    await closeSheet();
    onChoose(button.dataset.value);
  });
  return openSheet({ title, body: h('div', null, intro && h('p', { class: 'sheet-intro' }, intro), list) });
}
