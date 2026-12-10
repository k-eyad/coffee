import { h, onAction, setChildren } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { getState, subscribe } from '../store.js';
import { isDayKey } from '../dates.js';
import { SELF_CHECKS, correctionText, countWords, dailyWritingFor, pastWritings } from '../logic/english.js';
import { englishDayFor, partMinutes } from '../logic/routine.js';
import { promptFor } from '../logic/prompts.js';
import { ENGLISH_STORES, saveDailyWriting } from '../models/english.js';
import { ensureStores, isLoaded } from '../models/load.js';
import { currentSession } from '../models/sessions.js';
import { pageHeader } from '../ui/components.js';
import { routineRows } from '../ui/english-row.js';
import { copyText } from '../ui/english.js';
import { showToast } from '../ui/toast.js';
import { formatDayLong, formatDayShort, formatMinutes } from '../ui/format.js';

// The 5-minute writing (SPEC §6.4): the day's prompt, an English editor with a word count and a
// self-check list, and «انسخ للتصحيح مع Claude». Saves as you type (after a short pause, and when
// leaving). The editor is built once, so re-rendering never moves the cursor. #/writing/<day>
// opens an earlier day's writing.

const AUTOSAVE_MS = 700;
const HISTORY = 10;

function checkLabel(key) {
  const labels = {
    capitals: t('writing.checkCapitals'),
    tense: t('writing.checkTense'),
    articles: t('writing.checkArticles'),
    punctuation: t('writing.checkPunctuation'),
  };
  return labels[key];
}

