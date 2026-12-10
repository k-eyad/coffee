import { pageHeader, emptyState } from '../ui/components.js';
import { t } from '../i18n/index.js';

// Stand-in for the screens under «المزيد» that arrive in later phases.
function content(name) {
  if (name === 'review') return { title: t('more.review'), text: t('placeholder.review'), phase: 5 };
  return { title: t('more.stats'), text: t('placeholder.stats'), phase: 5 };
}

export function mount(root, { route }) {
  const { title, text, phase } = content(route.name);
  root.append(
    pageHeader({ title, back: true }),
    emptyState({ title: text, text: t('common.soon', { phase }) }),
  );
}
