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
