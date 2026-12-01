import { z } from "zod";
import { fixAnswerSchema, resultSchema } from "../scoring/score";
import { LEVEL_RULES, levelSchema, type Level } from "./levels";

/**
 * The current session lives in sessionStorage: it survives a refresh (CRT-06 asks for that) but
 * not a closed tab. Long-term progress is a separate localStorage record (CRT-07).
 *
 * Later steps only add optional fields, so a session saved by an older build still parses.
 */
export const SESSION_KEY = "crt.v1.session";

export const decisionSchema = z.enum(["approve", "reject"]);
export type Decision = z.infer<typeof decisionSchema>;

export const reviewSchema = z.object({
  decision: decisionSchema,
  /** Line keys from lineKey(): "path#lineNo" on the after side. */
  marks: z.array(z.string()),
});
export type Review = z.infer<typeof reviewSchema>;

export const sessionSchema = z.object({
  version: z.literal(1),
  startedAt: z.string(),
  ids: z.array(z.string()),
  index: z.int().min(0),
  reviews: z.record(z.string(), reviewSchema),
  /** Added in CRT-05; optional so sessions saved before it still load. */
  answers: z
    .record(z.string(), z.object({ explanation: z.string(), fix: fixAnswerSchema }))
    .optional(),
  results: z.record(z.string(), resultSchema).optional(),
  /** Added in CRT-09. Sessions saved before it count as "find", the old behaviour. */
  level: levelSchema.optional(),
  /** Interview only: when time runs out, and whether it did. */
  deadline: z.string().optional(),
  timedOut: z.boolean().optional(),
});
export type Session = z.infer<typeof sessionSchema>;

export function newSession(ids: string[], now = new Date(), level: Level = "find"): Session {
  const limit = LEVEL_RULES[level].timeLimit;
  return {
    version: 1,
    startedAt: now.toISOString(),
    ids,
    index: 0,
    reviews: {},
    level,
    ...(limit === null ? {} : { deadline: new Date(now.getTime() + limit * 1000).toISOString() }),
  };
}

export function readSession(storage: Storage = sessionStorage): Session | null {
  try {
    const raw = storage.getItem(SESSION_KEY);
    if (raw === null) return null;
    const parsed = sessionSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeSession(session: Session | null, storage: Storage = sessionStorage): void {
  try {
    if (session === null) storage.removeItem(SESSION_KEY);
    else storage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    /* storage blocked: the session still works, it just will not survive a refresh */
  }
}
