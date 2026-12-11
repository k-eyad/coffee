import { h } from './dom.js';
import { t } from '../i18n/index.js';
import { formatMinutes } from './format.js';

// A duration picker: preset chips plus hours and minutes fields, so a three-hour task is as quick to
// set as a short one. Task estimates (quick capture, task editor) and focus sessions use it.

export const MAX_ESTIMATE_MIN = 24 * 60;
export const ESTIMATE_PRESETS = [15, 30, 60, 90, 120, 180, 240];
export const QUICK_ESTIMATE_PRESETS = [15, 30, 60, 120, 180];

const part = (value) => (String(value ?? '').trim() === '' ? 0 : Number(value));

// The hours and minutes fields → whole minutes, capped at max. An empty field counts as 0, minutes may
// pass 59 («90» دقيقة), and nothing, zero or a value that is not a number gives null.
export function joinMinutes(hours, minutes, max = Infinity) {
  const wholeHours = part(hours);
  const extraMinutes = part(minutes);
  if (!(wholeHours >= 0) || !(extraMinutes >= 0)) return null;
  const total = Math.round(wholeHours * 60 + extraMinutes);
  return total > 0 ? Math.min(total, max) : null;
}

// What the fields show for a duration: 150 → { hours: '2', minutes: '30' }. A zero part stays empty, so
// the field shows its «0» placeholder.
export function durationFields(total) {
  const value = Math.max(0, Math.round(Number(total) || 0));
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return { hours: hours ? String(hours) : '', minutes: minutes ? String(minutes) : '' };
}

// durationField({ name, value, presets, max, label, none, compact, onChange })
//   none     label of a «no duration» chip (an estimate is optional)
//   compact  the fields stay folded behind «مدة أخرى» (quick capture)
//   onChange called with the minutes (or null) after every change
// Returns { element, read, focus }; read() gives whole minutes capped at max, or null.
export function durationField({ name, value = null, presets, max, label, none = null, compact = false, onChange = null }) {
  const choices = presets.filter((minutes) => minutes <= max);
  const field = (suffix, attrs) => h('input', {
    class: 'input duration-input', type: 'number', name: `${name}-${suffix}`, min: '0', inputmode: 'numeric',
    placeholder: '0', ...attrs,
  });
  const hoursInput = field('hours', { max: String(Math.floor(max / 60)), 'aria-label': t('duration.hoursLabel') });
  const minutesInput = field('minutes', { max: '59', 'aria-label': t('duration.minutesLabel') });
  const chip = (key, text) => h('button', { class: 'chip', type: 'button', 'data-duration': key }, text);
  const chips = h('div', { class: 'chip-row', role: 'group', 'aria-label': label },
    none && chip('none', none),
    choices.map((minutes) => chip(String(minutes), formatMinutes(minutes))),
    compact && chip('other', t('duration.other')));
  const custom = h('div', { class: 'duration-custom' },
    h('label', { class: 'duration-part' }, hoursInput, h('span', null, t('duration.hours'))),
    h('label', { class: 'duration-part' }, minutesInput, h('span', null, t('duration.minutes'))));
  const hint = h('p', { class: 'field-hint', hidden: true }, t('duration.max', { time: formatMinutes(max) }));
  const element = h('div', { class: 'duration' }, chips, custom, hint);

  const read = () => joinMinutes(hoursInput.value, minutesInput.value, max);
  const show = (minutes) => {
    const fields = durationFields(minutes);
    hoursInput.value = fields.hours;
    minutesInput.value = fields.minutes;
  };
  let open = !compact || (value != null && !choices.includes(value));
  const sync = () => {
    const minutes = read();
    custom.hidden = !open;
    for (const button of chips.children) {
      const key = button.dataset.duration;
      let pressed = Number(key) === minutes;
      if (key === 'none') pressed = minutes === null && !(compact && open);
      else if (key === 'other') pressed = open && !choices.includes(minutes);
      button.setAttribute('aria-pressed', String(pressed));
    }
  };
  const changed = () => {
    sync();
    onChange?.(read());
  };

  show(value);
  sync();
  chips.addEventListener('click', (event) => {
    const button = event.target.closest('[data-duration]');
    if (!button) return;
    const key = button.dataset.duration;
    hint.hidden = true;
    if (key === 'other') {
      open = true;
      sync();
      hoursInput.focus();
      return;
    }
    show(key === 'none' ? null : Number(key));
    if (compact) open = false;
    changed();
  });
  for (const input of [hoursInput, minutesInput]) {
    input.addEventListener('input', () => {
      hint.hidden = true;
      changed();
    });
    // Leaving a field tidies it: 90 minutes become 1 hour 30, and a value past max is capped (with a hint).
    input.addEventListener('change', () => {
      const raw = joinMinutes(hoursInput.value, minutesInput.value);
      show(raw === null ? null : Math.min(raw, max));
      hint.hidden = !(raw > max);
      changed();
    });
  }

  return { element, read, focus: () => (open ? hoursInput : chips.querySelector('button'))?.focus() };
}
