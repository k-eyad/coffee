// Pure date helpers (no DOM, no i18n). A "day key" is a local calendar date 'YYYY-MM-DD'.
// Key arithmetic uses UTC so it never shifts with time zones; never use toISOString() for local days.

export const FRIDAY = 5;
export const SATURDAY = 6;
export const QUARTERLY_MONTHS = [2, 5, 8, 11];

const DAY_MS = 86400000;
const pad = (n) => String(n).padStart(2, '0');

function toUtc(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms) {
  const date = new Date(ms);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function isDayKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && fromUtc(toUtc(value)) === value;
}

export function addDays(key, days) {
  return fromUtc(toUtc(key) + days * DAY_MS);
}

export function diffDays(fromKey, toKey) {
  return Math.round((toUtc(toKey) - toUtc(fromKey)) / DAY_MS);
}

// 0 = Sunday … 6 = Saturday (same as Date#getDay).
export function weekday(key) {
  return new Date(toUtc(key)).getUTCDay();
}

// The logical day of a moment: before dayStartHour (default 04:00) it still belongs to the day before.
export function dayKey(date = new Date(), dayStartHour = 4) {
  const key = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return date.getHours() < dayStartHour ? addDays(key, -1) : key;
}

export function startOfWeek(key, weekStart = SATURDAY) {
  return addDays(key, -((weekday(key) - weekStart + 7) % 7));
}

export function weekDays(weekKey) {
  return Array.from({ length: 7 }, (_, i) => addDays(weekKey, i));
}

// month is 1–12.
export function lastWeekdayOfMonth(year, month, targetWeekday) {
  const lastDay = fromUtc(Date.UTC(year, month, 0));
  return addDays(lastDay, -((weekday(lastDay) - targetWeekday + 7) % 7));
}

export function lastFridayOfMonth(year, month) {
  return lastWeekdayOfMonth(year, month, FRIDAY);
}

// Quarterly reviews fall on the last Friday of February, May, August and November.
export function nextQuarterlyReview(fromKey) {
  const year = Number(fromKey.slice(0, 4));
  for (const y of [year, year + 1]) {
    for (const month of QUARTERLY_MONTHS) {
      const review = lastFridayOfMonth(y, month);
      if (review >= fromKey) return review;
    }
  }
  return null;
}

export function isQuarterlyReviewDay(key) {
  const month = Number(key.slice(5, 7));
  return QUARTERLY_MONTHS.includes(month) && lastFridayOfMonth(Number(key.slice(0, 4)), month) === key;
}
