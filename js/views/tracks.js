import { h, onAction, setChildren } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { getState, subscribe } from '../store.js';
import { dayKey, diffDays } from '../dates.js';
import { activeTrack, nextTrackTask } from '../logic/tracks.js';
import { isLocked } from '../logic/strategy.js';
import { activateTrack, addTrack, deleteTrack, restoreTrack, updateTrack } from '../models/tracks.js';
import { addIdea } from '../models/ideas.js';
import { areaByKey } from '../models/areas.js';
import { addButton, pageHeader } from '../ui/components.js';
import { openLockSheet } from '../ui/lock-sheet.js';
import { openSheet, closeSheet } from '../ui/sheet.js';
import { taskRow } from '../ui/task-row.js';
import { safely, showToast } from '../ui/toast.js';
import { daysAgo, formatDateFull, isolate } from '../ui/format.js';
import { labeled } from '../ui/fields.js';

// «المسارات»: one active self-study track at a time (SPEC §3.7). Switching asks for confirmation and
// explains the rule; a new track during the strategy lock goes to the parking lot or needs a reason.

const findTrack = (id) => getState().tracks.find((track) => track.id === id) ?? null;

function openTrackEditor(track = null) {
  const formId = `track-${track?.id ?? 'new'}`;
  const name = h('input', { class: 'input', type: 'text', name: 'name', dir: 'auto', maxlength: '100', value: track?.name ?? '', placeholder: t('tracks.namePlaceholder') });
  const notes = h('textarea', { class: 'input textarea', name: 'notes', rows: '3', dir: 'auto', maxlength: '2000' }, track?.notes ?? '');
  const error = h('p', { class: 'field-error', hidden: true }, t('tracks.nameRequired'));
  const form = h('form', { class: 'editor', id: formId, novalidate: true },
    labeled(t('tracks.name'), name), error,
    labeled(t('tracks.notes'), notes, t('tracks.notesHint')));
  const footer = h('div', { class: 'sheet-actions' },
    track && h('button', { class: 'btn btn-quiet', type: 'button', 'data-track-editor': 'delete' }, icon('trash'), t('common.delete')),
    h('button', { class: 'btn btn-primary', type: 'submit', form: formId }, t('common.save')));

  form.addEventListener('submit', safely(async (event) => {
    event.preventDefault();
    const fields = { name: name.value.trim(), notes: notes.value.trim() };
    if (!fields.name) {
      error.hidden = false;
      name.focus();
      return;
    }
    await closeSheet();
    if (track) {
      await updateTrack(track, fields);
      showToast(t('toast.saved'));
      return;
    }
    const { settings, today } = getState();
    if (!isLocked(settings.strategyLockUntil, today)) {
      await addTrack(fields);
      showToast(t('tracks.added'));
      return;
    }
    openLockSheet({
      title: t('tracks.lockedTitle'),
      subject: fields.name,
      until: settings.strategyLockUntil,
      onPark: async () => {
        await addIdea({ title: fields.name, details: fields.notes });
        showToast(t('ideas.added'));
      },
      onOverride: async (reason) => {
        await addTrack({ ...fields, overrideReason: reason });
        showToast(t('tracks.added'));
      },
    });
  }));
  footer.addEventListener('click', safely(async (event) => {
    if (!event.target.closest('[data-track-editor="delete"]')) return;
    await closeSheet();
    await deleteTrack(track);
    showToast(t('tracks.deleted'), { undo: () => restoreTrack(track) });
  }));
  return openSheet({ title: track ? t('tracks.editTitle') : t('tracks.newTitle'), body: form, footer, focus: track ? null : name });
}

function confirmActivate(track) {
  const current = activeTrack(getState().tracks);
  if (!current) return activateTrack(track.id).then(() => showToast(t('tracks.activated')));
  const confirm = h('button', { class: 'btn btn-primary btn-block', type: 'button' }, t('tracks.switchConfirm'));
  confirm.addEventListener('click', safely(async () => {
    await closeSheet();
    await activateTrack(track.id);
    showToast(t('tracks.activated'));
  }));
  return openSheet({
    title: t('tracks.switchTitle'),
    body: h('div', { class: 'stack' },
      h('p', null, t('tracks.switchText', { next: isolate(track.name), current: isolate(current.name) })),
      h('p', { class: 'muted' }, t('tracks.rule')),
      confirm),
  });
}

