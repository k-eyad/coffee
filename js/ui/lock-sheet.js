import { h } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';
import { isValidOverride, OVERRIDE_MIN_CHARS } from '../logic/strategy.js';
import { openSheet, closeSheet } from './sheet.js';
import { formatDateFull } from './format.js';

// The strategy lock speaking: explains the rule, offers the parking lot, and allows an override only
// with a typed reason (deliberate friction). The reason is stored on the record that was unlocked.
// onPark() and onOverride(reason) run after the sheet closed; onPark is optional.
export function openLockSheet({ title, subject, until, onPark = null, onOverride }) {
  const reason = h('textarea', {
    class: 'input textarea', name: 'reason', rows: '3', dir: 'auto', maxlength: '500',
    placeholder: t('lock.reasonPlaceholder'), 'aria-label': t('lock.reasonLabel'),
  });
  const override = h('button', { class: 'btn', type: 'button', 'data-lock': 'override', disabled: true }, t('lock.override'));
  const counter = h('p', { class: 'field-hint' }, t('lock.reasonHint', { n: OVERRIDE_MIN_CHARS }));
  reason.addEventListener('input', () => {
    override.disabled = !isValidOverride(reason.value);
  });
  const body = h('div', { class: 'lock' },
    h('p', { class: 'with-icon lock-title' }, icon('lock'), t('lock.until', { date: formatDateFull(until) })),
    h('p', { class: 'sheet-intro' }, t('lock.text')),
    subject && h('p', { class: 'task-title lock-subject', dir: 'auto' }, subject),
    onPark && h('button', { class: 'btn btn-primary btn-block', type: 'button', 'data-lock': 'park' }, icon('bulb'), t('lock.park')),
    h('details', { class: 'lock-override' },
      h('summary', null, t('lock.overrideTitle')),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, t('lock.reasonLabel')), reason),
      counter,
      override));
  body.addEventListener('click', async (event) => {
    const el = event.target.closest('[data-lock]');
    if (!el || el.disabled) return;
    const text = reason.value.trim();
    await closeSheet();
    if (el.dataset.lock === 'park') await onPark();
    else await onOverride(text);
  });
  return openSheet({ title, body });
}
