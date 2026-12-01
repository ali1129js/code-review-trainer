import type { Scenario } from "../scenarios/schema";
import type { WeakSpotRecord } from "./record";

/**
 * Adaptive picking (CRT-08). Builds the next session's queue by weighted sampling without
 * replacement:
 *  - category weight: weaker categories (lower share of points) count up to 4x; with no history
 *    for a category it gets the neutral 1.5x, so new areas are still explored.
 *  - balance: each scenario's weight is divided by how many scenarios share its category, so a
 *    category with many files does not crowd out the rest. With an empty record this alone gives
 *    a balanced default mix.
 *  - recency: seen in the last day 0.2x, in the last week 0.5x.
 *  - guarantee: at least one clean scenario is in every queue (when one exists), so always
 *    guessing "bug" does not pay.
 */
export const SESSION_SIZE = 5;
const DAY = 24 * 60 * 60 * 1000;

export function categoryWeight(record: WeakSpotRecord, category: Scenario["category"]): number {
  const s = record.categories[category];
  if (!s || s.attempts === 0 || s.max === 0) return 1.5;
  return 1 + 3 * (1 - s.points / s.max);
}

export function recencyFactor(seenAt: string | undefined, now: Date): number {
  if (!seenAt) return 1;
  const age = now.getTime() - new Date(seenAt).getTime();
  if (age < DAY) return 0.2;
  if (age < 7 * DAY) return 0.5;
  return 1;
}

const isClean = (s: Scenario) => s.answer.review.verdict === "clean";

function weightedTake<T>(items: T[], weight: (t: T) => number, rng: () => number): T | undefined {
  const total = items.reduce((n, t) => n + weight(t), 0);
  let r = rng() * total;
  for (const t of items) {
    r -= weight(t);
    if (r < 0) return t;
  }
  return items[items.length - 1];
}

export function pickQueue(
  scenarios: readonly Scenario[],
  record: WeakSpotRecord,
  { size = SESSION_SIZE, rng = Math.random, now = new Date() } = {},
): string[] {
  const perCategory = new Map<string, number>();
  for (const s of scenarios) perCategory.set(s.category, (perCategory.get(s.category) ?? 0) + 1);
  const weight = (s: Scenario) =>
    (categoryWeight(record, s.category) * recencyFactor(record.seen[s.id], now)) /
    (perCategory.get(s.category) ?? 1);

  const pool = [...scenarios];
  const picked: Scenario[] = [];
  while (picked.length < Math.min(size, scenarios.length)) {
    const next = weightedTake(pool, weight, rng);
    if (!next) break;
    picked.push(next);
    pool.splice(pool.indexOf(next), 1);
  }

  if (!picked.some(isClean)) {
    const clean = weightedTake(pool.filter(isClean), weight, rng);
    if (clean) picked[picked.length - 1] = clean;
  }
  // Shuffle so the guaranteed clean one is not always last.
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [picked[i], picked[j]] = [picked[j] as Scenario, picked[i] as Scenario];
  }
  return picked.map((s) => s.id);
}
