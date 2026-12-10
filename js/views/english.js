import { pageHeader, emptyState } from '../ui/components.js';
import { t } from '../i18n/index.js';

// Phase 0 placeholder. The real English screen arrives in Phase 3.
export function mount(root) {
  root.append(
    pageHeader({ title: t('nav.english') }),
    emptyState({ title: t('english.emptyTitle'), text: t('common.soon', { phase: 3 }) }),
  );
}
