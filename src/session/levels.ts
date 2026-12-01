import { z } from "zod";
import type { Scenario } from "../scenarios/schema";

/**
 * Levels (CRT-09): the same scenarios, with less help at each step.
 *  - read:      Read & explain. Shows the category and whether the change is clean or has a bug,
 *               so the work is reading and explaining. Pick list for the fix. Answer shown after.
 *  - find:      Shows the category only. Pick list for the fix. Answer shown after.
 *  - fix:       No help, the fix must be written, and answers wait for the session report.
 *  - interview: Like fix, plus a session timer. Whether it finished in time is recorded.
 */
export const LEVEL_IDS = ["read", "find", "fix", "interview"] as const;
export const levelSchema = z.enum(LEVEL_IDS);
export type Level = z.infer<typeof levelSchema>;

export const LEVEL_LABELS: Readonly<Record<Level, string>> = {
  read: "Read & explain",
  find: "Find",
  fix: "Fix without hints",
  interview: "Interview",
};

export interface LevelRules {
  showCategory: boolean;
  /** Tells the reviewer up front whether the change is clean and how many faults it has. */
  showVerdictHint: boolean;
  /** false means the fix must be written, with no list to pick from. */
  fixPickList: boolean;
  /** Show the answer right after each scenario (otherwise only in the report). */
  revealAfterEach: boolean;
  /** Session time limit in seconds, or null for untimed. */
  timeLimit: number | null;
}

/** Ten minutes for a five-scenario interview: about two minutes each. */
export const INTERVIEW_SECONDS = 10 * 60;

export const LEVEL_RULES: Readonly<Record<Level, LevelRules>> = {
  read: {
    showCategory: true,
    showVerdictHint: true,
    fixPickList: true,
    revealAfterEach: true,
    timeLimit: null,
  },
  find: {
    showCategory: true,
    showVerdictHint: false,
    fixPickList: true,
    revealAfterEach: true,
    timeLimit: null,
  },
  fix: {
    showCategory: false,
    showVerdictHint: false,
    fixPickList: false,
    revealAfterEach: false,
    timeLimit: null,
  },
  interview: {
    showCategory: false,
    showVerdictHint: false,
    fixPickList: false,
    revealAfterEach: false,
    timeLimit: INTERVIEW_SECONDS,
  },
};

/** The help line shown above the diff, or null when the level gives none. */
export function helpText(level: Level, scenario: Scenario): string | null {
  const rules = LEVEL_RULES[level];
  const parts: string[] = [];
  if (rules.showCategory) parts.push(`Category: ${scenario.category}.`);
  if (rules.showVerdictHint) {
    const v = scenario.answer.review;
    parts.push(
      v.verdict === "clean"
        ? "Hint: this change is clean."
        : `Hint: this change has ${v.faults.length} planted fault${v.faults.length === 1 ? "" : "s"}.`,
    );
  }
  return parts.length ? parts.join(" ") : null;
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
