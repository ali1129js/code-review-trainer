import { z } from "zod";
import { CATEGORIES } from "../scenarios/schema";
import type { ScenarioResult } from "../scoring/score";

/**
 * Long-term weak-spot record (CRT-07), kept in localStorage under one key with a version inside.
 *
 * Rules, because losing saved progress is not acceptable:
 *  1. Every read is validated. Older versions are migrated forward in memory (v1 -> v2).
 *  2. Unreadable data is never dropped. Its raw text is copied to a backup key first; only if that
 *     copy worked may the main key be overwritten later. If even the backup fails, the record is
 *     read-only for this visit and the raw value stays exactly where it was.
 *  3. The migrated record is written back as v2 only on the next real save, so a plain visit
 *     never rewrites anything.
 */
export const RECORD_KEY = "crt.record";
export const BACKUP_PREFIX = "crt.record.backup.";
const HISTORY_CAP = 300;

const category = z.enum(CATEGORIES);

/** v1: the first, simpler shape. Right/wrong counts per category, nothing else. */
export const recordV1Schema = z.object({
  version: z.literal(1),
  categories: z.partialRecord(category, z.object({ right: z.int().min(0), wrong: z.int().min(0) })),
});

const statSchema = z.object({
  attempts: z.int().min(0),
  /** Scenarios answered well: right decision and at least two thirds of the points. */
  correct: z.int().min(0),
  points: z.number().min(0),
  max: z.number().min(0),
});
export type CategoryStat = z.infer<typeof statSchema>;

/** v2 (current): adds points, per-scenario last-seen dates for picking (CRT-08) and a short history. */
export const recordV2Schema = z.object({
  version: z.literal(2),
  categories: z.partialRecord(category, statSchema),
  seen: z.record(z.string(), z.string()),
  history: z.array(z.object({ id: z.string(), category, at: z.string(), ok: z.boolean() })),
});
export type WeakSpotRecord = z.infer<typeof recordV2Schema>;
export type Category = z.infer<typeof category>;

export const emptyRecord = (): WeakSpotRecord => ({
  version: 2,
  categories: {},
  seen: {},
  history: [],
});

export function migrateV1(v1: z.infer<typeof recordV1Schema>): WeakSpotRecord {
  const out = emptyRecord();
  for (const [cat, s] of Object.entries(v1.categories) as [
    Category,
    { right: number; wrong: number },
  ][]) {
    const attempts = s.right + s.wrong;
    // v1 had no points; count a right answer as full marks so ratios carry over.
    out.categories[cat] = { attempts, correct: s.right, points: s.right, max: attempts };
  }
  return out;
}

export type LoadStatus = "new" | "ok" | "migrated" | "recovered" | "read-only";
export interface LoadedRecord {
  record: WeakSpotRecord;
  status: LoadStatus;
  /** Where unreadable data was copied, when status is "recovered". */
  backupKey?: string;
}

export function loadRecord(storage: Storage = localStorage, now = new Date()): LoadedRecord {
  let raw: string | null;
  try {
    raw = storage.getItem(RECORD_KEY);
  } catch {
    return { record: emptyRecord(), status: "read-only" };
  }
  if (raw === null) return { record: emptyRecord(), status: "new" };

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    data = undefined;
  }
  const v2 = recordV2Schema.safeParse(data);
  if (v2.success) return { record: v2.data, status: "ok" };
  const v1 = recordV1Schema.safeParse(data);
  if (v1.success) return { record: migrateV1(v1.data), status: "migrated" };

  // Unreadable: keep a copy before anything can overwrite it.
  const backupKey = `${BACKUP_PREFIX}${now.toISOString()}`;
  try {
    storage.setItem(backupKey, raw);
    return { record: emptyRecord(), status: "recovered", backupKey };
  } catch {
    return { record: emptyRecord(), status: "read-only" };
  }
}

/** Writes the record unless this visit is read-only. Returns whether it was saved. */
export function saveRecord(
  loaded: LoadedRecord,
  record: WeakSpotRecord,
  storage: Storage = localStorage,
): boolean {
  if (loaded.status === "read-only") return false;
  try {
    storage.setItem(RECORD_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

/** Adds one scored scenario. Pure, so it is easy to test. */
export function addResult(
  record: WeakSpotRecord,
  id: string,
  cat: Category,
  result: ScenarioResult,
  now = new Date(),
): WeakSpotRecord {
  const prev = record.categories[cat] ?? { attempts: 0, correct: 0, points: 0, max: 0 };
  const ok = result.decisionCorrect && result.points * 3 >= result.max * 2;
  const at = now.toISOString();
  return {
    ...record,
    categories: {
      ...record.categories,
      [cat]: {
        attempts: prev.attempts + 1,
        correct: prev.correct + (ok ? 1 : 0),
        points: prev.points + result.points,
        max: prev.max + result.max,
      },
    },
    seen: { ...record.seen, [id]: at },
    history: [...record.history, { id, category: cat, at, ok }].slice(-HISTORY_CAP),
  };
}

/** Categories with at least one attempt, weakest first (by share of points). */
export function weakSpots(record: WeakSpotRecord): { category: Category; stat: CategoryStat }[] {
  return (Object.entries(record.categories) as [Category, CategoryStat][])
    .filter(([, s]) => s.attempts > 0)
    .map(([c, s]) => ({ category: c, stat: s }))
    .sort((a, b) => a.stat.points / (a.stat.max || 1) - b.stat.points / (b.stat.max || 1));
}
export interface RecentReview {
  id: string;
  category: Category;
  /** ISO timestamp of the attempt. */
  at: string;
  ok: boolean;
}

/**
 * The latest history entries, newest first (CRT-24). Pure and non-mutating, so it is easy to test.
 * A limit of 0 or less returns an empty list.
 */
export function recentReviews(record: WeakSpotRecord, limit = 10): RecentReview[] {
  if (limit <= 0) return [];
  return record.history.slice(-limit).reverse();
}

/** Calendar day of an ISO timestamp (YYYY-MM-DD); the raw text if it cannot be parsed. */
export function reviewDay(at: string): string {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? at : d.toISOString().slice(0, 10);
}

/**
 * CRT-27: only the entries answered not well (ok false), in the same order. Pure and non-mutating.
 */
export function onlyNeedsPractice<T extends { ok: boolean }>(list: readonly T[]): T[] {
  return list.filter((entry) => !entry.ok);
}
