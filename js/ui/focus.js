import { h, setChildren, svg } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/index.js';
import { getState } from '../store.js';
import { nowIso } from '../ids.js';
import { addDays } from '../dates.js';
import * as focus from '../logic/focus.js';
import { createSession, currentSession, discardSession, saveSession } from '../models/sessions.js';
import { findTask, setTaskDone } from '../models/tasks.js';
import { markSessionPart } from '../models/english.js';
import { openSheet, closeSheet, isSheetOpen } from './sheet.js';
import { showToast } from './toast.js';
import { openCapture } from './capture.js';
import { englishPartLabel, formatMinutes, isolate, ratingLabel, studyTypeLabel } from './format.js';
import { choiceChips, group, labeled, parseMinutes } from './fields.js';

// The focus session: a full-screen timer (SPEC §6.3). Loaded on demand.
// - Time comes from timestamps (logic/focus.js); the record is saved on start, pause, resume, finish.
// - The screen stays awake while it runs; the end plays a soft tone and vibrates.
// - Back (or ⌄) minimizes it to the bar at the top; the session keeps running.
// - After more than 10 s away: «هل خرجت لشيء آخر؟». If it ended while away: «هل واصلت العمل؟».
// - English routine parts (session.englishPart): vocabulary and writing start minimized, so the
//   review cards or the editor stay usable under the bar; shadowing happens in another app, so
//   leaving is not an interruption; a routine part ends without «تكمل؟» or the break screen.

const RING_R = 108;
const RING_LEN = 2 * Math.PI * RING_R;

const state = {
  session: null, // the running or paused record
  pending: null, // null | 'interruption' | 'away' | 'extend' | 'stop' | 'finish' | 'break'
  hiddenAt: null, // when the page went to the background (memory only)
  finish: null, // { minutes, rating }
  last: null, // settings of the last session, for «جلسة أخرى»
  overlay: null, // the overlay element while it is open
  ticker: null,
  wakeLock: null,
};
let audio = null;
let initialized = false;

function init() {
  if (initialized) return;
  initialized = true;
  document.addEventListener('visibilitychange', onVisibility);
}

// ---------- helpers ----------

function targetOf(session) {
  if (session.englishPart) {
    const part = englishPartLabel(session.englishPart);
    return session.source ? `${part}: ${isolate(session.source)}` : part;
  }
  const { areas, courses } = getState();
  const task = session.taskId ? findTask(session.taskId) : null;
  const course = courses.find((item) => item.id === session.courseId);
  const area = areas.find((item) => item.id === session.areaId);
  return task?.title ?? course?.name ?? area?.name ?? t('focus.free');
}

function configForTask(taskId) {
  const task = taskId ? findTask(taskId) : null;
  const area = getState().areas.find((item) => item.id === task?.areaId);
  return {
    taskId: task?.id ?? null,
    areaId: task?.areaId ?? null,
    courseId: task?.courseId ?? null,
    trackId: task?.trackId ?? null,
    studyType: focus.defaultStudyType(area?.key),
  };
}

const configOf = (session) => ({
  taskId: session.taskId,
  areaId: session.areaId,
  courseId: session.courseId,
  trackId: session.trackId,
  studyType: session.studyType,
  englishPart: session.englishPart ?? null,
  source: session.source ?? null,
});

async function persist(session) {
  state.session = await saveSession(session);
}

// ---------- sound, vibration, wake lock ----------

function prepareAudio() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch {
    audio = null;
  }
}

function chime() {
  if (!audio || audio.state !== 'running') return;
  const start = audio.currentTime + 0.02;
  for (const [frequency, delay] of [[660, 0], [880, 0.24]]) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start + delay);
    gain.gain.exponentialRampToValueAtTime(0.22, start + delay + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + delay + 0.7);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(start + delay);
    oscillator.stop(start + delay + 0.75);
  }
}

function signalEnd() {
  chime();
  if (getState().settings?.hapticsEnabled) navigator.vibrate?.([180, 90, 180]);
}