export function mount(root, { route, router }) {
  const today = getState().today;
  const day = isDayKey(route.param) && route.param <= today ? route.param : today;
  const isToday = day === today;
  let record = null;
  let prompt = promptFor(day);
  let offset = 0;
  let ready = false;
  let saveTimer = null;
  let saving = Promise.resolve();

  const promptText = h('p', { class: 'prompt prompt-large', dir: 'ltr', lang: 'en' }, prompt);
  const textarea = h('textarea', {
    class: 'input writing-text', name: 'text', dir: 'ltr', lang: 'en', rows: '9', maxlength: '20000',
    autocapitalize: 'sentences', disabled: true, placeholder: t('writing.placeholder'), 'aria-label': t('writing.label'),
  });
  const words = h('span', { class: 'word-count', 'aria-live': 'polite' });
  const status = h('span', { class: 'muted small' });
  const checks = h('fieldset', { class: 'checks', disabled: true },
    h('legend', { class: 'field-label' }, t('writing.checkTitle')),
    SELF_CHECKS.map((key) => h('label', { class: 'check-row' },
      h('input', { type: 'checkbox', name: key }),
      h('span', null, checkLabel(key)))));
  const dynamic = h('div');

  const readChecks = () => Object.fromEntries(SELF_CHECKS.map((key) => [key, checks.querySelector(`input[name="${key}"]`).checked]));
  const showCount = () => {
    words.textContent = t('english.words', { n: countWords(textarea.value) });
  };

  async function save() {
    clearTimeout(saveTimer);
    saveTimer = null;
    const text = textarea.value;
    const selfCheck = readChecks();
    if (!record && !text.trim() && !Object.values(selfCheck).some(Boolean)) return;
    record = await saveDailyWriting(record, { date: day, prompt, text, selfCheck });
    status.textContent = t('writing.saved');
  }
  // Saves run one after another, so the first word never creates two records.
  const queueSave = () => {
    saving = saving.then(save).catch((error) => {
      console.error(error);
      status.textContent = '';
      showToast(t('toast.saveFailed'));
    });
    return saving;
  };
  const flush = () => (saveTimer ? queueSave() : saving);

  textarea.addEventListener('input', () => {
    showCount();
    status.textContent = '';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(queueSave, AUTOSAVE_MS);
  });
  checks.addEventListener('change', () => queueSave());
  const onHide = () => {
    if (document.visibilityState === 'hidden') flush();
  };
  document.addEventListener('visibilitychange', onHide);

  const fullText = () => correctionText(textarea.value, prompt);
  const offs = [
    onAction('writing-prompt', () => {
      offset += 1;
      prompt = promptFor(day, offset);
      promptText.textContent = prompt;
      if (record) queueSave();
    }),
    onAction('writing-copy', async () => {
      if (!textarea.value.trim()) {
        textarea.focus();
        showToast(t('writing.empty'));
        return;
      }
      await flush();
      if (await copyText(fullText())) showToast(t('writing.copied'));
    }),
    onAction('writing-share', async () => {
      if (!textarea.value.trim()) return;
      await flush();
      try {
        await navigator.share({ text: fullText() });
      } catch (error) {
        if (error.name !== 'AbortError') console.error(error);
      }
    }),
    onAction('writing-open', (el) => {
      flush();
      router.open('writing', el.dataset.day);
    }),
  ];

  function init() {
    if (ready) return;
    ready = true;
    record = dailyWritingFor(getState().writing, day);
    if (record?.prompt) prompt = record.prompt;
    promptText.textContent = prompt;
    textarea.value = record?.text ?? '';
    for (const key of SELF_CHECKS) checks.querySelector(`input[name="${key}"]`).checked = Boolean(record?.selfCheck?.[key]);
    textarea.disabled = false;
    checks.disabled = false;
    showCount();
  }

  function renderDynamic() {
    const state = getState();
    if (!ready && ENGLISH_STORES.every(isLoaded)) init();
    const past = ready ? pastWritings(state.writing, state.today).filter((item) => item.date !== day).slice(0, HISTORY) : [];
    setChildren(dynamic,
      isToday && h('section', { class: 'task-section' }, routineRows(englishDayFor(state.englishDays, state.today), state.settings, {}, ['writing'])),
      past.length > 0 && h('section', { class: 'task-section' },
        h('div', { class: 'section-head' }, h('h2', null, t('writing.history'))),
        h('ul', { class: 'list' }, past.map((item) => h('li', null,
          h('button', { class: 'row-btn', type: 'button', 'data-action': 'writing-open', 'data-day': item.date },
            h('span', { class: 'log-source', dir: 'ltr', lang: 'en' }, item.prompt),
            h('span', { class: 'row-side' },
              h('span', { class: 'muted small' }, formatDayShort(item.date)),
              h('span', { class: 'badge' }, t('english.words', { n: item.wordCount })))))))));
  }

  const timerSlot = h('div', { class: 'review-bar' });
  const renderTimer = () => {
    setChildren(timerSlot,
      h('span', { class: 'muted small' }, isToday ? t('writing.hint') : formatDayLong(day)),
      isToday && !currentSession() && h('button', { class: 'chip chip-button', type: 'button', 'data-action': 'english-start', 'data-part': 'writing' },
        icon('timer'), t('review.timer', { time: formatMinutes(partMinutes(getState().settings, 'writing')) })));
  };

  setChildren(root,
    pageHeader({ title: t('english.writing'), back: true }),
    timerSlot,
    h('section', { class: 'card stack' },
      h('div', { class: 'section-head card-head' },
        h('h2', null, t('writing.prompt')),
        h('button', { class: 'link-btn section-action', type: 'button', 'data-action': 'writing-prompt' }, t('writing.another'))),
      promptText),
    h('div', { class: 'writing-editor' },
      textarea,
      h('div', { class: 'writing-meta' }, words, status)),
    checks,
    h('div', { class: 'writing-actions' },
      h('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'writing-copy' }, icon('copy'), t('writing.copy')),
      typeof navigator.share === 'function' && h('button', { class: 'btn', type: 'button', 'data-action': 'writing-share' }, t('writing.share'))),
    h('p', { class: 'field-hint' }, t('writing.copyHint')),
    dynamic);

  const render = () => {
    renderTimer();
    renderDynamic();
  };
  const unsubscribe = subscribe(render);
  render();
  ensureStores(ENGLISH_STORES).catch(console.error); // its setState runs render → init
  return () => {
    unsubscribe();
    flush();
    document.removeEventListener('visibilitychange', onHide);
    offs.forEach((off) => off());
  };
}
