// App entry point: theme, translations, delegated actions, data, router and updates.
import { t } from './i18n/index.js';
import { h, initActions, onAction } from './ui/dom.js';
import { applyTheme, watchSystemTheme } from './ui/theme.js';
import { initInstall, promptInstall } from './ui/install.js';
import { registerServiceWorker } from './ui/update-banner.js';
import { initSheets } from './ui/sheet.js';
import { initToasts } from './ui/toast.js';
import { initTaskActions } from './ui/task-actions.js';
import { initCapture } from './ui/capture.js';
import { initBackup } from './ui/backup.js';
import { getState } from './store.js';
import { loadState, refreshToday } from './models/load.js';
import { ensureOccurrences } from './models/recurrences.js';
import { createRouter } from './router.js';

// Static text in index.html is Arabic for the first paint; the dictionary stays the source of truth.
function applyStaticStrings() {
  for (const el of document.querySelectorAll('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n);
  }
  for (const el of document.querySelectorAll('[data-i18n-aria-label]')) {
    el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel));
  }
}

function showStorageError(outlet) {
  outlet.replaceChildren(h('section', { class: 'card empty' },
    h('p', { class: 'empty-title' }, t('error.storageTitle')),
    h('p', null, t('error.storageText'))));
}

// New day (after 04:00, or the app was left open overnight): re-render and add recurring tasks.
function watchDayChange() {
  const check = () => {
    if (refreshToday()) ensureOccurrences([getState().today]).catch(console.error);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
  setInterval(check, 60 * 1000);
}

async function start() {
  applyTheme();
  watchSystemTheme();
  applyStaticStrings();
  initActions(document);
  initSheets();
  initToasts();
  initInstall();
  initTaskActions();
  initCapture();
  initBackup();
  onAction('install', () => {
    promptInstall();
  });

  const outlet = document.getElementById('view');
  try {
    await loadState();
  } catch (error) {
    console.error(error);
    showStorageError(outlet);
    return;
  }

  const onboarded = () => Boolean(getState().meta?.onboardedAt);
  createRouter({
    outlet,
    tabbar: document.querySelector('.tabbar'),
    guard: (route) => {
      if (!onboarded()) return route.name === 'onboarding' ? null : 'onboarding';
      return route.name === 'onboarding' ? 'today' : null;
    },
  }).start();

  if (onboarded()) {
    ensureOccurrences([getState().today]).catch(console.error);
    // A focus session that was running when the app closed comes back (its time kept counting).
    // Checked here directly so the focus code only loads when it is needed.
    const open = getState().sessions.some((session) => !session.deletedAt && ['running', 'paused'].includes(session.status));
    if (open) import('./ui/focus.js').then((m) => m.restoreFocus()).catch(console.error);
  }
  watchDayChange();
  registerServiceWorker(document.getElementById('banners'));
}

start();
