import { h } from '../ui/dom.js';
import { pageHeader } from '../ui/components.js';
import { mountInstallSlot } from '../ui/install.js';
import { THEMES, getThemePref, setThemePref } from '../ui/theme.js';
import { t } from '../i18n/index.js';
import { APP_VERSION } from '../version.js';

// Phase 0: theme, install and version. Areas, budgets, backup and the rest arrive in later phases.
export function mount(root) {
  const current = getThemePref();
  const labels = {
    dark: t('settings.theme.dark'),
    light: t('settings.theme.light'),
    system: t('settings.theme.system'),
  };
  const installSlot = h('div');

  root.append(
    pageHeader({ title: t('settings.title'), back: true }),
    h('h2', { class: 'section-title' }, t('settings.appearance')),
    h('section', { class: 'card' },
      h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': t('settings.theme') },
        THEMES.map((value) => h('label', null,
          h('input', { type: 'radio', name: 'theme', value, checked: value === current }),
          h('span', null, labels[value]))))),
    h('h2', { class: 'section-title' }, t('settings.app')),
    h('section', { class: 'card stack' },
      installSlot,
      h('p', { class: 'muted' }, t('settings.versionLine', { version: APP_VERSION }))),
  );

  const onChange = (event) => {
    if (event.target.name === 'theme') setThemePref(event.target.value);
  };
  root.addEventListener('change', onChange);
  const stopInstall = mountInstallSlot(installSlot, { showStatus: true });

  return () => {
    root.removeEventListener('change', onChange);
    stopInstall();
  };
}
