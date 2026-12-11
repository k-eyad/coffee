import { h } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';
import { getState } from '../store.js';
import { addDays, dayKey, diffDays, isDayKey } from '../dates.js';
import { parseHash } from '../router.js';
import { isPart, isPartDone, englishDayFor, isFullRoutine, partMinutes } from '../logic/routine.js';
import { VOCAB_TAGS, findDuplicate, recentValues, shadowingLog } from '../logic/english.js';
import { isNewCard } from '../logic/queue.js';
import { vocabCsv, vocabFileName } from '../logic/anki.js';
import {
  addVocab, deleteMilestone, deleteTest, deleteVocab, deleteWriting, englishAreaId, logShadowing, restoreMilestone,
  restoreTest, restoreVocab, restoreWriting, saveMilestone, saveTest, saveWriteup, setPartDone, updateVocab,
} from '../models/english.js';
import { currentSession } from '../models/sessions.js';
import { openSheet, closeSheet } from './sheet.js';
import { safely, showToast } from './toast.js';
import { maybeRequestPersist } from './storage.js';
import { deliverFile } from './files.js';
import { choiceChips, group, labeled, parseMinutes } from './fields.js';
import { daysLeft, englishPartLabel, formatMinutes } from './format.js';

// The English screens' actions and sheets (SPEC §6.4), loaded on demand: ticking and starting the
// routine parts, the shadowing timer and log, adding and editing words, the Anki export, writeups,
// milestones and placement tests.

const haptic = () => {
  if (getState().settings?.hapticsEnabled && navigator.vibrate) navigator.vibrate(12);
};

export const tagLabel = (tag) => ({ tech: t('vocab.tagTech'), academic: t('vocab.tagAcademic'), general: t('vocab.tagGeneral') }[tag] ?? tag);

// ---------- the routine ----------

export async function togglePart(part) {
  if (!isPart(part)) return;
  const { today, englishDays } = getState();
  const done = !isPartDone(englishDayFor(englishDays, today), part);
  const day = await setPartDone(today, part, done);
  if (!done) return;
  haptic();
  if (isFullRoutine(day)) showToast(t('english.routineDone'));
}

// ▶ of a part: vocabulary and writing open their screen with the timer in the bar at the top;
// shadowing asks what you will listen to, then shows the timer.
export async function startPart(part, router = null) {
  if (!isPart(part)) return;
  const focus = await import('./focus.js');
  if (focus.hasSession() || currentSession()) {
    focus.restoreFocus();
    focus.openOverlay(); // one session at a time: show the running one
    return;
  }
  const config = {
    areaId: englishAreaId(), studyType: 'english', englishPart: part, plannedMin: partMinutes(getState().settings, part),
  };
  if (part === 'shadowing') {
    openShadowingStart(config, focus);
    return;
  }
  const route = part === 'vocab' ? 'flashcards' : 'writing';
  if (router && parseHash(location.hash)?.name !== route) router.open(route);
  await focus.startSession(config, { minimized: true });
}

// ---------- shadowing ----------

const recentSources = () => recentValues(shadowingLog(getState().sessions).map((session) => session.source));

function minutesField(name, initial, choices) {
  const input = h('input', {
    class: 'input input-short', type: 'number', name, min: '1', max: '240', inputmode: 'numeric',
    value: String(initial), 'aria-label': t('duration.minutesLabel'),
  });
  const chips = h('div', { class: 'chip-row' }, choices.map((minutes) => h('button', {
    class: 'chip', type: 'button', 'data-minutes': String(minutes), 'aria-pressed': String(minutes === initial),
  }, formatMinutes(minutes))));
  const sync = () => {
    for (const chip of chips.children) chip.setAttribute('aria-pressed', String(Number(chip.dataset.minutes) === Number(input.value)));
  };
  chips.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-minutes]');
    if (!chip) return;
    input.value = chip.dataset.minutes;
    sync();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  input.addEventListener('input', sync);
  return { input, element: h('div', { class: 'estimate' }, chips, input) };
}