export function mount(root) {
  let showDone = false;
  const offs = [
    onAction('track-activate', safely((el) => confirmActivate(findTrack(el.dataset.id)))),
    onAction('track-pause', safely(async (el) => {
      await updateTrack(findTrack(el.dataset.id), { status: 'paused' });
      showToast(t('tracks.paused'));
    })),
    onAction('track-done', safely(async (el) => {
      const track = findTrack(el.dataset.id);
      await updateTrack(track, { status: 'done' });
      showToast(t('tracks.finished'), { undo: () => restoreTrack(track) });
    })),
    onAction('track-edit', (el) => openTrackEditor(findTrack(el.dataset.id))),
    onAction('track-add', () => openTrackEditor()),
    onAction('tracks-done', () => {
      showDone = !showDone;
      render();
    }),
  ];

  function activeCard(track, state) {
    const next = nextTrackTask(state.tasks, track.id);
    const since = track.startedAt ? diffDays(dayKey(new Date(track.startedAt), state.settings.dayStartHour), state.today) : null;
    const techArea = areaByKey('tech');
    return h('section', { class: 'card track is-active' },
      h('p', { class: 'eyebrow with-icon' }, icon('flag'), t('tracks.active')),
      h('h2', { class: 'track-name', dir: 'auto' }, track.name),
      since !== null && h('p', { class: 'muted small' }, t('tracks.since', { ago: daysAgo(since) })),
      track.notes && h('p', { class: 'track-notes', dir: 'auto' }, track.notes),
      h('p', { class: 'field-label' }, t('tracks.next')),
      next
        ? h('ul', { class: 'task-list' }, taskRow(next, { areas: state.areas, courses: state.courses, showDate: true }))
        : h('p', { class: 'section-empty' }, t('tracks.noNext')),
      addButton(t('tracks.addStep'), { 'data-action': 'capture-track', 'data-track': track.id, 'data-area': techArea?.id ?? '' }),
      h('div', { class: 'chip-row track-actions' },
        h('button', { class: 'btn btn-small', type: 'button', 'data-action': 'track-done', 'data-id': track.id }, icon('check'), t('tracks.markDone')),
        h('button', { class: 'btn btn-small btn-quiet', type: 'button', 'data-action': 'track-pause', 'data-id': track.id }, icon('pause'), t('tracks.pause')),
        h('button', { class: 'btn btn-small btn-quiet', type: 'button', 'data-action': 'track-edit', 'data-id': track.id }, icon('edit'), t('common.edit'))));
  }

  const trackRow = (track, done = false) => h('li', { class: 'track-row' },
    h('span', { class: 'track-row-name', dir: 'auto' }, track.name),
    !done && h('button', { class: 'btn btn-small', type: 'button', 'data-action': 'track-activate', 'data-id': track.id }, t('tracks.activate')),
    h('button', { class: 'icon-btn', type: 'button', 'data-action': 'track-edit', 'data-id': track.id, 'aria-label': t('common.edit') }, icon('edit')));

  function render() {
    const state = getState();
    const tracks = state.tracks.filter((track) => !track.deletedAt);
    const active = activeTrack(tracks);
    const paused = tracks.filter((track) => track.status === 'paused');
    const done = tracks.filter((track) => track.status === 'done');
    const locked = isLocked(state.settings.strategyLockUntil, state.today);
    setChildren(root,
      pageHeader({ title: t('tracks.title'), back: true }),
      h('p', { class: 'page-intro muted' }, t('tracks.rule')),
      active ? activeCard(active, state) : h('section', { class: 'card empty' }, h('p', { class: 'empty-title' }, t('tracks.noneActive'))),
      paused.length > 0 && h('section', { class: 'task-section' },
        h('div', { class: 'section-head' }, h('h2', null, t('tracks.pausedTitle')), h('span', { class: 'section-count' }, String(paused.length))),
        h('ul', { class: 'list' }, paused.map((track) => trackRow(track)))),
      h('button', { class: 'btn btn-block', type: 'button', 'data-action': 'track-add' }, locked ? icon('lock') : icon('plus'), t('tracks.add')),
      locked && h('p', { class: 'field-hint' }, t('tracks.lockedHint', { date: formatDateFull(state.settings.strategyLockUntil) })),
      done.length > 0 && h('section', { class: 'task-section' },
        h('button', { class: 'link-btn', type: 'button', 'data-action': 'tracks-done', 'aria-expanded': String(showDone) },
          showDone ? t('tracks.doneHide') : t('tracks.doneShow', { n: done.length })),
        showDone && h('ul', { class: 'list' }, done.map((track) => trackRow(track, true)))),
    );
  }

  const unsubscribe = subscribe(render);
  render();
  return () => {
    unsubscribe();
    offs.forEach((off) => off());
  };
}
