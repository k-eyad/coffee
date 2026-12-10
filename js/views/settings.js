import { h, onAction, setChildren } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { getState, subscribe } from '../store.js';
import { dayKey, diffDays, isDayKey } from '../dates.js';
import { updateSettings } from '../models/settings.js';
import { pageHeader } from '../ui/components.js';
import { mountInstallSlot } from '../ui/install.js';
import { THEMES, getThemePref, setThemePref } from '../ui/theme.js';
import { requestPersist, storageStatus } from '../ui/storage.js';
import { safely } from '../ui/toast.js';
import { daysAgo, formatBytes, formatDateFull, formatMinutes } from '../ui/format.js';
import { APP_VERSION } from '../version.js';

// Settings: appearance, planning, focus, English, time and areas, the strategy lock, data, the app.
// Reminders arrive with their phase.

// Numeric settings changed with − / + : [step, min, max, default]. "a.b" is a field inside an
// object setting; the default covers settings saved before the field existed.
const STEPPERS = {
  top3Limit: [1, 1, 5, 3],
  sessionMin: [5, 5, 120, 25],
  longSessionMin: [5, 10, 180, 50],
  breakMin: [1, 1, 30, 5],
  'englishRoutine.vocabMin': [5, 5, 60, 10],
  'englishRoutine.shadowingMin': [5, 5, 60, 15],
  'englishRoutine.writingMin': [5, 5, 60, 5],
  newCardsPerDay: [5, 0, 50, 10],
  writeupTarget: [1, 1, 50, 10],
};

function readSetting(settings, key) {
  const [name, field] = key.split('.');
  const value = field ? settings[name]?.[field] : settings[name];
  return Number.isFinite(value) ? value : STEPPERS[key][3];
}

function settingPatch(settings, key, value) {
  const [name, field] = key.split('.');
  return field ? { [name]: { ...settings[name], [field]: value } } : { [name]: value };
}

export function mount(root) {
  let storage = null;
  const installSlot = h('div');

  const refreshStorage = async () => {
    storage = await storageStatus();
    render();
  };
  const offs = [
    onAction('settings-step', safely(async (el) => {
      const key = el.dataset.key;
      const [step, min, max] = STEPPERS[key];
      const { settings } = getState();
      const value = readSetting(settings, key) + step * Number(el.dataset.delta);
      await updateSettings(settingPatch(settings, key, Math.min(max, Math.max(min, value))));
    })),
    onAction('settings-persist', safely(async () => {
      await requestPersist();
      await refreshStorage();
    })),
  ];
  const onChange = safely(async (event) => {
    const { name, value, checked } = event.target;
    if (name === 'theme') setThemePref(value);
    else if (name === 'hapticsEnabled') await updateSettings({ hapticsEnabled: checked });
    else if (name === 'strategyLockUntil' && isDayKey(value)) await updateSettings({ strategyLockUntil: value });
  });
  root.addEventListener('change', onChange);

  const stepper = (key, label, hint, display) => {
    const value = readSetting(getState().settings, key);
    const [, min, max] = STEPPERS[key];
    return h('div', { class: 'setting-row' },
      h('div', null, h('p', null, label), hint && h('p', { class: 'field-hint' }, hint)),
      h('div', { class: 'stepper' },
        h('button', { class: 'icon-btn', type: 'button', 'data-action': 'settings-step', 'data-key': key, 'data-delta': '-1', 'aria-label': t('settings.less', { name: label }), disabled: value <= min }, icon('minus')),
        h('output', { class: 'stepper-value stepper-wide' }, display(value)),
        h('button', { class: 'icon-btn', type: 'button', 'data-action': 'settings-step', 'data-key': key, 'data-delta': '1', 'aria-label': t('settings.more', { name: label }), disabled: value >= max }, icon('plus'))));
  };

  const link = (route, iconName, label) => h('li', null,
    h('a', { class: 'list-row', href: `#/${route}`, 'data-action': 'open', 'data-route': route },
      icon(iconName), h('span', { class: 'list-row-label' }, label), icon('chevron')));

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
    const minutes = (value) => formatMinutes(value);
    setChildren(root,
      pageHeader({ title: t('settings.title'), back: true }),

      h('h2', { class: 'section-title' }, t('settings.appearance')),
      h('section', { class: 'card' },
        h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': t('settings.theme') },
          THEMES.map((value) => h('label', null,
            h('input', { type: 'radio', name: 'theme', value, checked: value === theme }),
            h('span', null, labels[value]))))),

      h('h2', { class: 'section-title' }, t('settings.planning')),
      h('section', { class: 'card stack' },
        stepper('top3Limit', t('settings.top3'), t('settings.top3Hint'), String)),

      h('h2', { class: 'section-title' }, t('settings.focus')),
      h('section', { class: 'card stack' },
        stepper('sessionMin', t('settings.sessionMin'), null, minutes),
        stepper('longSessionMin', t('settings.longSessionMin'), null, minutes),
        stepper('breakMin', t('settings.breakMin'), null, minutes),
        h('label', { class: 'switch-row' },
          h('span', { class: 'switch-label' }, t('settings.haptics')),
          h('input', { class: 'switch', type: 'checkbox', name: 'hapticsEnabled', role: 'switch', checked: settings.hapticsEnabled }))),

      h('h2', { class: 'section-title' }, t('settings.english')),
      h('section', { class: 'card stack' },
        stepper('englishRoutine.vocabMin', t('english.vocab'), null, minutes),
        stepper('englishRoutine.shadowingMin', t('english.shadowing'), null, minutes),
        stepper('englishRoutine.writingMin', t('english.writing'), null, minutes),
        stepper('newCardsPerDay', t('settings.newCards'), t('settings.newCardsHint'), String),
        stepper('writeupTarget', t('settings.writeupTarget'), null, String)),

      h('h2', { class: 'section-title' }, t('settings.time')),
      h('ul', { class: 'list' },
        link('areas', 'layers', t('settings.areasLink')),
        link('daytypes', 'calendar', t('settings.dayTypesLink'))),

      h('h2', { class: 'section-title' }, t('settings.strategy')),
      h('section', { class: 'card stack' },
        h('p', { class: 'with-icon' }, icon('lock'), t('settings.lockUntil', { date: formatDateFull(settings.strategyLockUntil) })),
        h('label', { class: 'field' },
          h('span', { class: 'field-label' }, t('settings.lockChange')),
          h('input', { class: 'input', type: 'date', name: 'strategyLockUntil', value: settings.strategyLockUntil })),
        h('p', { class: 'field-hint' }, t('settings.lockHint'))),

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