// Source: free text (title or link) with the recent sources one tap away.
function sourceField(value = '') {
  const input = h('input', {
    class: 'input', type: 'text', name: 'source', dir: 'auto', maxlength: '300', value,
    autocomplete: 'off', placeholder: t('shadowing.sourcePlaceholder'),
  });
  const recent = recentSources();
  const chips = recent.length > 0 && h('div', { class: 'chip-row' }, recent.slice(0, 4).map((text) => h('button', {
    class: 'chip chip-source', type: 'button', 'data-source': text, dir: 'auto',
  }, text)));
  if (chips) {
    chips.addEventListener('click', (event) => {
      const chip = event.target.closest('[data-source]');
      if (chip) input.value = chip.dataset.source;
    });
  }
  return { input, element: group(t('shadowing.source'), input, chips) };
}

function openShadowingStart(config, focus) {
  const formId = `shadowing-start-${Date.now()}`;
  const source = sourceField();
  const minutes = minutesField('minutes', config.plannedMin, [...new Set([10, 15, 20, 30, config.plannedMin])].sort((a, b) => a - b));
  const startLabel = h('span', null, t('focus.start', { time: formatMinutes(config.plannedMin) }));
  minutes.input.addEventListener('input', () => {
    startLabel.textContent = t('focus.start', { time: formatMinutes(parseMinutes(minutes.input.value, 240) ?? config.plannedMin) });
  });
  const form = h('form', { class: 'editor', id: formId, novalidate: true },
    h('p', { class: 'sheet-intro' }, t('shadowing.how')),
    source.element,
    group(t('focus.length'), minutes.element),
    h('button', { class: 'link-btn', type: 'button', 'data-shadowing': 'log' }, t('shadowing.logLink')));
  form.addEventListener('click', async (event) => {
    if (!event.target.closest('[data-shadowing="log"]')) return;
    await closeSheet();
    openShadowingLog({ source: source.input.value.trim() });
  });
  form.addEventListener('submit', safely(async (event) => {
    event.preventDefault();
    const plannedMin = parseMinutes(minutes.input.value, 240) ?? config.plannedMin;
    await closeSheet();
    await focus.startSession({ ...config, plannedMin, source: source.input.value.trim() || null });
  }));
  return openSheet({
    title: englishPartLabel('shadowing'),
    body: form,
    footer: h('div', { class: 'sheet-actions' }, h('button', { class: 'btn btn-primary', type: 'submit', form: formId }, icon('play'), startLabel)),
  });
}

// Shadowing done without the timer: source, minutes, day, note.
export function openShadowingLog({ source: initialSource = '' } = {}) {
  const { today, settings } = getState();
  const formId = `shadowing-log-${Date.now()}`;
  const source = sourceField(initialSource);
  const minutes = minutesField('minutes', partMinutes(settings, 'shadowing'), [10, 15, 20, 30]);
  const note = h('input', { class: 'input', type: 'text', name: 'note', dir: 'auto', maxlength: '300' });
  const form = h('form', { class: 'editor', id: formId, novalidate: true },
    source.element,
    group(t('focus.duration'), minutes.element),
    group(t('focus.when'), choiceChips('day', [
      { value: today, label: t('day.today') },
      { value: addDays(today, -1), label: t('day.yesterday') },
    ], today, { label: t('focus.when') })),
    labeled(t('focus.note'), note));
  form.addEventListener('submit', safely(async (event) => {
    event.preventDefault();
    const value = parseMinutes(minutes.input.value);
    if (!value) {
      minutes.input.focus();
      return;
    }
    const day = form.elements.namedItem('day')?.value || today;
    await closeSheet();
    const { completed } = await logShadowing({ day, minutes: value, source: source.input.value, note: note.value });
    showToast(completed ? t('english.routineDone') : t('focus.logged', { time: formatMinutes(value) }));
  }));
  return openSheet({
    title: t('shadowing.logTitle'),
    body: form,
    footer: h('div', { class: 'sheet-actions' }, h('button', { class: 'btn btn-primary', type: 'submit', form: formId }, t('focus.logSave'))),
  });
}

