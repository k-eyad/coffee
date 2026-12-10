import { pageHeader, emptyState } from '../ui/components.js';
import { t } from '../i18n/index.js';

// Phase 0 placeholder. The real Week screen arrives in Phase 1.
export function mount(root) {
  root.append(
    pageHeader({ title: t('nav.week') }),
    emptyState({ title: t('week.emptyTitle'), text: t('common.soon', { phase: 1 }) }),
  );
}