async function keepAwake() {
  if (!('wakeLock' in navigator) || state.wakeLock || !state.overlay) return;
  if (state.session?.status !== 'running' || document.visibilityState !== 'visible') return;
  try {
    const lock = await navigator.wakeLock.request('screen');
    state.wakeLock = lock;
    lock.addEventListener('release', () => {
      if (state.wakeLock === lock) state.wakeLock = null;
    });
  } catch {
    // Not allowed (battery saver, …): the timer still works from timestamps.
  }
}

function allowSleep() {
  const lock = state.wakeLock;
  state.wakeLock = null;
  lock?.release().catch(() => {});
}

// ---------- the clock ----------

function startTicker() {
  if (state.ticker || !state.session) return;
  state.ticker = setInterval(tick, 500);
  tick();
}

function stopTicker() {
  clearInterval(state.ticker);
  state.ticker = null;
}

function tick() {
  const { session } = state;
  if (!session) return;
  const now = Date.now();
  if (session.status === 'running' && !state.pending && focus.isTimeUp(session, now)) {
    timeUp();
    return;
  }
  updateClock(now);
  renderBar(now);
}

function timeUp() {
  signalEnd();
  allowSleep();
  const { session } = state;
  const canExtend = focus.canExtend(session, getState().settings.sessionMin);
  state.pending = canExtend ? 'extend' : 'finish';
  if (!canExtend) state.finish = { minutes: session.plannedMin, rating: null };
  if (state.overlay) render();
  else openOverlay();
}

function onVisibility() {
  if (!state.session) return;
  if (document.visibilityState === 'hidden') {
    state.hiddenAt = Date.now();
    stopTicker();
    return;
  }
  const now = Date.now();
  const away = state.hiddenAt ? now - state.hiddenAt : 0;
  const { session } = state;
  if (session.status === 'running' && !state.pending) {
    if (focus.isTimeUp(session, now)) endedAway();
    else if (focus.isInterruption(away) && focus.checksInterruptions(session)) state.pending = 'interruption';
  }
  if (state.pending !== 'away') state.hiddenAt = null;
  startTicker();
  keepAwake();
  render();
}

// The time ran out while the app was in the background (or closed). Shadowing was meant to happen
// elsewhere, so it is saved as planned; otherwise ask whether the work went on.
function endedAway() {
  if (focus.checksInterruptions(state.session)) {
    state.pending = 'away';
    return;
  }
  state.pending = 'finish';
  state.finish = { minutes: state.session.plannedMin, rating: null };
}

function updateClock(now) {
  const overlay = state.overlay;
  const { session } = state;
  if (!overlay || !session) return;
  const time = overlay.querySelector('.focus-time');
  const ring = overlay.querySelector('.ring-progress');
  if (time) time.textContent = focus.formatClock(focus.remainingMs(session, now));
  if (ring) {
    const done = Math.min(1, focus.elapsedMs(session, now) / focus.plannedMs(session));
    ring.setAttribute('stroke-dashoffset', String(RING_LEN * done));
  }
}

// ---------- the bar shown while minimized ----------

function renderBar(now = Date.now()) {
  const bar = document.getElementById('focusbar');
  if (!bar) return;
  const show = Boolean(state.session) && !state.overlay;
  bar.hidden = !show;
  document.body.classList.toggle('has-focusbar', show);
  if (!show) return;
  const { session } = state;
  let label = focus.formatClock(focus.remainingMs(session, now));
  if (state.pending) label = t('focus.barWaiting');
  else if (session.status === 'paused') label = t('focus.barPaused');
  bar.replaceChildren(icon('timer'), h('span', { class: 'focusbar-time' }, label), h('span', { class: 'focusbar-title', dir: 'auto' }, targetOf(session)));
}

// ---------- the overlay ----------

function onPop() {
  if (!history.state?.focus) closeOverlayDom();
}

