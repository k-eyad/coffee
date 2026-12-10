import { uuid, nowIso } from '../ids.js';
import { getState } from '../store.js';
import { save, touch } from './repo.js';

// Day logs (one per day). Phase 1 uses them for a day's type override; the rituals of Phase 5
// (morning plan, shutdown, minimum day) fill in the other fields.

export const dayLogFor = (day, dayLogs = getState().dayLogs) => dayLogs
  .find((log) => !log.deletedAt && log.date === day) ?? null;

function newDayLog(day) {
  const now = nowIso();
  return {
    id: uuid(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    date: day,
    dayType: null,
    morningPlannedAt: null,
    shutdownAt: null,
    minimumMode: false,
    keptMinimum: false,
    energy: null,
    blockers: [],
    reflection: '',
  };
}

// dayType null = follow the weekday mapping again.
export async function setDayType(day, dayType) {
  const existing = dayLogFor(day);
  await save('dayLogs', existing ? touch(existing, { dayType }) : { ...newDayLog(day), dayType });
}
