import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { pageHeader } from '../ui/components.js';
import { t } from '../i18n/index.js';
import { APP_VERSION } from '../version.js';

export function mount(root) {
  const items = [
    { route: 'university', label: t('more.university') },
    { route: 'ideas', label: t('more.ideas') },
    { route: 'review', label: t('more.review') },
    { route: 'stats', label: t('more.stats') },
    { route: 'tracks', label: t('more.tracks') },
    { route: 'settings', label: t('more.settings') },
  ];
  root.append(
    pageHeader({ title: t('nav.more') }),
    h('ul', { class: 'list' }, items.map(({ route, label }) =>
      h('li', null,
        h('a', { class: 'list-row', href: `#/${route}`, 'data-action': 'open', 'data-route': route },
          h('span', { class: 'list-row-label' }, label),
          icon('chevron'))))),
    h('p', { class: 'about' }, t('more.aboutLine', { version: APP_VERSION })),
  );
}
