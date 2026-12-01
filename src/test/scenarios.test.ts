import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadScenarios, parseScenario } from "../scenarios/loader";
import { scenarioSchema, toReviewerView } from "../scenarios/schema";

const publicDir = path.resolve(__dirname, "../../public/scenarios");
const readJson = (file: string): unknown =>
  JSON.parse(fs.readFileSync(path.join(publicDir, file), "utf8"));

/** Serves an in-memory "directory" so the loader runs exactly as in the browser. */
function fakeFetch(files: Record<string, unknown>) {
  return (url: string) => {
    const name = url.slice(url.lastIndexOf("/") + 1);
    if (!(name in files))
      return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve(null) });
    const body = files[name];
    return Promise.resolve({
      ok: true,
      status: 200,
      json: () =>
        typeof body === "string" ? Promise.resolve(JSON.parse(body)) : Promise.resolve(body),
    });
  };
}

const valid = readJson("sample-counter-reset.json") as Record<string, unknown>;
const clean = readJson("sample-label-rename.json");

describe("scenario schema", () => {
  it("accepts every shipped scenario in public/scenarios", () => {
    const index = readJson("index.json") as { scenarios: string[] };
    for (const file of index.scenarios) {
      expect(scenarioSchema.safeParse(readJson(file)).success, file).toBe(true);
    }
  });

  it("requires faults on a faulty verdict and accepts an explicit clean marker", () => {
    const noFaults = structuredClone(valid) as { answer: { review: unknown } };
    noFaults.answer.review = { verdict: "faulty", faults: [] };
    expect(scenarioSchema.safeParse(noFaults).success).toBe(false);
    expect(scenarioSchema.safeParse(clean).success).toBe(true);
  });

  it("rejects unknown keys, so typos do not silently drop data", () => {
    expect(scenarioSchema.safeParse({ ...valid, titel: "typo" }).success).toBe(false);
  });

  it("keeps the answer out of the reviewer view", () => {
    const s = scenarioSchema.parse(valid);
    const view = toReviewerView(s);
    expect(view).not.toHaveProperty("answer");
    expect(JSON.stringify(view)).not.toContain("setCount(0)");
    expect(view.prompt.change.kind).toBe("files");
  });
});

describe("scenario version field", () => {
  it("rejects a missing version with a clear message", () => {
    const { formatVersion: _v, ...rest } = valid;
    void _v;
    expect(parseScenario("x.json", rest)).toEqual({
      file: "x.json",
      message: "missing formatVersion (this app reads version 1)",
    });
  });

  it("rejects a future version instead of guessing", () => {
    const r = parseScenario("x.json", { ...valid, formatVersion: 2 });
    expect(r).toMatchObject({ message: expect.stringContaining("unsupported formatVersion 2") });
  });
});

describe("loadScenarios", () => {
  it("loads valid files and reports broken ones without dropping the rest", async () => {
    const broken = { ...valid, id: "Not Kebab", levels: [] };
    const result = await loadScenarios(
      "/scenarios",
      fakeFetch({
        "index.json": {
          formatVersion: 1,
          scenarios: ["good.json", "clean.json", "broken.json", "bad-json.json", "missing.json"],
        },
        "good.json": valid,
        "clean.json": clean,
        "broken.json": broken,
        "bad-json.json": "{ not json",
      }),
    );
    expect(result.scenarios.map((s) => s.id)).toEqual([
      "sample-counter-reset",
      "sample-label-rename",
    ]);
    expect(result.errors.map((e) => e.file)).toEqual([
      "broken.json",
      "bad-json.json",
      "missing.json",
    ]);
    const brokenMsg = result.errors[0]?.message ?? "";
    expect(brokenMsg).toContain("id: id must be lowercase kebab-case");
    expect(brokenMsg).toContain("levels:");
    expect(result.errors[1]?.message).toMatch(/^invalid JSON/);
    expect(result.errors[2]?.message).toBe("HTTP 404");
  });

  it("rejects duplicate ids", async () => {
    const result = await loadScenarios(
      "/s/",
      fakeFetch({
        "index.json": { formatVersion: 1, scenarios: ["a.json", "b.json"] },
        "a.json": valid,
        "b.json": valid,
      }),
    );
    expect(result.scenarios).toHaveLength(1);
    expect(result.errors).toEqual([
      { file: "b.json", message: 'duplicate id "sample-counter-reset"' },
    ]);
  });

  it("reports a broken index clearly", async () => {
    const result = await loadScenarios("/s", fakeFetch({ "index.json": { scenarios: "nope" } }));
    expect(result.scenarios).toEqual([]);
    expect(result.errors[0]?.file).toBe("index.json");
    expect(result.errors[0]?.message).toContain("formatVersion");
  });
});
