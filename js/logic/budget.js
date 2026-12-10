import { weekDays } from '../dates.js';
import { isCounted, sessionDay } from './focus.js';
import { isLive, isPlanned } from './tasks.js';

// Weekly time per area against the budget of the current period mode (SPEC §6.2, §8).
// Budgets are minutes per week; null = tracked without a budget (الجامعة). A ceiling (isCap) must not
// be passed (paid work, خارج الخطة); other budgets are targets to reach. A budget of 0 means
// "no time for this now" (e.g. the tech track during exams).

export const MODES = ['semester', 'exam', 'midyear', 'summer', 'warning'];

export function sessionsInWeek(sessions, weekKey, dayStartHour) {
  const days = new Set(weekDays(weekKey));
  return sessions.filter((session) => isCounted(session) && days.has(sessionDay(session, dayStartHour)));
}

// Map areaId (or null) → minutes.
export function minutesByArea(sessions) {
  const totals = new Map();
  for (const session of sessions) {
    const key = session.areaId ?? null;
    totals.set(key, (totals.get(key) ?? 0) + session.actualMin);
  }
  return totals;
}

// Map areaId (or null) → estimated minutes of the week's open and done tasks.
export function plannedByArea(tasks, weekKey) {
  const days = new Set(weekDays(weekKey));
  const totals = new Map();
  for (const task of tasks) {
    if (!isLive(task) || !isPlanned(task) || !task.estimateMin) continue;
    const inWeek = task.date ? days.has(task.date) : task.weekKey === weekKey;
    if (!inWeek) continue;
    const key = task.areaId ?? null;
    totals.set(key, (totals.get(key) ?? 0) + task.estimateMin);
  }
  return totals;
}

export function budgetStatus({ budget, actual, isCap }) {
  if (budget === null || budget === undefined) return 'none';
  if (isCap || budget === 0) return actual > budget ? 'over' : 'ok';
  return actual >= budget ? 'met' : 'under';
}

export function budgetRows(areas, { actual, planned }, mode) {
  return areas
    .filter((area) => isLive(area) && !area.archived)
    .sort((a, b) => a.order - b.order)
    .map((area) => {
      const budget = area.budgets?.[mode] ?? null;
      const minutes = actual.get(area.id) ?? 0;
      return {
        area,
        budget,
        actual: minutes,
        planned: planned.get(area.id) ?? 0,
        isCap: Boolean(area.isCap),
        status: budgetStatus({ budget, actual: minutes, isCap: area.isCap }),
      };
    });
}

// Active (problem solving, recall) against passive (reading, explanations) study in one area.
export function studyMix(sessions, areaId) {
  const mix = { active: 0, passive: 0, other: 0 };
  for (const session of sessions) {
    if (session.areaId !== areaId) continue;
    if (session.studyType === 'active') mix.active += session.actualMin;
    else if (session.studyType === 'passive') mix.passive += session.actualMin;
    else mix.other += session.actualMin;
  }
  const studied = mix.active + mix.passive;
  return { ...mix, activeShare: studied ? mix.active / studied : null };
}

// Budget fields are edited in hours ("3.5"); stored as minutes. Empty = no budget (null).
export function parseHours(value) {
  const text = String(value ?? '').trim().replace(',', '.').replace('٫', '.');
  if (text === '') return null;
  const hours = Number(text);
  return Number.isFinite(hours) && hours >= 0 ? Math.round(hours * 60) : null;
}

export function hoursValue(minutes) {
  if (minutes === null || minutes === undefined) return '';
  return String(Math.round((minutes / 60) * 100) / 100);
}
