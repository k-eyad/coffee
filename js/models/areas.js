import { uuid, nowIso } from '../ids.js';
import { getState } from '../store.js';
import { COURSE_COLORS } from '../logic/courses.js';
import { save, touch } from './repo.js';

// Areas and their weekly budgets per period mode. System areas (with a key) can be archived, not
// deleted, because tasks and sessions point at them.

export const liveAreas = () => getState().areas
  .filter((area) => !area.deletedAt)
  .sort((a, b) => a.order - b.order);

export const areaByKey = (key) => getState().areas.find((area) => !area.deletedAt && area.key === key) ?? null;

export function draftArea(fields = {}) {
  const areas = liveAreas();
  const used = new Set(areas.map((area) => area.color));
  const now = nowIso();
  return {
    id: uuid(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    key: null,
    name: '',
    color: COURSE_COLORS.find((color) => !used.has(color)) ?? COURSE_COLORS[0],
    icon: '',
    budgets: { semester: null, exam: null, midyear: null, summer: null, warning: null },
    isCap: false,
    order: areas.reduce((max, area) => Math.max(max, area.order ?? 0), -1) + 1,
    archived: false,
    overrideReason: null,
    ...fields,
  };
}

export async function saveArea(area) {
  await save('areas', touch(area));
}
