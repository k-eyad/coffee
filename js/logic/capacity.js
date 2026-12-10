import { weekday } from '../dates.js';
import { isPlanned } from './tasks.js';

// A day's capacity: its planned estimates against the minutes its day type allows.
// The plan should stay at or below 80% (COMFORT_RATIO); above 100% it is over capacity.

export const COMFORT_RATIO = 0.8;

export function dayTypeOf(day, settings, dayLog) {
  const key = dayLog?.dayType || settings.weekdayTypes?.[weekday(day)];
  return settings.dayTypes.find((type) => type.key === key) ?? null;
}

export function availableMinutes(day, settings, dayLog) {
  return dayTypeOf(day, settings, dayLog)?.minutes ?? 0;
}

export function capacityLevel(planned, available) {
  if (available <= 0) return planned > 0 ? 'over' : 'ok';
  const ratio = planned / available;
  if (ratio > 1) return 'over';
  return ratio > COMFORT_RATIO ? 'high' : 'ok';
}

export function capacityOf(dayTasks, available) {
  const planned = dayTasks.filter(isPlanned);
  const minutes = planned.reduce((sum, task) => sum + (task.estimateMin ?? 0), 0);
  let ratio = 0;
  if (available > 0) ratio = minutes / available;
  else if (minutes > 0) ratio = Infinity;
  return {
    planned: minutes,
    available,
    ratio,
    level: capacityLevel(minutes, available),
    overBy: Math.max(0, minutes - available),
    unestimated: planned.filter((task) => task.status === 'todo' && !task.estimateMin).length,
  };
}
