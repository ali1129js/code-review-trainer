import type { z } from "zod";
import {
  SCENARIO_FORMAT_VERSION,
  scenarioIndexSchema,
  scenarioSchema,
  type Scenario,
} from "./schema";

/** One rejected file, with a message a scenario author can act on. */
export interface ScenarioLoadError {
  file: string;
  message: string;
}

export interface ScenarioLoadResult {
  scenarios: Scenario[];
  errors: ScenarioLoadError[];
}

type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** Turns Zod issues into "path: message" lines, which is what an author needs to fix a file. */
export function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((i) => `${i.path.length ? i.path.join(".") : "(root)"}: ${i.message}`)
    .join("; ");
}

/**
 * Checks the version first, so an old or future file gets "wrong version" rather than a wall of
 * unrelated field errors. Version 1 is the only one so far; a v2 would add a migrate step here.
 */
export function parseScenario(file: string, raw: unknown): Scenario | ScenarioLoadError {
  const version =
    typeof raw === "object" && raw !== null && "formatVersion" in raw
      ? (raw as { formatVersion: unknown }).formatVersion
      : undefined;
  if (version !== SCENARIO_FORMAT_VERSION) {
    return {
      file,
      message:
        version === undefined
          ? `missing formatVersion (this app reads version ${SCENARIO_FORMAT_VERSION})`
          : `unsupported formatVersion ${JSON.stringify(version)} (this app reads version ${SCENARIO_FORMAT_VERSION})`,
    };
  }
  const parsed = scenarioSchema.safeParse(raw);
  return parsed.success ? parsed.data : { file, message: formatIssues(parsed.error) };
}

/**
 * Loads `index.json`, then every listed file. A broken file is reported and skipped; the valid
 * rest still loads, so one bad scenario never takes the whole trainer down. Duplicate ids are
 * rejected too, because progress (CRT-07) is keyed by id.
 */
export async function loadScenarios(
  baseUrl: string,
  fetcher: Fetcher = (url) => fetch(url),
): Promise<ScenarioLoadResult> {
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const errors: ScenarioLoadError[] = [];

  let index;
  try {
    const res = await fetcher(`${base}index.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const parsed = scenarioIndexSchema.safeParse(await res.json());
    if (!parsed.success) {
      return {
        scenarios: [],
        errors: [{ file: "index.json", message: formatIssues(parsed.error) }],
      };
    }
    index = parsed.data;
  } catch (e) {
    return { scenarios: [], errors: [{ file: "index.json", message: describe(e) }] };
  }

  const results = await Promise.all(
    index.scenarios.map(async (file): Promise<Scenario | ScenarioLoadError> => {
      try {
        const res = await fetcher(`${base}${file}`);
        if (!res.ok) return { file, message: `HTTP ${res.status}` };
        return parseScenario(file, await res.json());
      } catch (e) {
        return { file, message: describe(e) };
      }
    }),
  );

  const scenarios: Scenario[] = [];
  const seen = new Set<string>();
  results.forEach((r, i) => {
    const file = index.scenarios[i] ?? "?";
    if ("message" in r) errors.push(r);
    else if (seen.has(r.id)) errors.push({ file, message: `duplicate id "${r.id}"` });
    else {
      seen.add(r.id);
      scenarios.push(r);
    }
  });
  return { scenarios, errors };
}

function describe(e: unknown): string {
  if (e instanceof SyntaxError) return `invalid JSON: ${e.message}`;
  return e instanceof Error ? e.message : String(e);
}