function onKey(event) {
  if (event.key === 'Escape' && !isSheetOpen()) minimize();
}

export function openOverlay() {
  init();
  if (!state.session && state.pending !== 'break') return;
  if (!state.overlay) {
    const overlay = h('div', { class: 'focus', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('focus.title'), tabindex: '-1' });
    overlay.addEventListener('click', onOverlayClick);
    overlay.addEventListener('input', onOverlayInput);
    document.body.append(overlay);
    document.body.classList.add('has-focus');
    state.overlay = overlay;
    history.pushState({ ...(history.state ?? {}), focus: true }, '');
    window.addEventListener('popstate', onPop);
    document.addEventListener('keydown', onKey);
    overlay.focus({ preventScroll: true });
  }
  render();
  startTicker();
  keepAwake();
}

function closeOverlayDom() {
  window.removeEventListener('popstate', onPop);
  document.removeEventListener('keydown', onKey);
  state.overlay?.remove();
  state.overlay = null;
  document.body.classList.remove('has-focus');
  allowSleep();
  if (!state.session) {
    stopTicker();
    state.pending = null;
  }
  renderBar();
}

export function minimize() {
  if (state.overlay) history.back(); // popstate closes it
}

function card(title, actions) {
  return h('section', { class: 'focus-card', role: 'status' },
    h('p', { class: 'focus-card-title' }, title),
    h('div', { class: 'focus-card-actions' }, actions));
}

const action = (key, label, primary = false) => h('button', {
  class: `btn${primary ? ' btn-primary' : ''}`, type: 'button', 'data-focus': key,
}, label);

function pendingCard(now) {
  const { session, pending } = state;
  if (pending === 'interruption') {
    return card(t('focus.leftTitle'), [action('distracted', t('focus.leftYes')), action('screen', t('focus.leftNo'), true)]);
  }
  if (pending === 'away') {
    const until = state.hiddenAt ? focus.workedMinutes(session, state.hiddenAt, { capAtPlanned: true }) : null;
    return card(t('focus.awayTitle'), [
      action('away-full', t('focus.awayFull', { time: formatMinutes(session.plannedMin) }), true),
      until ? action('away-partial', t('focus.awayPartial', { time: formatMinutes(until) })) : action('away-discard', t('focus.awayDiscard')),
    ]);
  }
  if (pending === 'extend') {
    return card(t('focus.extendTitle'), [
      action('extend', t('focus.extendYes', { time: formatMinutes(getState().settings.sessionMin) }), true),
      action('extend-no', t('focus.extendNo')),
    ]);
  }
  if (pending === 'stop') {
    const minutes = focus.workedMinutes(session, now);
    return card(t('focus.stopTitle', { time: formatMinutes(minutes) }), [
      minutes > 0 && action('stop-save', t('focus.stopSave'), true),
      action('stop-discard', t('focus.stopDiscard')),
      action('stop-cancel', t('focus.stopCancel')),
    ]);
  }
  return null;
}

function timerView(now) {
  const { session } = state;
  const ring = svg('svg', { class: 'focus-ring', viewBox: '0 0 240 240', 'aria-hidden': 'true' },
    svg('circle', { class: 'ring-track', cx: '120', cy: '120', r: String(RING_R) }),
    svg('circle', {
      class: 'ring-progress', cx: '120', cy: '120', r: String(RING_R),
      'stroke-dasharray': String(RING_LEN), 'stroke-dashoffset': '0', transform: 'rotate(-90 120 120)',
    }));
  const paused = session.status === 'paused';
  return h('div', { class: 'focus-main' },
    h('p', { class: 'focus-target', dir: 'auto' }, targetOf(session)),
    h('div', { class: 'focus-clock' }, ring, h('p', { class: 'focus-time', role: 'timer' })),
    h('p', { class: 'focus-state' }, paused ? t('focus.paused') : t('focus.minutesPlanned', { time: formatMinutes(session.plannedMin) })),
    !state.pending && h('div', { class: 'focus-controls' },
      paused
        ? h('button', { class: 'btn btn-primary', type: 'button', 'data-focus': 'resume' }, icon('play'), t('focus.resume'))
        : h('button', { class: 'btn', type: 'button', 'data-focus': 'pause' }, icon('pause'), t('focus.pause')),
      h('button', { class: 'btn', type: 'button', 'data-focus': 'stop' }, icon('stop'), t('focus.stop'))),
    !state.pending && h('button', { class: 'btn btn-quiet', type: 'button', 'data-focus': 'capture' }, icon('bulb'), t('focus.capture')),
    pendingCard(now));
}

