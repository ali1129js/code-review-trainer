import fs from "node:fs";
import path from "node:path";
import { vi } from "vitest";
import { scenarioSchema, type Scenario } from "../scenarios/schema";

const dir = path.resolve(__dirname, "../../public/scenarios");

/** One shipped scenario, parsed. */
export const loadScenario = (id: string): Scenario =>
  scenarioSchema.parse(JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), "utf8")));

/** Stubs fetch with an in-memory set of files, as the browser would see public/scenarios. */
export function stubFetch(files: Record<string, unknown>): void {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const name = url.slice(url.lastIndexOf("/") + 1);
      const found = name in files;
      return Promise.resolve({
        ok: found,
        status: found ? 200 : 404,
        json: () => Promise.resolve(files[name]),
      });
    }),
  );
}

/** Serves the given shipped scenarios through index.json. */
export function stubScenarios(ids: string[]): void {
  const files: Record<string, unknown> = {
    "index.json": { formatVersion: 1, scenarios: ids.map((id) => `${id}.json`) },
  };
  for (const id of ids) files[`${id}.json`] = loadScenario(id);
  stubFetch(files);
}
