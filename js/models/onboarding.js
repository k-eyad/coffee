import { uuid, nowIso } from '../ids.js';
import { write } from '../db.js';
import { getState, setState } from '../store.js';
import { SCHEMA_VERSION } from '../migrations.js';
import { planRecall } from '../logic/courses.js';
import { defaultSettings } from './seed.js';
import { ensureOccurrences, newRecurrence } from './recurrences.js';
import { recallTitle, universityAreaId } from './university.js';

// Writes the whole first setup in one transaction: settings, meta, areas, courses (with their recall
// recurrences), tracks and milestones. draft = { areas, courses, tracks, milestones }.
export async function finishOnboarding({ draft, periodMode }) {
  const now = nowIso();
  const { today } = getState();
  const settings = { ...defaultSettings(today, now), periodMode };
  const meta = {
    id: 'meta',
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    schemaVersion: SCHEMA_VERSION,
    installId: uuid(),
    onboardedAt: now,
  };
  const areaId = universityAreaId(draft.areas);
  const recurrences = [];
  for (const course of draft.courses) {
    const plan = planRecall(course, null, recallTitle(course.name));
    if (plan.type === 'create') recurrences.push(newRecurrence({ ...plan.fields, areaId }, { today }));
  }
  const records = {
    areas: draft.areas,
    courses: draft.courses,
    tracks: draft.tracks,
    milestones: draft.milestones,
    recurrences,
  };
  await write([
    { store: 'settings', put: settings },
    { store: 'meta', put: meta },
    ...Object.entries(records).flatMap(([store, list]) => list.map((record) => ({ store, put: record }))),
  ]);
  setState({ settings, meta, ...records });
  await ensureOccurrences([today]);
}
