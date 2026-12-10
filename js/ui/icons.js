import { svg } from './dom.js';

// 24×24 stroke icons. `dir` icons are drawn for LTR and mirrored in RTL by CSS (.icon-dir);
// `fill` icons are filled instead of stroked.
const STAR = 'M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z';

const ICONS = {
  back: { d: ['M15 5l-7 7 7 7'], dir: true },
  chevron: { d: ['M9 5l7 7-7 7'], dir: true },
  chevronDown: { d: ['M6 9l6 6 6-6'] },
  move: { d: ['M4 12h14', 'M13 6l6 6-6 6'], dir: true },
  install: { d: ['M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14'] },
  refresh: { d: ['M19.5 12a7.5 7.5 0 1 1-2.2-5.3', 'M19.5 4.5v4h-4'] },
  check: { d: ['M5 12.5l4.5 4.5L19 7.5'] },
  close: { d: ['M6 6l12 12M18 6 6 18'] },
  plus: { d: ['M12 5v14M5 12h14'] },
  minus: { d: ['M5 12h14'] },
  star: { d: [STAR] },
  starFilled: { d: [STAR], fill: true },
  repeat: { d: ['M17 3l3 3-3 3', 'M4 11V9a3 3 0 0 1 3-3h13', 'M7 21l-3-3 3-3', 'M20 13v2a3 3 0 0 1-3 3H4'] },
  inbox: {
    d: [
      'M4 13.5 6.4 6.6A2 2 0 0 1 8.3 5.2h7.4a2 2 0 0 1 1.9 1.4l2.4 6.9V18a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 18z',
      'M4 13.5h4.5l1.5 2.5h4l1.5-2.5H20',
    ],
  },
  trash: { d: ['M4.5 7h15', 'M9.5 7V4.5h5V7', 'M6.5 7l1 13h9l1-13', 'M10 11v5.5M14 11v5.5'] },
  edit: { d: ['M4 20h4L19 9l-4-4L4 16z', 'M13.5 6.5l4 4'] },
  calendar: { d: ['M5.5 5h13a2 2 0 0 1 2 2v11.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M3.5 10h17M8 3v4M16 3v4'] },
  shield: { d: ['M12 3l7.5 3v5.5c0 4.5-3.2 8.2-7.5 9.5-4.3-1.3-7.5-5-7.5-9.5V6z', 'M8.8 12l2.3 2.3 4.4-4.6'] },
  share: { d: ['M12 15V4M7.5 8.5 12 4l4.5 4.5', 'M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13'] },
  school: { d: ['M2.5 9 12 4.5 21.5 9 12 13.5z', 'M6.5 11v5c3 2.2 8 2.2 11 0v-5', 'M21.5 9v5'] },
  play: { d: ['M8 5.5v13l10.5-6.5z'], fill: true },
  pause: { d: ['M8.5 5v14M15.5 5v14'] },
  stop: { d: ['M6.5 6.5h11v11h-11z'] },
  timer: { d: ['M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M12 9v4l2.5 2.5', 'M9.5 2.5h5'] },
  bulb: { d: ['M9.5 18h5M10.5 21h3', 'M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z'] },
  more: {
    d: [
      'M4.5 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0z',
      'M10.5 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0z',
      'M16.5 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0z',
    ],
    fill: true,
  },
  lock: { d: ['M7.5 11V8a4.5 4.5 0 0 1 9 0v3', 'M5.5 11h13v9.5h-13z'] },
  flag: { d: ['M5.5 21V4', 'M5.5 4h11l-2 4 2 4h-11'] },
  layers: { d: ['M12 3.5l9 5-9 5-9-5z', 'M3 13.5l9 5 9-5'] },
  copy: { d: ['M9 9h10.5v11.5H9z', 'M15 9V4.5H4.5V15H9'] },
};

export function icon(name) {
  const spec = ICONS[name] ?? { d: [] };
  const classes = ['icon', spec.dir ? 'icon-dir' : '', spec.fill ? 'icon-fill' : ''].filter(Boolean).join(' ');
  return svg('svg', { class: classes, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' },
    spec.d.map((d) => svg('path', { d })));
}
