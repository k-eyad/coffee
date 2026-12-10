// Today's vocabulary queue (SPEC §6.4): due cards, then new cards up to the daily limit. Kept apart
// from the scheduling (srs.js) because Today shows the count at startup.

export const DEFAULT_NEW_PER_DAY = 10;
export const MATURE_DAYS = 21; // a card reviewed this rarely is well learned (Anki's "mature")

export const isNewCard = (card) => !card.srs?.introduced;
const isStudied = (card) => !card.deletedAt && !card.suspended;
const byCreated = (a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '');

// New cards first answered on `day` (they count against the daily limit).
export function introducedOn(cards, day) {
  return cards.filter((card) => !card.deletedAt && card.srs?.introduced === day).length;
}

// Today's queue: cards due (most overdue first), then new cards (oldest first) up to the daily
// limit left after the new cards already introduced today.
export function reviewQueue(cards, today, newPerDay = DEFAULT_NEW_PER_DAY) {
  const studied = cards.filter(isStudied);
  const due = studied
    .filter((card) => !isNewCard(card) && card.srs.due && card.srs.due <= today)
    .sort((a, b) => a.srs.due.localeCompare(b.srs.due) || byCreated(a, b));
  const room = Math.max(0, newPerDay - introducedOn(cards, today));
  const fresh = studied.filter(isNewCard).sort(byCreated).slice(0, room);
  return [...due, ...fresh];
}

export function dueSummary(cards, today, newPerDay = DEFAULT_NEW_PER_DAY) {
  const queue = reviewQueue(cards, today, newPerDay);
  const fresh = queue.filter(isNewCard).length;
  return { total: queue.length, review: queue.length - fresh, fresh };
}

// The review screen keeps its own order: an answered card leaves the queue, and a card that is due
// again today (again, or hard while learning) goes to the end, so it comes back later.
export function advanceQueue(queue, id, againToday) {
  const rest = queue.filter((item) => item !== id);
  return againToday ? [...rest, id] : rest;
}

export const isMature = (card) => !isNewCard(card) && card.srs.intervalDays >= MATURE_DAYS;

export function vocabStats(cards) {
  const live = cards.filter((card) => !card.deletedAt);
  return {
    total: live.length,
    fresh: live.filter(isNewCard).length,
    mature: live.filter(isMature).length,
    suspended: live.filter((card) => card.suspended).length,
  };
}
