// App entry point: wires theme, translations, delegated actions, install prompt, router and updates.
import { t } from './i18n/index.js';
import { initActions, onAction } from './ui/dom.js';
import { applyTheme, watchSystemTheme } from './ui/theme.js';
import { initInstall, promptInstall } from './ui/install.js';
import { registerServiceWorker } from './ui/update-banner.js';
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

applyTheme();
watchSystemTheme();
applyStaticStrings();
initActions(document);
initInstall();
onAction('install', () => {
  promptInstall();
});

createRouter({
  outlet: document.getElementById('view'),
  tabbar: document.querySelector('.tabbar'),
}).start();

registerServiceWorker(document.getElementById('banners'));
