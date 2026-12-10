import { h } from '../ui/dom.js';
import { pageHeader, emptyState } from '../ui/components.js';
import { mountInstallSlot } from '../ui/install.js';
import { t } from '../i18n/index.js';

// Phase 0 placeholder. The real Today screen arrives in Phase 1.
export function mount(root) {
  const installSlot = h('div', { class: 'install-slot' });
  root.append(
    pageHeader({ title: t('nav.today') }),
    installSlot,
    emptyState({ title: t('today.emptyTitle'), text: t('common.soon', { phase: 1 }) }),
  );
  return mountInstallSlot(installSlot, { asCard: true });
}
