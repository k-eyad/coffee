import { h } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';
import { PARTS, isPartDone, partMinutes } from '../logic/routine.js';
import { englishPartLabel, formatMinutes } from './format.js';

// The routine lines (Today and the English screens): ✓ ticks the part, ▶ starts its timer.
// The 'english-toggle' and 'english-start' handlers live in app.js (their code loads on first use).
// hints: { part: text } shown next to the minutes.
export function routineRows(day, settings, hints = {}, parts = PARTS) {
  return h('ul', { class: 'task-list' }, parts.map((part) => {
    const done = isPartDone(day, part);
    const label = englishPartLabel(part);
    return h('li', { class: `task${done ? ' is-done' : ''}` },
      h('button', {
        class: 'check', type: 'button', role: 'checkbox', 'aria-checked': String(done), 'aria-label': label,
        'data-action': 'english-toggle', 'data-part': part,
      }, icon('check')),
      h('div', { class: 'task-main' },
        h('span', { class: 'task-title' }, label),
        h('span', { class: 'task-meta' }, h('span', null, formatMinutes(partMinutes(settings, part))), hints[part] && h('span', null, hints[part]))),
      !done && h('button', {
        class: 'icon-btn play', type: 'button', 'aria-label': t('english.start', { part: label }),
        'data-action': 'english-start', 'data-part': part,
      }, icon('play')));
  }));
}
