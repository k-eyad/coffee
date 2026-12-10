import { h, setChildren } from '../ui/dom.js';
import { t } from '../i18n/index.js';
import { getState, subscribe } from '../store.js';
import { byCreated, inboxTasks } from '../logic/tasks.js';
import { taskRow } from '../ui/task-row.js';
import { addButton, pageHeader, taskSection } from '../ui/components.js';

// «صندوق الوارد»: captured tasks with no day and no week. Goal: empty it by deciding each one.
export function mount(root) {
  function render() {
    const state = getState();
    const tasks = inboxTasks(state.tasks).sort(byCreated);
    setChildren(root,
      pageHeader({ title: t('inbox.title'), back: true }),
      h('p', { class: 'page-intro muted' }, t('inbox.hint')),
      taskSection({
        title: t('inbox.list'),
        count: tasks.length ? String(tasks.length) : null,
        rows: tasks.map((task) => taskRow(task, { areas: state.areas, courses: state.courses, tracks: state.tracks })),
        empty: t('inbox.empty'),
        footer: addButton(t('inbox.add'), { 'data-action': 'capture' }),
      }),
    );
  }
  const unsubscribe = subscribe(render);
  render();
  return unsubscribe;
}