// ---------- vocabulary ----------

const recentVocabSources = () => recentValues(getState().vocab
  .filter((card) => !card.deletedAt)
  .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  .map((card) => card.source), 8);

// When the card comes back, in words.
export function vocabStatus(card, today) {
  if (card.suspended) return t('vocab.suspended');
  if (isNewCard(card)) return t('vocab.new');
  if (card.srs.due <= today) return t('vocab.dueToday');
  return daysLeft(diffDays(today, card.srs.due));
}

// Add (card = null, draft = prefilled fields) or edit a word. A new word can be saved with
// «أضف وأكمل», which keeps the source and tags for the next word of the same lecture.
export function openVocabEditor({ card = null, draft = {} } = {}) {
  const fields = { term: '', meaningAr: '', example: '', source: '', tags: [], ...draft, ...(card ?? {}) };
  const formId = `vocab-${card?.id ?? Date.now()}`;
  const listId = `${formId}-sources`;
  const term = h('input', {
    class: 'input input-large', type: 'text', name: 'term', dir: 'ltr', lang: 'en', maxlength: '120', value: fields.term,
    autocomplete: 'off', autocapitalize: 'none', enterkeyhint: 'next', placeholder: t('vocab.termPlaceholder'),
  });
  const duplicate = h('p', { class: 'field-hint', hidden: true });
  const meaning = h('input', {
    class: 'input', type: 'text', name: 'meaningAr', dir: 'auto', maxlength: '200', value: fields.meaningAr,
    autocomplete: 'off', placeholder: t('vocab.meaningPlaceholder'),
  });
  const example = h('textarea', {
    class: 'input textarea textarea-short', name: 'example', dir: 'ltr', lang: 'en', rows: '2', maxlength: '500',
    placeholder: t('vocab.examplePlaceholder'),
  }, fields.example);
  const source = h('input', {
    class: 'input', type: 'text', name: 'source', dir: 'auto', maxlength: '120', value: fields.source,
    list: listId, autocomplete: 'off', placeholder: t('vocab.sourcePlaceholder'),
  });
  const sources = h('datalist', { id: listId }, recentVocabSources().map((value) => h('option', { value })));
  const error = h('p', { class: 'field-error', hidden: true }, t('vocab.termRequired'));
  const suspended = card && h('label', { class: 'switch-row' },
    h('span', { class: 'switch-label' }, t('vocab.suspend')),
    h('input', { class: 'switch', type: 'checkbox', name: 'suspended', role: 'switch', checked: Boolean(card.suspended) }));
  const form = h('form', { class: 'editor', id: formId, novalidate: true },
    labeled(t('vocab.term'), term), error, duplicate,
    labeled(t('vocab.meaning'), meaning),
    labeled(t('vocab.example'), example),
    labeled(t('vocab.source'), source), sources,
    group(t('vocab.tags'), choiceChips('tags', VOCAB_TAGS.map((tag) => ({ value: tag, label: tagLabel(tag) })), fields.tags, {
      type: 'checkbox', label: t('vocab.tags'),
    })),
    suspended,
    card && h('p', { class: 'field-hint' }, t('vocab.progress', { status: vocabStatus(card, getState().today) })));

  const checkDuplicate = () => {
    const found = term.value.trim() && findDuplicate(getState().vocab, term.value, card?.id ?? null);
    duplicate.hidden = !found;
    if (found) duplicate.textContent = t('vocab.duplicate', { meaning: found.meaningAr || '—' });
  };
  term.addEventListener('input', () => {
    error.hidden = true;
    checkDuplicate();
  });
  checkDuplicate();

  const read = () => ({
    term: term.value.trim(),
    meaningAr: meaning.value,
    example: example.value,
    source: source.value,
    tags: [...form.querySelectorAll('input[name="tags"]:checked')].map((input) => input.value),
    ...(card ? { suspended: form.elements.namedItem('suspended').checked } : {}),
  });

  const saveNew = async (keepOpen) => {
    const values = read();
    if (!values.term) {
      error.hidden = false;
      term.focus();
      return;
    }
    const added = await addVocab(values);
    maybeRequestPersist();
    if (keepOpen) {
      showToast(t('vocab.added'), { undo: () => deleteVocab(added) });
      term.value = '';
      meaning.value = '';
      example.value = '';
      checkDuplicate();
      term.focus();
      return;
    }
    await closeSheet();
    showToast(t('vocab.added'), { undo: () => deleteVocab(added) });
  };

  form.addEventListener('submit', safely(async (event) => {
    event.preventDefault();
    if (!card) {
      await saveNew(false);
      return;
    }
    const values = read();
    if (!values.term) {
      error.hidden = false;
      term.focus();
      return;
    }
    await closeSheet();
    await updateVocab(card, values);
    showToast(t('toast.saved'));
  }));

  const footer = h('div', { class: 'sheet-actions' },
    card
      ? h('button', { class: 'btn btn-quiet', type: 'button', 'data-vocab': 'delete' }, icon('trash'), t('common.delete'))
      : h('button', { class: 'btn', type: 'button', 'data-vocab': 'more' }, t('vocab.addMore')),
    h('button', { class: 'btn btn-primary', type: 'submit', form: formId }, card ? t('common.save') : t('common.add')));
  footer.addEventListener('click', safely(async (event) => {
    const button = event.target.closest('[data-vocab]');
    if (!button) return;
    if (button.dataset.vocab === 'more') {
      await saveNew(true);
      return;
    }
    await closeSheet();
    await deleteVocab(card);
    showToast(t('vocab.deleted'), { undo: () => restoreVocab(card) });
  }));

  return openSheet({ title: card ? t('vocab.editTitle') : t('vocab.newTitle'), body: form, footer, focus: card ? null : term });
}

