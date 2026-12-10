import { h, onAction } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n/index.js';
import { uuid, nowIso } from '../ids.js';
import { PERIOD_MODES, seedRecords } from '../models/seed.js';
import { finishOnboarding } from '../models/onboarding.js';
import { draftCourse } from '../models/university.js';
import { openCourseEditor } from '../ui/course-editor.js';
import { choiceChips, colorDot } from '../ui/fields.js';
import { mountInstallSlot } from '../ui/install.js';
import { requestPersist } from '../ui/storage.js';
import { showToast } from '../ui/toast.js';
import { WEEK_ORDER, periodLabel, weekdayName } from '../ui/format.js';

// First run (2 minutes or less): welcome → suggested setup or empty → period → courses and lecture
// days → active track → install → storage protection → Today. Nothing is saved until the end.

const STEPS = ['welcome', 'period', 'courses', 'track', 'install', 'storage'];

export function mount(root, { router }) {
  let step = 0;
  let draft = null; // { areas, courses, tracks, milestones }
  let periodMode = 'semester';
  let persistResult = null;
  let finishing = false;
  const installSlot = h('div');

  const go = (delta) => {
    step = Math.min(Math.max(step + delta, 0), STEPS.length - 1);
    render();
    window.scrollTo(0, 0);
  };
  const startWith = (useSeed) => {
    draft = useSeed
      ? seedRecords({ now: nowIso(), uuid })
      : { areas: [], courses: [], tracks: [], milestones: [] };
    go(1);
  };
  const replaceCourse = (course) => {
    const exists = draft.courses.some((item) => item.id === course.id);
    draft.courses = exists ? draft.courses.map((item) => (item.id === course.id ? course : item)) : [...draft.courses, course];
    render();
  };
  const removeCourse = (course) => {
    draft.courses = draft.courses.filter((item) => item.id !== course.id);
    render();
  };
  const toggleDay = (id, day) => {
    draft.courses = draft.courses.map((course) => {
      if (course.id !== id) return course;
      const days = course.lectureDays.includes(day) ? course.lectureDays.filter((d) => d !== day) : [...course.lectureDays, day];
      return { ...course, lectureDays: days.sort((a, b) => a - b) };
    });
    render();
  };
  const chooseTrack = (id) => {
    draft.tracks = draft.tracks.map((track) => ({
      ...track,
      status: track.id === id ? 'active' : 'paused',
      startedAt: track.id === id ? track.startedAt ?? nowIso() : track.startedAt,
    }));
    render();
  };
  const persist = async () => {
    persistResult = await requestPersist();
    render();
  };
  const finish = async () => {
    if (finishing) return;
    finishing = true;
    try {
      await finishOnboarding({ draft, periodMode });
      router.replace('today');
    } catch (error) {
      console.error(error);
      finishing = false;
      showToast(t('toast.saveFailed'));
    }
  };

  const offs = [
    onAction('ob-seed', () => startWith(true)),
    onAction('ob-empty', () => startWith(false)),
    onAction('ob-next', () => go(1)),
    onAction('ob-back', () => go(-1)),
    onAction('ob-course-day', (el) => toggleDay(el.dataset.id, Number(el.dataset.day))),
    onAction('ob-course-edit', (el) => {
      const course = draft.courses.find((item) => item.id === el.dataset.id);
      if (course) openCourseEditor({ course, onSave: replaceCourse, onDelete: removeCourse });
    }),
    onAction('ob-course-add', () => openCourseEditor({ course: draftCourse({}, draft.courses), isNew: true, onSave: replaceCourse })),
    onAction('ob-track', (el) => chooseTrack(el.dataset.id)),
    onAction('ob-persist', () => persist()),
    onAction('ob-finish', () => finish()),
  ];
  const onChange = (event) => {
    if (event.target.name === 'period') periodMode = event.target.value;
  };
  root.addEventListener('change', onChange);

  const nav = (nextLabel = t('common.next'), nextAction = 'ob-next') => h('div', { class: 'ob-nav' },
    h('button', { class: 'btn', type: 'button', 'data-action': 'ob-back' }, t('onboarding.back')),
    h('button', { class: 'btn btn-primary', type: 'button', 'data-action': nextAction }, nextLabel));

  const courseCard = (course) => h('div', { class: 'card ob-course' },
    h('div', { class: 'ob-course-head' },
      colorDot(course.color, 'course-color'),
      h('span', { class: 'course-name', dir: 'auto' }, course.name),
      h('span', { class: 'badge' }, t('university.ects', { n: course.ects })),
      h('button', { class: 'icon-btn', type: 'button', 'data-action': 'ob-course-edit', 'data-id': course.id, 'aria-label': t('onboarding.editCourse', { name: course.name }) }, icon('edit'))),
    h('div', { class: 'chip-row', role: 'group', 'aria-label': t('course.days') },
      WEEK_ORDER.map((day) => h('button', {
        class: 'chip chip-toggle', type: 'button', 'aria-pressed': String(course.lectureDays.includes(day)),
        'data-action': 'ob-course-day', 'data-id': course.id, 'data-day': String(day),
      }, weekdayName(day)))));

  const views = {
    welcome: () => h('section', { class: 'ob-step ob-welcome' },
      h('img', { class: 'ob-logo', src: './icons/icon.svg', alt: '', width: '96', height: '96' }),
      h('h1', null, t('onboarding.welcomeTitle')),
      h('p', { class: 'ob-lead' }, t('onboarding.welcomeText')),
      h('button', { class: 'btn btn-primary btn-block', type: 'button', 'data-action': 'ob-seed' }, t('onboarding.useSeed')),
      h('p', { class: 'field-hint' }, t('onboarding.useSeedHint')),
      h('button', { class: 'btn btn-block', type: 'button', 'data-action': 'ob-empty' }, t('onboarding.empty'))),
    period: () => h('section', { class: 'ob-step' },
      h('h1', null, t('onboarding.periodTitle')),
      h('p', { class: 'ob-lead' }, t('onboarding.periodText')),
      h('div', { class: 'card' }, choiceChips('period', PERIOD_MODES.map((mode) => ({ value: mode, label: periodLabel(mode) })), periodMode, {
        label: t('onboarding.periodTitle'),
      })),
      nav()),
    courses: () => h('section', { class: 'ob-step' },
      h('h1', null, t('onboarding.coursesTitle')),
      h('p', { class: 'ob-lead' }, t('onboarding.coursesText')),
      draft.courses.length
        ? h('div', { class: 'ob-courses' }, draft.courses.map(courseCard))
        : h('section', { class: 'card empty' }, h('p', { class: 'empty-title' }, t('university.empty'))),
      h('button', { class: 'btn btn-block', type: 'button', 'data-action': 'ob-course-add' }, icon('plus'), t('university.add')),
      nav()),
    track: () => h('section', { class: 'ob-step' },
      h('h1', null, t('onboarding.trackTitle')),
      h('p', { class: 'ob-lead' }, t('onboarding.trackText')),
      draft.tracks.length
        ? h('div', { class: 'choices' }, draft.tracks.map((track) => h('button', {
          class: 'choice', type: 'button', 'aria-pressed': String(track.status === 'active'), 'data-action': 'ob-track', 'data-id': track.id,
        }, h('span', { class: 'choice-label', dir: 'auto' }, track.name),
        h('span', { class: 'choice-hint' }, track.status === 'active' ? t('onboarding.trackActive') : t('onboarding.trackPaused')))))
        : h('p', { class: 'muted' }, t('onboarding.noTracks')),
      nav()),
    install: () => h('section', { class: 'ob-step' },
      h('h1', null, t('onboarding.installTitle')),
      h('p', { class: 'ob-lead' }, t('onboarding.installText')),
      h('div', { class: 'card' }, installSlot),
      nav()),
    storage: () => h('section', { class: 'ob-step' },
      h('h1', null, t('onboarding.storageTitle')),
      h('p', { class: 'ob-lead' }, t('onboarding.storageText')),
      h('div', { class: 'card stack' },
        h('button', { class: 'btn btn-block', type: 'button', 'data-action': 'ob-persist', disabled: persistResult === 'granted' },
          icon('shield'), t('onboarding.persist')),
        persistResult === 'granted' && h('p', { class: 'field-hint' }, t('onboarding.persistGranted')),
        persistResult === 'denied' && h('p', { class: 'field-hint' }, t('onboarding.persistDenied')),
        persistResult === 'unsupported' && h('p', { class: 'field-hint' }, t('onboarding.persistUnsupported'))),
      nav(t('onboarding.finish'), 'ob-finish')),
  };

  function render() {
    const name = STEPS[step];
    root.replaceChildren(h('div', { class: 'onboarding' },
      step > 0 && h('p', { class: 'eyebrow' }, t('onboarding.step', { n: step, total: STEPS.length - 1 })),
      step > 0 && h('div', { class: 'ob-progress', 'aria-hidden': 'true' },
        STEPS.slice(1).map((_, index) => h('span', { class: index < step ? 'is-done' : '' }))),
      views[name]()));
  }

  const stopInstall = mountInstallSlot(installSlot, { showStatus: true });
  render();
  return () => {
    stopInstall();
    root.removeEventListener('change', onChange);
    offs.forEach((off) => off());
  };
}
