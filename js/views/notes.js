import { pageHeader, emptyState } from '../ui/components.js';
import { t } from '../i18n/index.js';

// Phase 0 placeholder. The real Notes screen arrives in Phase 4.
export function mount(root) {
  root.append(
    pageHeader({ title: t('nav.notes') }),
    emptyState({ title: t('notes.emptyTitle'), text: t('common.soon', { phase: 4 }) }),
  );
}
