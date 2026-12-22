import { LEVEL_IDS, type Level } from "../session/levels";

export const MODE_IDS = ["practice", "interview"] as const;
export type Mode = (typeof MODE_IDS)[number];

export interface UrlState {
  level?: Level;
  mode?: Mode;
}

const VALID_LEVELS = new Set<string>(LEVEL_IDS);
const VALID_MODES = new Set<string>(MODE_IDS);

export function modeForLevel(level: Level): Mode {
  return level === "interview" ? "interview" : "practice";
}

export function parseUrlState(search: string): UrlState {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const rawLevel = params.get("level")?.trim().toLowerCase();
  const rawMode = params.get("mode")?.trim().toLowerCase();

  const out: UrlState = {};
  if (rawLevel && VALID_LEVELS.has(rawLevel)) {
    out.level = rawLevel as Level;
  }
  if (rawMode && VALID_MODES.has(rawMode)) {
    out.mode = rawMode as Mode;
  }
  return out;
}

export function resolveLevelFromUrl(search: string): Level | null {
  const parsed = parseUrlState(search);
  if (parsed.level) return parsed.level;
  if (parsed.mode === "interview") return "interview";
  return null;
}

export function buildUrlSearch(
  currentSearch: string,
  state: { level: Level; mode?: Mode },
): string {
  const params = new URLSearchParams(
    currentSearch.startsWith("?") ? currentSearch.slice(1) : currentSearch,
  );
  const mode = state.mode ?? modeForLevel(state.level);
  params.set("level", state.level);
  params.set("mode", mode);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function syncUrlState(state: { level: Level; mode?: Mode }): void {
  if (typeof window === "undefined") return;
  const nextSearch = buildUrlSearch(window.location.search, state);
  if (nextSearch === window.location.search) return;
  const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
  window.history.replaceState(null, "", nextUrl);
}
