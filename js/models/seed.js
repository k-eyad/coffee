import { nextQuarterlyReview } from '../dates.js';
import { newCourse } from '../logic/courses.js';

// «الإعداد المقترح» (SPEC §8). Pure builders; every value is editable in the app.

export const PERIOD_MODES = ['semester', 'exam', 'midyear', 'summer', 'warning'];

export const DAY_TYPES = [
  { key: 'uni', name: 'يوم جامعة', minutes: 300 },
  { key: 'long', name: 'جلسة طويلة', minutes: 420 },
  { key: 'review', name: 'يوم مراجعة', minutes: 240 },
  { key: 'light', name: 'يوم خفيف', minutes: 90 },
  { key: 'exam', name: 'يوم امتحان', minutes: 360 },
];

// Weekday (0 = Sunday) → day type: Saturday long session, Sunday–Thursday university, Friday review.
export const WEEKDAY_TYPES = { 0: 'uni', 1: 'uni', 2: 'uni', 3: 'uni', 4: 'uni', 5: 'review', 6: 'long' };

// Courses of the current semester (university folder: year 2, semester 1); ECTS from the spec.
// Lecture days are not in the folder: the user sets them during onboarding.
export const SEMESTER_ID = '2026-2027-1';
const COURSES = [
  { name: 'هياكل البيانات', ects: 6, color: '#6b8fb5' },
  { name: 'تصميم وبرمجة الويب', ects: 6, color: '#b5835a' },
  { name: 'البرمجة الكيانية', ects: 7, color: '#8a7bb8' },
  { name: 'الطرق العددية', ects: 5, color: '#5f9e8f' },
  { name: 'معمارية الحاسوب', ects: 4, color: '#a3767f' },
  { name: 'جرائم حزب البعث', ects: 2, color: '#8c8c7a' },
];

const minutes = (hours) => (hours === null ? null : Math.round(hours * 60));
const budgets = (semester, exam, midyear, summer, warning) => ({
  semester: minutes(semester),
  exam: minutes(exam),
  midyear: minutes(midyear),
  summer: minutes(summer),
  warning: minutes(warning),
});

// Weekly budgets per period mode, in hours here and stored as minutes. null = tracked, no budget.
const AREAS = [
  { key: 'university', name: 'الجامعة', color: '#6b8fb5', icon: 'school', budgets: budgets(null, null, null, null, null) },
  { key: 'english', name: 'الإنجليزية', color: '#5f9e8f', icon: 'language', budgets: budgets(3.5, 1, 5, 7, 2) },
  { key: 'tech', name: 'المسار التقني', color: '#8a7bb8', icon: 'code', budgets: budgets(5, 0, 14, 15, 2.5) },
  { key: 'projects', name: 'المشاريع', color: '#b5835a', icon: 'build', budgets: budgets(1.5, 0, 3, 5, 0.5) },
  { key: 'paid', name: 'عمل مدفوع', color: '#7f9a5b', icon: 'work', budgets: budgets(3, 0, 3, 5, 2), isCap: true },
  { key: 'offplan', name: 'خارج الخطة', color: '#8c8c7a', icon: 'off', budgets: budgets(0, 0, 0, 0, 0), isCap: true },
];

const TRACKS = [
  { name: 'CS50P — Python', status: 'active' },
  { name: 'الأجزاء 7–10 من Network+', status: 'paused' }, // Arabic first, so 7–10 reads right in RTL
  { name: 'OverTheWire Bandit', status: 'paused' },
];

const MILESTONES = [
  { title: 'الإنجليزية B1', targetDate: '2027-08-31' },
  { title: 'الإنجليزية B2', targetDate: '2028-08-31' },
  { title: 'الإنجليزية C1', targetDate: '2030-12-31' },
];

export function defaultSettings(today, now = new Date().toISOString()) {
  return {
    id: 'settings',
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    weekStart: 6,
    dayStartHour: 4,
    top3Limit: 3,
    sessionMin: 25,
    longSessionMin: 50,
    breakMin: 5,
    periodMode: 'semester',
    strategyLockUntil: nextQuarterlyReview(today),
    minimumDay: { englishMin: 10, recallTasks: 1, smallTasks: 1 },
    dayTypes: DAY_TYPES.map((type) => ({ ...type })),
    weekdayTypes: { ...WEEKDAY_TYPES },
    englishRoutine: { vocabMin: 10, shadowingMin: 15, writingMin: 5 },
    newCardsPerDay: 10,
    writeupTarget: 10, // English technical writeups per year
    gpaWarningThreshold: 78,
    sleepTarget: '23:30',
    reminderTimes: { morning: '07:30', english: '18:00', shutdown: '22:30', review: '10:00' },
    lastBackupAt: null,
    hapticsEnabled: true,
  };
}

export function seedRecords({ now, uuid }) {
  const stamp = () => ({ id: uuid(), createdAt: now, updatedAt: now, deletedAt: null });
  return {
    areas: AREAS.map((area, order) => ({ ...stamp(), isCap: false, archived: false, ...area, order })),
    courses: COURSES.map((course) => newCourse(course, { id: uuid(), now, semesterId: SEMESTER_ID })),
    tracks: TRACKS.map((track) => ({
      ...stamp(),
      ...track,
      startedAt: track.status === 'active' ? now : null,
      notes: '',
    })),
    milestones: MILESTONES.map((milestone) => ({ ...stamp(), ...milestone, done: false, doneAt: null })),
  };
}