// Anki CSV (front, back, example, tags), shared or downloaded.
export async function exportVocab() {
  const { vocab, settings } = getState();
  if (!vocab.some((card) => !card.deletedAt)) {
    showToast(t('vocab.exportEmpty'));
    return;
  }
  const name = vocabFileName(dayKey(new Date(), settings.dayStartHour));
  const file = new File([vocabCsv(vocab)], name, { type: 'text/csv' });
  if (await deliverFile(file)) showToast(t('vocab.exported'));
}

// ---------- copying ----------

// The clipboard needs HTTPS (fine on GitHub Pages); when it is refused, the text is shown selected
// so it can be copied by hand.
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = h('textarea', { class: 'input textarea copy-area', dir: 'ltr', readonly: true, rows: '8' }, text);
    await openSheet({ title: t('writing.copyManual'), body: h('div', { class: 'stack' }, h('p', { class: 'sheet-intro' }, t('writing.copyManualHint')), area) });
    area.select();
    return false;
  }
}

// ---------- writeups, milestones, placement tests ----------

const dateInput = (name, value) => h('input', { class: 'input', type: 'date', name, value, required: true });

// A small editor sheet: fields [{ label, control }], extra content, onSave() runs after closing.
function recordSheet({ title, fields, extra = null, isNew, required, onSave, onDelete, deletedText, onRestore }) {
  const formId = `record-${Date.now()}`;
  const error = h('p', { class: 'field-error', hidden: true }, t('english.required'));
  const form = h('form', { class: 'editor', id: formId, novalidate: true },
    fields.map(({ label, control }) => labeled(label, control)), error, extra);
  form.addEventListener('submit', safely(async (event) => {
    event.preventDefault();
    const missing = required.find((control) => !control.value.trim());
    if (missing) {
      error.hidden = false;
      missing.focus();
      return;
    }
    await closeSheet();
    await onSave();
    showToast(t('toast.saved'));
  }));
  const footer = h('div', { class: 'sheet-actions' },
    !isNew && h('button', { class: 'btn btn-quiet', type: 'button', 'data-record': 'delete' }, icon('trash'), t('common.delete')),
    h('button', { class: 'btn btn-primary', type: 'submit', form: formId }, t('common.save')));
  footer.addEventListener('click', safely(async (event) => {
    if (!event.target.closest('[data-record="delete"]')) return;
    await closeSheet();
    await onDelete();
    showToast(deletedText, { undo: onRestore });
  }));
  return openSheet({ title, body: form, footer, focus: isNew ? fields[0].control : null });
}

