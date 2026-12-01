import { z } from "zod";
import { lineKey } from "../review/diffLines";
import type { Scenario } from "../scenarios/schema";
import type { Review } from "../session/session";

/**
 * Scoring (CRT-05). Compares what the reviewer did with the hidden answer:
 *  - decision: approve a clean change, reject a planted one (2 points)
 *  - lines: every planted fault touched by at least one mark, and no marks elsewhere (2 points;
 *    1 point if all faults are found but extra lines were marked, or only some faults are found)
 *  - explanation: a fair word match against the hints (1 point)
 *  - fix: the right pick, or a written fix that shares enough words with the real one (1 point)
 * "Fair" on purpose: free text is matched on meaningful words, not exact phrases, so a correct
 * sentence in your own words still counts.
 */
export const NO_FIX = "No fix needed; the change is fine.";

export const fixAnswerSchema = z.object({
  kind: z.enum(["pick", "write"]),
  text: z.string(),
});
export type FixAnswer = z.infer<typeof fixAnswerSchema>;

export const resultSchema = z.object({
  expected: z.enum(["approve", "reject"]),
  decisionCorrect: z.boolean(),
  /** Fault line ranges (as "file#start-end") the reviewer did and did not touch. */
  foundFaults: z.array(z.string()),
  missedFaults: z.array(z.string()),
  /** Marked line keys outside every fault. */
  extraLines: z.array(z.string()),
  explanationOk: z.boolean(),
  /** null when the scenario has no fix to compare against. */
  fixOk: z.boolean().nullable(),
  points: z.int().min(0),
  max: z.int().min(1),
});
export type ScenarioResult = z.infer<typeof resultSchema>;

const STOP = new Set(
  "the a an and or of to in on for is are be it this that with as at by not no from so its was was use uses using then than into".split(
    " ",
  ),
);

/** Meaningful words, lightly stemmed, so "awaited" and "await", "closures" and "closure" meet. */
export function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP.has(w))
      .map((w) => w.replace(/(ing|ed|es|s)$/, "")),
  );
}

/** Share of the target's words that appear in the attempt. */
export function overlap(attempt: string, target: string): number {
  const t = words(target);
  if (t.size === 0) return 0;
  const a = words(attempt);
  let hit = 0;
  for (const w of t) if (a.has(w)) hit++;
  return hit / t.size;
}

const CLEAN_WORDS = /\b(fine|correct|clean|ok|okay|safe|good|no (bug|issue|problem)s?)\b/i;

export function explanationMatches(scenario: Scenario, explanation: string): boolean {
  const hints = scenario.answer.explanationHints;
  if (hints.some((h) => overlap(explanation, h) >= 0.5)) return true;
  if (scenario.answer.review.verdict === "clean") return CLEAN_WORDS.test(explanation);
  return scenario.answer.review.faults.some((f) => overlap(explanation, f.summary) >= 0.3);
}

export function correctFix(scenario: Scenario): string | null {
  if (scenario.answer.review.verdict === "clean") return NO_FIX;
  return scenario.answer.fix?.description ?? null;
}

/** Options for the "pick a fix" list: the real fix plus the scenario's distractors, in a stable order. */
export function fixOptions(scenario: Scenario): string[] {
  const right = correctFix(scenario);
  const all = new Set<string>([
    ...(right ? [right] : []),
    ...(scenario.answer.fixDistractors ?? []),
    NO_FIX,
  ]);
  // Stable shuffle by id, so the right answer is not always first and a refresh keeps the order.
  const seed = [...scenario.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  return [...all]
    .map((text, i) => ({ text, k: (seed * (i + 3) * 0x9e3779b1) >>> 0 }))
    .sort((a, b) => a.k - b.k)
    .map((o) => o.text);
}

export function fixMatches(scenario: Scenario, fix: FixAnswer): boolean | null {
  const right = correctFix(scenario);
  if (right === null) return null;
  if (fix.kind === "pick") return fix.text === right;
  if (right === NO_FIX) return /\b(no fix|none|nothing|fine|as is)\b/i.test(fix.text);
  const change = scenario.answer.fix?.change;
  const code =
    change?.kind === "diff" ? change.diff : (change?.files.map((f) => f.after).join("\n") ?? "");
  return overlap(fix.text, right) >= 0.4 || (code !== "" && overlap(fix.text, code) >= 0.4);
}

export function scoreScenario(
  scenario: Scenario,
  review: Review,
  explanation: string,
  fix: FixAnswer,
): ScenarioResult {
  const verdict = scenario.answer.review;
  const expected = verdict.verdict === "clean" ? "approve" : "reject";
  const decisionCorrect = review.decision === expected;
  const marks = new Set(review.marks);

  const foundFaults: string[] = [];
  const missedFaults: string[] = [];
  const faultLines = new Set<string>();
  if (verdict.verdict === "faulty") {
    for (const f of verdict.faults) {
      const keys: string[] = [];
      for (let n = f.lines.start; n <= f.lines.end; n++) keys.push(lineKey(f.file, n));
      keys.forEach((k) => faultLines.add(k));
      const label = `${f.file}#${f.lines.start}-${f.lines.end}`;
      (keys.some((k) => marks.has(k)) ? foundFaults : missedFaults).push(label);
    }
  }
  const extraLines = [...marks].filter((k) => !faultLines.has(k)).sort();

  let linePoints: number;
  if (verdict.verdict === "clean") linePoints = extraLines.length === 0 ? 2 : 0;
  else if (missedFaults.length === 0) linePoints = extraLines.length === 0 ? 2 : 1;
  else linePoints = foundFaults.length > 0 ? 1 : 0;

  const explanationOk = explanationMatches(scenario, explanation);
  const fixOk = fixMatches(scenario, fix);
  const points =
    (decisionCorrect ? 2 : 0) + linePoints + (explanationOk ? 1 : 0) + (fixOk === true ? 1 : 0);
  return {
    expected,
    decisionCorrect,
    foundFaults,
    missedFaults,
    extraLines,
    explanationOk,
    fixOk,
    points,
    max: fixOk === null ? 5 : 6,
  };
}