function finishView() {
  const { session, finish } = state;
  const task = session.taskId ? findTask(session.taskId) : null;
  return h('div', { class: 'focus-main focus-finish' },
    h('p', { class: 'focus-done-title' }, t('focus.doneTitle')),
    h('p', { class: 'focus-done-sub' }, t('focus.doneSub', { time: formatMinutes(finish.minutes), title: isolate(targetOf(session)) })),
    h('p', { class: 'field-label' }, t('focus.rateTitle')),
    h('div', { class: 'rating' }, [1, 2, 3].map((value) => h('button', {
      class: 'choice', type: 'button', 'aria-pressed': String(finish.rating === value), 'data-focus': 'rate', 'data-value': String(value),
    }, h('span', { class: 'choice-label' }, ratingLabel(value))))),
    labeled(t('focus.note'), h('input', {
      class: 'input', type: 'text', name: 'focusNote', dir: 'auto', maxlength: '300', placeholder: t('focus.notePlaceholder'),
    })),
    task && task.status === 'todo' && h('label', { class: 'switch-row' },
      h('span', { class: 'switch-label' }, t('focus.taskDone')),
      h('input', { class: 'switch', type: 'checkbox', name: 'taskDone', role: 'switch' })),
    h('button', { class: 'btn btn-primary btn-block', type: 'button', 'data-focus': 'save' }, t('common.save')));
}

function breakView() {
  const { settings } = getState();
  return h('div', { class: 'focus-main focus-finish' },
    h('p', { class: 'focus-done-title' }, t('focus.breakTitle', { time: formatMinutes(settings.breakMin) })),
    h('p', { class: 'focus-done-sub' }, t('focus.breakText')),
    h('div', { class: 'focus-controls' },
      h('button', { class: 'btn btn-primary', type: 'button', 'data-focus': 'again' }, icon('play'), t('focus.again', { time: formatMinutes(settings.sessionMin) })),
      h('button', { class: 'btn', type: 'button', 'data-focus': 'close' }, t('focus.close'))));
}

function render() {
  renderBar();
  const overlay = state.overlay;
  if (!overlay) return;
  const now = Date.now();
  const { session, pending } = state;
  let body;
  if (pending === 'break') body = breakView();
  else if (pending === 'finish') body = finishView();
  else body = timerView(now);
  setChildren(overlay,
    h('div', { class: 'focus-top' },
      h('button', { class: 'icon-btn', type: 'button', 'data-focus': 'minimize', 'aria-label': t('focus.minimize') }, icon('chevronDown')),
      session && h('span', { class: 'chip chip-small' }, studyTypeLabel(session.studyType))),
    body);
  updateClock(now);
}

function onOverlayInput() {
  // Typing in the note must not re-render (that would drop the text); nothing to do here.
}

async function onOverlayClick(event) {
  const el = event.target.closest('[data-focus]');
  if (!el) return;
  try {
    await handle(el.dataset.focus, el);
  } catch (error) {
    console.error(error);
    showToast(t('toast.saveFailed'));
  }
}

function endSession() {
  state.session = null;
  state.pending = null;
  state.finish = null;
  state.hiddenAt = null;
  stopTicker();
  allowSleep();
  if (state.overlay) minimize();
  else renderBar();
}

