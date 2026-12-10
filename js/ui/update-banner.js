import { h, onAction } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';

const UPDATE_CHECK_EVERY = 60 * 60 * 1000; // re-check at most hourly when the app returns to the foreground

// Registers sw.js and shows «يتوفر تحديث — اضغط للتحديث» when a new version is waiting.
// The new version activates only after the tap (SKIP_WAITING); then the page reloads once.
export function registerServiceWorker(host) {
  if (!('serviceWorker' in navigator)) return;

  let waiting = null;
  let reloadOnChange = false;

  onAction('apply-update', () => {
    if (!waiting) return;
    reloadOnChange = true;
    waiting.postMessage({ type: 'SKIP_WAITING' });
  });

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Also fires on the very first install (clients.claim); reload only when the user asked.
    if (reloadOnChange) window.location.reload();
  });

  const showBanner = (worker) => {
    waiting = worker;
    if (host.querySelector('[data-action="apply-update"]')) return;
    host.append(h('button', { class: 'banner', type: 'button', 'data-action': 'apply-update' },
      icon('refresh'), t('update.available')));
  };

  const register = async () => {
    let registration;
    try {
      registration = await navigator.serviceWorker.register('./sw.js');
    } catch {
      return; // e.g. a flaky network on the first visit; the browser tries again next time
    }
    if (registration.waiting && navigator.serviceWorker.controller) showBanner(registration.waiting);
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) showBanner(worker);
      });
    });
    let lastCheck = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastCheck < UPDATE_CHECK_EVERY) return;
      lastCheck = Date.now();
      registration.update().catch(() => {});
    });
  };

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
