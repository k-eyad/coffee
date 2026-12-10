import { h } from './dom.js';
import { t } from '../i18n/index.js';
import { formatMinutes } from './format.js';

// The capacity bar: planned estimates against the day's available minutes, with a mark at 80%.
// Over 100% the text says so calmly (no red alarms).
export function capacityBar(capacity) {
  const fill = h('span', { class: 'bar-fill' });
  const ratio = Number.isFinite(capacity.ratio) ? capacity.ratio : 1;
  fill.style.inlineSize = `${Math.min(ratio, 1) * 100}%`;
  const notes = [];
  if (capacity.available <= 0 && capacity.planned > 0) notes.push(t('capacity.noTime'));
  else if (capacity.level === 'over') notes.push(t('capacity.over', { time: formatMinutes(capacity.overBy) }));
  else if (capacity.level === 'high') notes.push(t('capacity.high'));
  if (capacity.unestimated) notes.push(t('capacity.unestimated', { n: capacity.unestimated }));
  return h('section', { class: `capacity is-${capacity.level}`, 'aria-label': t('capacity.label') },
    h('div', { class: 'capacity-top' },
      h('span', null, t('capacity.summary', {
        planned: formatMinutes(capacity.planned),
        available: formatMinutes(capacity.available),
      })),
      Number.isFinite(capacity.ratio) && h('span', { class: 'capacity-percent' }, `${Math.round(capacity.ratio * 100)}%`)),
    h('div', { class: 'bar', 'aria-hidden': 'true' }, fill, h('span', { class: 'bar-mark' })),
    notes.length > 0 && h('p', { class: 'capacity-note' }, notes.join(' · ')));
}
