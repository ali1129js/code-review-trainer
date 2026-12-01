import { z } from "zod";

/**
 * Scenario file format, version 1.
 *
 * Why data and not code: scenarios live as JSON under `public/scenarios/` and are fetched at
 * runtime, so adding one is a new file plus one line in `index.json`, never an app rebuild of logic.
 *
 * Why the split into `prompt` and `answer`: everything the reviewer may see before deciding sits in
 * `prompt`. The planted faults, explanation hints and fix sit in `answer`, and the review screen
 * only ever gets `toReviewerView(scenario)`, which drops `answer`. That keeps the solution out of
 * the UI by construction, not by discipline.
 *
 * Why `formatVersion`: a later shape change bumps it, and the loader can migrate or reject old
 * files with a clear message instead of failing somewhere deep in the UI.
 */
export const SCENARIO_FORMAT_VERSION = 1 as const;

export const LEVELS = ["junior", "mid", "senior"] as const;
export const CATEGORIES = [
  "correctness",
  "types",
  "state",
  "async",
  "security",
  "accessibility",
  "performance",
  "data-migration",
  "testing",
] as const;

const nonEmpty = z.string().trim().min(1);
/** Lowercase kebab-case, so ids are safe in URLs and storage keys. */
export const scenarioIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "id must be lowercase kebab-case, e.g. stale-closure-timer");

const fileChangeSchema = z.strictObject({
  path: nonEmpty,
  before: z.string(),
  after: z.string(),
});

/** Either whole before/after files (easy to author) or one unified diff (easy to paste). */
export const changeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("files"), files: z.array(fileChangeSchema).min(1) }),
  z.strictObject({
    kind: z.literal("diff"),
    diff: nonEmpty.refine((d) => /^@@ /m.test(d), "diff must contain at least one @@ hunk"),
  }),
]);

const lineRangeSchema = z
  .strictObject({ start: z.int().min(1), end: z.int().min(1) })
  .refine((r) => r.end >= r.start, "end must be >= start");

export const faultSchema = z.strictObject({
  /** File path as shown in the change; lines refer to the "after" side. */
  file: nonEmpty,
  lines: lineRangeSchema,
  category: z.enum(CATEGORIES),
  summary: nonEmpty,
});

/** Clean scenarios say so explicitly, so "no faults listed" can never be an authoring slip. */
export const verdictSchema = z.discriminatedUnion("verdict", [
  z.strictObject({ verdict: z.literal("clean") }),
  z.strictObject({ verdict: z.literal("faulty"), faults: z.array(faultSchema).min(1) }),
]);

export const fixSchema = z.strictObject({
  description: nonEmpty,
  change: changeSchema.optional(),
});

export const scenarioSchema = z.strictObject({
  formatVersion: z.literal(SCENARIO_FORMAT_VERSION),
  id: scenarioIdSchema,
  title: nonEmpty,
  levels: z.array(z.enum(LEVELS)).min(1),
  category: z.enum(CATEGORIES),
  /** Shown before the review decision. */
  prompt: z.strictObject({
    context: nonEmpty,
    change: changeSchema,
  }),
  /** Hidden until the reviewer has decided. */
  answer: z.strictObject({
    review: verdictSchema,
    /** Points a good explanation should hit; scoring (CRT-05) matches against these. */
    explanationHints: z.array(nonEmpty).min(1),
    fix: fixSchema.optional(),
    /**
     * Plausible but wrong fixes for the "pick a fix" step (CRT-05). Optional and additive, so
     * version 1 files without it stay valid.
     */
    fixDistractors: z.array(nonEmpty).max(4).optional(),
  }),
});

export const scenarioIndexSchema = z.strictObject({
  formatVersion: z.literal(SCENARIO_FORMAT_VERSION),
  /** File names relative to the index, e.g. "stale-closure-timer.json". */
  scenarios: z.array(z.string().regex(/^[a-z0-9-]+\.json$/, "entries must be plain *.json names")),
});

export type Scenario = z.infer<typeof scenarioSchema>;
export type ScenarioIndex = z.infer<typeof scenarioIndexSchema>;
export type ScenarioChange = z.infer<typeof changeSchema>;
export type ReviewerScenario = Omit<Scenario, "answer">;

/** The only shape the review screen should receive. */
export function toReviewerView(scenario: Scenario): ReviewerScenario {
  const { answer: _answer, ...visible } = scenario;
  void _answer;
  return visible;
}
