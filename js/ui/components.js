import { h } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';

// Screen title; sub-pages get a back button (handled by the router's 'up' action).
export function pageHeader({ title, back = false }) {
  return h('header', { class: 'page-header' },
    back && h('button', { class: 'icon-btn', type: 'button', 'data-action': 'up', 'aria-label': t('common.back') },
      icon('back')),
    h('h1', null, title));
}

export function emptyState({ title, text }) {
  return h('section', { class: 'card empty' },
    h('p', { class: 'empty-title' }, title),
    text && h('p', null, text));
}

// A titled list of task rows, with an inviting empty line and an optional footer (add button).
export function taskSection({ title, count = null, rows, empty = null, footer = null, className = '' }) {
  return h('section', { class: `task-section ${className}`.trim() },
    h('div', { class: 'section-head' },
      h('h2', null, title),
      count !== null && h('span', { class: 'section-count' }, count)),
    rows.length ? h('ul', { class: 'task-list' }, rows) : (empty && h('p', { class: 'section-empty' }, empty)),
    footer);
}

export function addButton(label, attrs) {
  return h('button', { class: 'add-row', type: 'button', ...attrs }, icon('plus'), label);
}
