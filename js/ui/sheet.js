import { h, onAction } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';

// Bottom sheets, one at a time. Opening pushes a history entry, so Android's Back closes the sheet
// instead of leaving the app; closing from the UI pops that entry again.
let current = null;
let closing = null;
let counter = 0;

export const isSheetOpen = () => current !== null;

export function initSheets() {
  onAction('sheet-close', () => closeSheet());
}

// focus: the element to focus (shows the keyboard for inputs); otherwise the panel itself.
export async function openSheet({ title, body, footer = null, onClose = null, focus = null }) {
  if (closing) await closing;
  if (current) await closeSheet();
  const titleId = `sheet-title-${++counter}`;
  const panel = h('div', {
    class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, tabindex: '-1',
    'data-action': 'sheet-panel', // stops clicks inside from reaching the backdrop's close action
  },
  h('div', { class: 'sheet-handle', 'aria-hidden': 'true' }),
  h('header', { class: 'sheet-header' },
    h('h2', { id: titleId }, title),
    h('button', { class: 'icon-btn', type: 'button', 'data-action': 'sheet-close', 'aria-label': t('common.close') },
      icon('close'))),
  h('div', { class: 'sheet-body' }, body),
  footer && h('footer', { class: 'sheet-footer' }, footer));
  const backdrop = h('div', { class: 'sheet-backdrop', 'data-action': 'sheet-close' }, panel);
  const previousFocus = document.activeElement;
  const sheet = { onClose, resolveClosed: null, fallback: null };

  const onKey = (event) => {
    if (event.key === 'Escape') closeSheet();
  };
  const finish = () => {
    window.removeEventListener('popstate', finish);
    document.removeEventListener('keydown', onKey);
    clearTimeout(sheet.fallback);
    backdrop.remove();
    if (current === sheet) current = null;
    document.body.classList.toggle('has-sheet', current !== null);
    sheet.onClose?.();
    if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    sheet.resolveClosed?.();
  };
  sheet.finish = finish;
  current = sheet;

  document.body.append(backdrop);
  document.body.classList.add('has-sheet');
  history.pushState({ ...(history.state ?? {}), sheet: true }, '');
  window.addEventListener('popstate', finish);
  document.addEventListener('keydown', onKey);
  // A requested field is scrolled into view (e.g. «الخطوة الأولى» below the fold); otherwise the
  // panel takes focus without moving anything.
  if (focus) focus.focus();
  else panel.focus({ preventScroll: true });
  return panel;
}

export function closeSheet() {
  if (!current) return Promise.resolve();
  if (closing) return closing;
  const sheet = current;
  closing = new Promise((resolve) => {
    sheet.resolveClosed = resolve;
    sheet.fallback = setTimeout(sheet.finish, 500); // if no popstate arrives, close anyway
    history.back();
  }).finally(() => {
    closing = null;
  });
  return closing;
}