async function handle(key, el) {
  const now = nowIso();
  const { session } = state;
  switch (key) {
    case 'minimize':
      minimize();
      break;
    case 'pause':
      await persist(focus.pauseSession(session, now));
      allowSleep();
      render();
      break;
    case 'resume':
      prepareAudio();
      await persist(focus.resumeSession(session, now));
      keepAwake();
      render();
      break;
    case 'stop':
      state.pending = 'stop';
      render();
      break;
    case 'stop-cancel':
    case 'screen':
      state.pending = null;
      state.hiddenAt = null;
      render();
      break;
    case 'distracted':
      await persist(focus.addInterruption(session, now));
      state.pending = null;
      state.hiddenAt = null;
      render();
      break;
    case 'stop-save':
      state.finish = { minutes: focus.workedMinutes(session, Date.now()), rating: null };
      state.pending = 'finish';
      render();
      break;
    case 'stop-discard':
    case 'away-discard':
      await discardSession(session);
      endSession();
      showToast(t('focus.discarded'));
      break;
    case 'away-full':
      state.finish = { minutes: session.plannedMin, rating: null };
      state.pending = 'finish';
      state.hiddenAt = null;
      render();
      break;
    case 'away-partial':
      state.finish = { minutes: focus.workedMinutes(session, state.hiddenAt, { capAtPlanned: true }), rating: null };
      state.pending = 'finish';
      state.hiddenAt = null;
      render();
      break;
    case 'extend':
      await persist(focus.extendSession(session, getState().settings.sessionMin, now));
      state.pending = null;
      keepAwake();
      render();
      break;
    case 'extend-no':
      state.finish = { minutes: session.plannedMin, rating: null };
      state.pending = 'finish';
      render();
      break;
    case 'capture':
      openCapture({ inbox: true });
      break;
    case 'rate':
      state.finish.rating = Number(el.dataset.value);
      for (const button of state.overlay.querySelectorAll('[data-focus="rate"]')) {
        button.setAttribute('aria-pressed', String(button === el));
      }
      break;
    case 'save':
      await saveFinish();
      break;
    case 'again':
      await startSession({ ...state.last, plannedMin: getState().settings.sessionMin });
      break;
    case 'close':
      state.pending = null;
      minimize();
      break;
    default:
      break;
  }
}

async function saveFinish() {
  const overlay = state.overlay;
  const note = overlay.querySelector('input[name="focusNote"]')?.value ?? '';
  const taskDone = overlay.querySelector('input[name="taskDone"]')?.checked ?? false;
  const done = focus.completeSession(state.session, {
    nowIso: nowIso(), actualMin: state.finish.minutes, focusRating: state.finish.rating, note,
  });
  await saveSession(done);
  if (taskDone && done.taskId) await setTaskDone(done.taskId, true);
  if (done.englishPart) {
    const completed = await markSessionPart(done);
    endSession();
    showToast(completed ? t('english.routineDone') : t('focus.saved', { time: formatMinutes(done.actualMin) }));
    return;
  }
  state.last = configOf(done);
  state.session = null;
  state.finish = null;
  state.pending = 'break';
  stopTicker();
  allowSleep();
  render();
  showToast(t('focus.saved', { time: formatMinutes(done.actualMin) }));
}

// ---------- starting ----------

export const hasSession = () => Boolean(state.session);

// minimized: run in the bar at the top (the English review and writing screens stay usable).
export async function startSession(config, { minimized = false } = {}) {
  init();
  if (state.session) {
    openOverlay();
    return;
  }
  prepareAudio();
  state.session = await createSession({ ...config, startedAt: nowIso() });
  state.pending = null;
  state.finish = null;
  state.hiddenAt = null;
  state.last = configOf(state.session);
  if (minimized) startTicker();
  else openOverlay();
}

// «ابدأ 5 دقائق»: no questions, start small.
export function quickStart(taskId) {
  return startSession({ ...configForTask(taskId), plannedMin: focus.QUICK_START_MIN });
}

