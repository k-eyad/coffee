import { h, onAction } from './dom.js';
import { t } from '../i18n/index.js';

// One toast at a time, with an optional «تراجع» (undo) for completing, deleting and moving.
let timer = null;
let undoHandler = null;

const host = () => document.getElementById('toasts');

export function hideToast() {
  clearTimeout(timer);
  undoHandler = null;
  host()?.replaceChildren();
}

export function showToast(message, { undo = null } = {}) {
  clearTimeout(timer);
  undoHandler = undo;
  host()?.replaceChildren(h('div', { class: 'toast', role: 'status' },
    h('span', { class: 'toast-text' }, message),
    undo && h('button', { class: 'toast-undo', type: 'button', 'data-action': 'toast-undo' }, t('common.undo'))));
  timer = setTimeout(hideToast, undo ? 8000 : 3000);
}

export function initToasts() {
  onAction('toast-undo', async () => {
    const undo = undoHandler;
    hideToast();
    if (!undo) return;
    try {
      await undo();
      showToast(t('common.undone'));
    } catch (error) {
      console.error(error);
      showToast(t('toast.saveFailed'));
    }
  });
}

// Wraps an async UI action: any failure ends in a calm «تعذّر الحفظ» toast instead of silence.
export function safely(action) {
  return async (...args) => {
    try {
      return await action(...args);
    } catch (error) {
      console.error(error);
      showToast(t('toast.saveFailed'));
      return undefined;
    }
  };
}
