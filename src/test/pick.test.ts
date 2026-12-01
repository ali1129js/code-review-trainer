import { describe, expect, it } from "vitest";
import { pickQueue } from "../record/pick";
import { addResult, emptyRecord, type WeakSpotRecord } from "../record/record";
import type { Scenario } from "../scenarios/schema";
import type { ScenarioResult } from "../scoring/score";
import { loadScenario } from "./helpers";

const IDS = [
  "khaki-root-cascade",
  "paginate-off-by-one",
  "save-contact-missing-await",
  "shift-timer-stale-closure",
  "weather-key-in-bundle",
  "contact-test-no-assertion",
  "import-phone-as-number",
  "day-key-utc",
  "extract-use-debounced",
  "validated-settings-read",
];
const all: Scenario[] = IDS.map(loadScenario);
const byId = new Map(all.map((s) => [s.id, s]));

/** Small seeded generator so the tests are repeatable. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
const result = (points: number): ScenarioResult => ({
  expected: "reject",
  decisionCorrect: points > 0,
  foundFaults: [],
  missedFaults: [],
  extraLines: [],
  explanationOk: true,
  fixOk: true,
  points,
  max: 6,
});
const old = new Date("2026-01-01T00:00:00Z");
const now = new Date("2026-12-01T12:00:00Z");

/** How often each category shows up over many sessions. */
function categoryCounts(record: WeakSpotRecord, size = 5, runs = 400): Map<string, number> {
  const rng = seeded(42);
  const counts = new Map<string, number>();
  for (let i = 0; i < runs; i++) {
    for (const id of pickQueue(all, record, { rng, now, size })) {
      const c = byId.get(id)?.category ?? "?";
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
  }
  return counts;
}

describe("adaptive picking", () => {
  it("empty history: a full session with a balanced mix of categories", () => {
    const q = pickQueue(all, emptyRecord(), { rng: seeded(1), now });
    expect(q).toHaveLength(5);
    expect(new Set(q).size).toBe(5);
    const counts = categoryCounts(emptyRecord());
    const values = [...counts.values()];
    // correctness has three scenarios, the rest one or two: balance keeps them in the same range.
    expect(Math.max(...values) / Math.min(...values)).toBeLessThan(2.2);
  });

  it("one weak category is picked clearly more often", () => {
    let r = emptyRecord();
    for (const s of all) r = addResult(r, s.id, s.category, result(6), old);
    r = addResult(r, "save-contact-missing-await", "async", result(0), old);
    r = addResult(r, "save-contact-missing-await", "async", result(0), old);
    // Two-scenario sessions: five picks from ten would include almost every category anyway.
    const base = categoryCounts(emptyRecord(), 2).get("async") ?? 0;
    const counts = categoryCounts(r, 2);
    const weak = counts.get("async") ?? 0;
    // Compare with the default mix and with a mastered category of the same size.
    expect(weak).toBeGreaterThan(base * 1.3);
    expect(weak).toBeGreaterThan((counts.get("testing") ?? 0) * 2);
  });

  it("recently seen scenarios are deprioritised", () => {
    let r = emptyRecord();
    r = addResult(r, "day-key-utc", "correctness", result(6), new Date(now.getTime() - 60_000));
    const rng = seeded(7);
    let fresh = 0;
    let recent = 0;
    for (let i = 0; i < 400; i++) {
      const q = pickQueue(all, r, { rng, now });
      if (q.includes("day-key-utc")) recent++;
      if (q.includes("khaki-root-cascade")) fresh++;
    }
    expect(recent).toBeLessThan(fresh / 2);
  });

  it("always includes at least one clean scenario", () => {
    let r = emptyRecord();
    // Make every planted category look very weak and clean ones look mastered.
    for (const s of all)
      r = addResult(r, s.id, s.category, result(s.answer.review.verdict === "clean" ? 6 : 0), now);
    const rng = seeded(3);
    for (let i = 0; i < 300; i++) {
      const q = pickQueue(all, r, { rng, now });
      expect(q.some((id) => byId.get(id)?.answer.review.verdict === "clean")).toBe(true);
    }
  });

  it("works with fewer scenarios than a session", () => {
    expect(pickQueue(all.slice(0, 2), emptyRecord(), { now })).toHaveLength(2);
    expect(pickQueue([], emptyRecord(), { now })).toEqual([]);
  });
});