// After an app restart: bring back a running or paused session.
export function restoreFocus() {
  init();
  const session = currentSession();
  if (!session || state.session) return;
  state.session = session;
  state.hiddenAt = null; // unknown: the app was closed
  state.pending = null;
  if (session.status === 'running' && focus.isTimeUp(session, Date.now())) endedAway();
  state.last = configOf(session);
  openOverlay();
}

export function openFocusSetup({ taskId = null } = {}) {
  init();
  if (state.session) {
    openOverlay();
    return undefined;
  }
  const { settings } = getState();
  const task = taskId ? findTask(taskId) : null;
  const base = configForTask(taskId);
  const areas = getState().areas.filter((area) => !area.deletedAt && !area.archived).sort((a, b) => a.order - b.order);
  const formId = `focus-setup-${Date.now()}`;
  let typeTouched = false;

  const minutesInput = h('input', {
    class: 'input input-short', type: 'number', name: 'minutes', min: '1', max: '240', inputmode: 'numeric',
    value: String(settings.sessionMin), 'aria-label': t('focus.minutes'),
  });
  const lengths = [...new Set([focus.QUICK_START_MIN, settings.sessionMin, settings.longSessionMin])];
  const lengthChips = h('div', { class: 'chip-row' }, lengths.map((minutes) => h('button', {
    class: 'chip', type: 'button', 'data-minutes': String(minutes), 'aria-pressed': String(minutes === settings.sessionMin),
  }, formatMinutes(minutes))));
  const startLabel = h('span', null, t('focus.start', { time: formatMinutes(settings.sessionMin) }));
  const form = h('form', { class: 'editor', id: formId, novalidate: true },
    task
      ? h('p', { class: 'sheet-intro task-title', dir: 'auto' }, task.title)
      : group(t('focus.area'), choiceChips('area', [
        { value: '', label: t('editor.noArea') },
        ...areas.map((area) => ({ value: area.id, label: area.name, color: area.color })),
      ], '', { label: t('focus.area') })),
    h('button', { class: 'btn btn-block quick-start', type: 'button', 'data-setup': 'quick' }, icon('play'), t('focus.quick')),
    group(t('focus.length'), h('div', { class: 'estimate' }, lengthChips, minutesInput)),
    group(t('focus.type'),
      choiceChips('studyType', focus.STUDY_TYPES.map((type) => ({ value: type, label: studyTypeLabel(type) })), base.studyType, { label: t('focus.type') }),
      h('p', { class: 'field-hint' }, t('focus.typeHint'))),
    h('button', { class: 'link-btn', type: 'button', 'data-setup': 'manual' }, t('focus.manualLink')));
  const footer = h('div', { class: 'sheet-actions' },
    h('button', { class: 'btn btn-primary', type: 'submit', form: formId }, icon('play'), startLabel));

  const value = (name) => form.elements.namedItem(name)?.value ?? '';
  const read = () => ({
    ...base,
    areaId: task ? base.areaId : value('area') || null,
    studyType: value('studyType') || base.studyType,
  });
  const syncLength = () => {
    const minutes = parseMinutes(minutesInput.value, 240) ?? settings.sessionMin;
    for (const chip of lengthChips.children) chip.setAttribute('aria-pressed', String(Number(chip.dataset.minutes) === minutes));
    startLabel.textContent = t('focus.start', { time: formatMinutes(minutes) });
  };

  form.addEventListener('change', (event) => {
    if (event.target.name === 'studyType') typeTouched = true;
    if (event.target.name === 'area' && !typeTouched) {
      const key = areas.find((area) => area.id === event.target.value)?.key;
      const input = form.querySelector(`input[name="studyType"][value="${focus.defaultStudyType(key)}"]`);
      if (input) input.checked = true;
    }
  });
  minutesInput.addEventListener('input', syncLength);
  form.addEventListener('click', async (event) => {
    const chip = event.target.closest('[data-minutes]');
    if (chip) {
      minutesInput.value = chip.dataset.minutes;
      syncLength();
      return;
    }
    const button = event.target.closest('[data-setup]');
    if (!button) return;
    const config = read();
    await closeSheet();
    if (button.dataset.setup === 'quick') await startSession({ ...config, plannedMin: focus.QUICK_START_MIN });
    else openManualSession({ taskId, areaId: config.areaId });
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const config = read();
    const minutes = parseMinutes(minutesInput.value, 240) ?? settings.sessionMin;
    await closeSheet();
    await startSession({ ...config, plannedMin: minutes });
  });

  return openSheet({ title: t('focus.setupTitle'), body: form, footer });
}

