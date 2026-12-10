// Strategy lock and the parking lot (SPEC §3.8, §6.10). Until settings.strategyLockUntil: no new
// tracks or areas and no promoted ideas. Overriding needs a typed reason (deliberate friction), which
// is stored on the record it unlocked.

export const OVERRIDE_MIN_CHARS = 10;

export const isLocked = (lockUntil, today) => Boolean(lockUntil) && today < lockUntil;

export const isValidOverride = (reason) => (reason ?? '').trim().length >= OVERRIDE_MIN_CHARS;

export const canPromote = (idea, today) => !idea.reviewAfter || today >= idea.reviewAfter;

// New ideas wait for the end of the lock (or are reviewable today when there is no lock).
export const reviewDateFor = (lockUntil, today) => (isLocked(lockUntil, today) ? lockUntil : today);

export function newIdea(fields, { id, now, reviewAfter }) {
  return {
    id,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    title: '',
    details: '',
    reviewAfter,
    status: 'parked', // parked | promoted | discarded
    promotedTaskId: null,
    overrideReason: null,
    discardReason: null,
    ...fields,
  };
}

// Parked ideas grouped by review date (earliest first), newest idea first inside a group.
export function groupByReview(ideas) {
  const parked = ideas
    .filter((idea) => !idea.deletedAt && idea.status === 'parked')
    .sort((a, b) => (a.reviewAfter ?? '').localeCompare(b.reviewAfter ?? '') || b.createdAt.localeCompare(a.createdAt));
  const groups = [];
  for (const idea of parked) {
    const last = groups.at(-1);
    if (last && last.reviewAfter === idea.reviewAfter) last.items.push(idea);
    else groups.push({ reviewAfter: idea.reviewAfter, items: [idea] });
  }
  return groups;
}
