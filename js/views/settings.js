import { h, onAction, setChildren } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { getState, subscribe } from '../store.js';
import { dayKey, diffDays } from '../dates.js';
import { updateSettings } from '../models/settings.js';
import { pageHeader } from '../ui/components.js';
import { mountInstallSlot } from '../ui/install.js';
import { THEMES, getThemePref, setThemePref } from '../ui/theme.js';
import { requestPersist, storageStatus } from '../ui/storage.js';
import { safely } from '../ui/toast.js';
import { daysAgo, formatBytes } from '../ui/format.js';
import { APP_VERSION } from '../version.js';

// Phase 1: theme, the daily priority limit, backup export, storage protection, install, version.
// Areas, budgets, day types and the rest arrive with their phases.

export function mount(root) {
  let storage = null;
  const installSlot = h('div');

  const refreshStorage = async () => {
    storage = await storageStatus();
    render();
  };
  const offs = [
    onAction('settings-limit', safely(async (el) => {
      const limit = Math.min(5, Math.max(1, getState().settings.top3Limit + Number(el.dataset.delta)));
      await updateSettings({ top3Limit: limit });
    })),
    onAction('settings-persist', safely(async () => {
      await requestPersist();
      await refreshStorage();
    })),
  ];
  const onChange = (event) => {
    if (event.target.name === 'theme') setThemePref(event.target.value);
  };
  root.addEventListener('change', onChange);

  function storageLines() {
    if (!storage) return [];
    if (!storage.supported) return [h('p', { class: 'muted' }, t('settings.storageUnsupported'))];
    return [
      h('p', { class: `with-icon${storage.persisted ? '' : ' muted'}` }, icon('shield'),
        storage.persisted ? t('settings.persisted') : t('settings.notPersisted')),
      !storage.persisted && h('button', { class: 'btn btn-small', type: 'button', 'data-action': 'settings-persist' }, t('settings.requestPersist')),
      storage.usage !== null && h('p', { class: 'muted' }, t('settings.usage', { size: formatBytes(storage.usage) })),
    ];
  }

  function render() {
    const { settings, today } = getState();
    const theme = getThemePref();
    const labels = { dark: t('settings.theme.dark'), light: t('settings.theme.light'), system: t('settings.theme.system') };
    const lastBackupDay = settings.lastBackupAt ? dayKey(new Date(settings.lastBackupAt), settings.dayStartHour) : null;
    setChildren(root,
      pageHeader({ title: t('settings.title'), back: true }),

      h('h2', { class: 'section-title' }, t('settings.appearance')),
      h('section', { class: 'card' },
        h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': t('settings.theme') },
          THEMES.map((value) => h('label', null,
            h('input', { type: 'radio', name: 'theme', value, checked: value === theme }),
            h('span', null, labels[value]))))),

      h('h2', { class: 'section-title' }, t('settings.planning')),
      h('section', { class: 'card setting-row' },
        h('div', null, h('p', null, t('settings.top3')), h('p', { class: 'field-hint' }, t('settings.top3Hint'))),
        h('div', { class: 'stepper' },
          h('button', { class: 'icon-btn', type: 'button', 'data-action': 'settings-limit', 'data-delta': '-1', 'aria-label': t('course.decrease'), disabled: settings.top3Limit <= 1 }, icon('minus')),
          h('output', { class: 'stepper-value' }, String(settings.top3Limit)),
          h('button', { class: 'icon-btn', type: 'button', 'data-action': 'settings-limit', 'data-delta': '1', 'aria-label': t('course.increase'), disabled: settings.top3Limit >= 5 }, icon('plus')))),

      h('h2', { class: 'section-title' }, t('settings.data')),
      h('section', { class: 'card stack' },
        h('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'export-backup' }, icon('share'), t('settings.export')),
        h('p', { class: 'muted' }, lastBackupDay ? t('settings.lastBackup', { ago: daysAgo(diffDays(lastBackupDay, today)) }) : t('settings.noBackup')),
        ...storageLines()),

      h('h2', { class: 'section-title' }, t('settings.app')),
      h('section', { class: 'card stack' },
        installSlot,
        h('p', { class: 'muted' }, t('settings.versionLine', { version: APP_VERSION }))),
    );
  }

  const unsubscribe = subscribe(render);
  const stopInstall = mountInstallSlot(installSlot, { showStatus: true });
  render();
  refreshStorage().catch(console.error);
  return () => {
    unsubscribe();
    stopInstall();
    root.removeEventListener('change', onChange);
    offs.forEach((off) => off());
  };
}