// «سجّل جلسة يدوياً»: study done without the timer.
export function openManualSession({ taskId = null, areaId = null } = {}) {
  const { settings, today } = getState();
  const task = taskId ? findTask(taskId) : null;
  const base = configForTask(taskId);
  const areas = getState().areas.filter((area) => !area.deletedAt && !area.archived).sort((a, b) => a.order - b.order);
  const formId = `manual-session-${Date.now()}`;
  const minutesInput = h('input', {
    class: 'input input-short', type: 'number', name: 'minutes', min: '1', max: '600', inputmode: 'numeric',
    value: String(settings.sessionMin), 'aria-label': t('focus.minutes'),
  });
  const chips = h('div', { class: 'chip-row' }, [15, 25, 50, 90].map((minutes) => h('button', {
    class: 'chip', type: 'button', 'data-minutes': String(minutes), 'aria-pressed': String(minutes === settings.sessionMin),
  }, formatMinutes(minutes))));
  const form = h('form', { class: 'editor', id: formId, novalidate: true },
    task
      ? h('p', { class: 'sheet-intro task-title', dir: 'auto' }, task.title)
      : group(t('focus.area'), choiceChips('area', [
        { value: '', label: t('editor.noArea') },
        ...areas.map((area) => ({ value: area.id, label: area.name, color: area.color })),
      ], areaId ?? '', { label: t('focus.area') })),
    group(t('focus.type'), choiceChips('studyType', focus.STUDY_TYPES.map((type) => ({ value: type, label: studyTypeLabel(type) })), base.studyType, { label: t('focus.type') })),
    group(t('focus.duration'), h('div', { class: 'estimate' }, chips, minutesInput)),
    group(t('focus.when'), choiceChips('day', [
      { value: today, label: t('day.today') },
      { value: addDays(today, -1), label: t('day.yesterday') },
    ], today, { label: t('focus.when') })),
    labeled(t('focus.note'), h('input', { class: 'input', type: 'text', name: 'note', dir: 'auto', maxlength: '300' })));
  const footer = h('div', { class: 'sheet-actions' }, h('button', { class: 'btn btn-primary', type: 'submit', form: formId }, t('focus.logSave')));
  const value = (name) => form.elements.namedItem(name)?.value ?? '';

  form.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-minutes]');
    if (!chip) return;
    minutesInput.value = chip.dataset.minutes;
    for (const item of chips.children) item.setAttribute('aria-pressed', String(item === chip));
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const minutes = parseMinutes(minutesInput.value);
    if (!minutes) {
      minutesInput.focus();
      return;
    }
    const times = focus.manualTimes(value('day') || today, minutes, new Date(), settings.dayStartHour);
    try {
      await closeSheet();
      await createSession({
        ...base,
        areaId: task ? base.areaId : value('area') || null,
        studyType: value('studyType') || base.studyType,
        plannedMin: minutes,
        actualMin: minutes,
        manual: true,
        status: 'done',
        note: value('note').trim(),
        ...times,
      });
      showToast(t('focus.logged', { time: formatMinutes(minutes) }));
    } catch (error) {
      console.error(error);
      showToast(t('toast.saveFailed'));
    }
  });

  return openSheet({ title: t('focus.manualTitle'), body: form, footer });
}
