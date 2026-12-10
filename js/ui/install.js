import { h } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';

// Chrome fires `beforeinstallprompt` once the app is installable. We keep the event and show our own
// «ثبّت التطبيق» button instead of Chrome's mini-infobar.
let deferredPrompt = null;
let installedNow = false;
const listeners = new Set();

const notify = () => listeners.forEach((listener) => listener());

export function initInstall() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installedNow = true;
    notify();
  });
}

export const canInstall = () => deferredPrompt !== null;

export const isInstalled = () =>
  installedNow || window.matchMedia('(display-mode: standalone)').matches;

export async function promptInstall() {
  const prompt = deferredPrompt;
  if (!prompt) return 'unavailable';
  deferredPrompt = null; // the event can be used only once
  notify();
  await prompt.prompt();
  const { outcome } = await prompt.userChoice;
  return outcome;
}

// Keeps `slot` showing the install button when available (or, with showStatus, the install state).
// Returns a cleanup function for the view's unmount.
export function mountInstallSlot(slot, { asCard = false, showStatus = false } = {}) {
  const render = () => {
    let content = null;
    if (canInstall()) {
      content = h('div', { class: 'install' },
        h('p', null, t('install.hint')),
        h('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'install' },
          icon('install'), t('install.button')));
    } else if (showStatus) {
      content = h('p', { class: 'muted' }, isInstalled() ? t('install.installed') : t('install.viaMenu'));
    }
    if (content && asCard) content = h('section', { class: 'card' }, content);
    slot.replaceChildren(...(content ? [content] : []));
  };
  render();
  listeners.add(render);
  return () => listeners.delete(render);
}
