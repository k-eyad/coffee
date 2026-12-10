import { svg } from './dom.js';

// 24×24 stroke icons. Directional icons are drawn for LTR and mirrored in RTL by CSS (.icon-dir).
const ICONS = {
  back: [['path', { d: 'M15 5l-7 7 7 7' }]],
  chevron: [['path', { d: 'M9 5l7 7-7 7' }]],
  install: [['path', { d: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14' }]],
  refresh: [['path', { d: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3' }], ['path', { d: 'M19.5 4.5v4h-4' }]],
};

const DIRECTIONAL = new Set(['back', 'chevron']);

export function icon(name) {
  const parts = ICONS[name] ?? [];
  return svg('svg', {
    class: DIRECTIONAL.has(name) ? 'icon icon-dir' : 'icon',
    viewBox: '0 0 24 24',
    'aria-hidden': 'true',
    focusable: 'false',
  }, parts.map(([tag, attrs]) => svg(tag, attrs)));
}
