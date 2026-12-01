import { z } from "zod";

export const THEME_NAMES = ["khaki", "graphite", "midnight"] as const;
export type ThemeName = (typeof THEME_NAMES)[number];

export const MOTIONS = ["static", "animated"] as const;
export type Motion = (typeof MOTIONS)[number];

export const themeSchema = z.enum(THEME_NAMES);
export const motionSchema = z.enum(MOTIONS);

/** Versioned keys, so a future shape change can migrate old data instead of crashing on it. */
export const KEYS = {
  theme: "crt.v1.theme",
  motion: "crt.v1.motion",
  level: "crt.v1.level",
} as const;

/** Reads and validates a value; anything missing, corrupt or of the wrong shape gives the fallback. */
export function readStored<T>(key: string, schema: z.ZodType<T>, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : fallback;
  } catch {
    return fallback;
  }
}

/** Storage can be full or blocked (private mode); the app still works, it just forgets. */
export function writeStored(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}