export function openWriteupEditor(record = null) {
  const { today } = getState();
  const title = h('input', { class: 'input', type: 'text', name: 'title', dir: 'auto', maxlength: '200', value: record?.title ?? '', placeholder: t('writeups.titlePlaceholder') });
  const url = h('input', { class: 'input', type: 'url', name: 'url', dir: 'ltr', maxlength: '500', value: record?.url ?? '', placeholder: 'https://' });
  const date = dateInput('date', record?.date ?? today);
  return recordSheet({
    title: t('writeups.sheet'),
    fields: [{ label: t('writeups.name'), control: title }, { label: t('writeups.link'), control: url }, { label: t('english.date'), control: date }],
    isNew: !record,
    required: [title],
    onSave: () => saveWriteup(record, { title: title.value, url: url.value, date: isDayKey(date.value) ? date.value : today }),
    onDelete: () => deleteWriting(record),
    deletedText: t('english.deleted'),
    onRestore: () => restoreWriting(record),
  });
}

export function openMilestoneEditor(record = null) {
  const title = h('input', { class: 'input', type: 'text', name: 'title', dir: 'auto', maxlength: '120', value: record?.title ?? '', placeholder: t('milestones.titlePlaceholder') });
  const date = dateInput('targetDate', record?.targetDate ?? addDays(getState().today, 180));
  const done = h('input', { class: 'switch', type: 'checkbox', name: 'done', role: 'switch', checked: Boolean(record?.done) });
  return recordSheet({
    title: t('milestones.sheet'),
    fields: [{ label: t('milestones.name'), control: title }, { label: t('milestones.date'), control: date }],
    extra: h('label', { class: 'switch-row' }, h('span', { class: 'switch-label' }, t('milestones.done')), done),
    isNew: !record,
    required: [title, date],
    onSave: () => saveMilestone(record, { title: title.value, targetDate: isDayKey(date.value) ? date.value : record?.targetDate ?? getState().today, done: done.checked }),
    onDelete: () => deleteMilestone(record),
    deletedText: t('english.deleted'),
    onRestore: () => restoreMilestone(record),
  });
}

export function openTestEditor(record = null) {
  const { today } = getState();
  const name = h('input', { class: 'input', type: 'text', name: 'testName', dir: 'auto', maxlength: '120', value: record?.testName ?? '', placeholder: t('tests.namePlaceholder') });
  const result = h('input', { class: 'input', type: 'text', name: 'result', dir: 'auto', maxlength: '120', value: record?.result ?? '', placeholder: t('tests.resultPlaceholder') });
  const date = dateInput('date', record?.date ?? today);
  return recordSheet({
    title: t('tests.sheet'),
    fields: [{ label: t('tests.name'), control: name }, { label: t('tests.result'), control: result }, { label: t('english.date'), control: date }],
    isNew: !record,
    required: [name, result],
    onSave: () => saveTest(record, { testName: name.value, result: result.value, date: isDayKey(date.value) ? date.value : today }),
    onDelete: () => deleteTest(record),
    deletedText: t('english.deleted'),
    onRestore: () => restoreTest(record),
  });
}
