import { t, tList } from '../i18n/index.js';
import { addDays, diffDays, startOfWeek, weekday } from '../dates.js';

// Arabic display helpers: day names (Iraqi month names), durations, relative days, places.

// Display order of weekdays (0 = Sunday): the week starts on Saturday.
export const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];

const dayOfMonth = (key) => Number(key.slice(8, 10));
const monthName = (key) => tList('date.months')[Number(key.slice(5, 7)) - 1];

export const weekdayName = (index) => tList('date.weekdays')[index];
export const dayName = (key) => weekdayName(weekday(key));

export function formatDayLong(key) {
  return `${dayName(key)} ${dayOfMonth(key)} ${monthName(key)}`;
}

export function formatDayShort(key) {
  return `${dayName(key)} ${dayOfMonth(key)}`;
}

export function formatWeekRange(weekKey) {
  const end = addDays(weekKey, 6);
  if (weekKey.slice(5, 7) === end.slice(5, 7)) return `${dayOfMonth(weekKey)}–${dayOfMonth(end)} ${monthName(end)}`;
  return `${dayOfMonth(weekKey)} ${monthName(weekKey)} – ${dayOfMonth(end)} ${monthName(end)}`;
}

export function formatMinutes(total) {
  const value = Math.max(0, Math.round(total || 0));
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  if (!hours) return t('time.minutes', { m: minutes });
  if (!minutes) return t('time.hours', { h: hours });
  return t('time.hoursMinutes', { h: hours, m: minutes });
}

// Arabic counting: منذ يوم، منذ يومين، منذ 3 أيام، منذ 11 يوماً.
export function daysAgo(days) {
  if (days <= 0) return t('ago.today');
  if (days === 1) return t('ago.one');
  if (days === 2) return t('ago.two');
  if (days <= 10) return t('ago.few', { n: days });
  return t('ago.many', { n: days });
}

// Countdowns: «اليوم», «غداً», «بعد يومين», «بعد 3 أيام», «بعد 11 يوماً», «بعد 300 يوم». The noun
// follows the last two digits of the number (3–10 plural, 11–99 singular accusative, 00–02 singular).
export function daysLeft(days) {
  if (days <= 0) return t('day.today');
  if (days === 1) return t('day.tomorrow');
  if (days === 2) return t('left.two');
  const last = days % 100;
  if (last >= 3 && last <= 10) return t('left.few', { n: days });
  if (last >= 11) return t('left.many', { n: days });
  return t('left.hundred', { n: days });
}

export function englishPartLabel(part) {
  const labels = { vocab: t('english.vocab'), shadowing: t('english.shadowing'), writing: t('english.writing') };
  return labels[part] ?? part;
}

export function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Where a task lives, in words: «اليوم», «غداً», «السبت 13», «هذا الأسبوع», «الوارد».
export function placeLabel(target, today, weekStart) {
  if (target.date) {
    if (target.date === today) return t('place.today');
    if (target.date === addDays(today, 1)) return t('place.tomorrow');
    return formatDayShort(target.date);
  }
  if (target.weekKey) {
    const thisWeek = startOfWeek(today, weekStart);
    if (target.weekKey === thisWeek) return t('place.week');
    if (target.weekKey === addDays(thisWeek, 7)) return t('place.nextWeek');
    return t('place.weekOf', { range: formatWeekRange(target.weekKey) });
  }
  return t('place.inbox');
}

export function relativeDay(key, today) {
  const diff = diffDays(today, key);
  if (diff === 0) return t('day.today');
  if (diff === 1) return t('day.tomorrow');
  if (diff === -1) return t('day.yesterday');
  return formatDayShort(key);
}

// User text inside a translated sentence: Unicode isolates (FSI … PDI) keep an English name such as
// "CS50P — Python" from mixing its direction with the Arabic around it.
export const isolate = (text) => `⁨${text}⁩`;

// «26 شباط 2027»
export function formatDateFull(key) {
  return `${dayOfMonth(key)} ${monthName(key)} ${key.slice(0, 4)}`;
}

export function studyTypeLabel(type) {
  const labels = {
    active: t('study.active'),
    passive: t('study.passive'),
    build: t('study.build'),
    meta: t('study.meta'),
    english: t('study.english'),
    other: t('study.other'),
  };
  return labels[type] ?? type;
}

export function ratingLabel(value) {
  const labels = { 1: t('focus.rating1'), 2: t('focus.rating2'), 3: t('focus.rating3') };
  return labels[value] ?? String(value);
}

export function periodLabel(mode) {
  const labels = {
    semester: t('period.semester'),
    exam: t('period.exam'),
    midyear: t('period.midyear'),
    summer: t('period.summer'),
    warning: t('period.warning'),
  };
  return labels[mode] ?? mode;
}
