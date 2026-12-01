import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadScenarios } from "../scenarios/loader";
import { toReviewerView, type Scenario, type ScenarioChange } from "../scenarios/schema";

/**
 * Checks the shipped scenario set (CRT-03) the way the browser loads it: through index.json and
 * the real loader, reading from public/scenarios on disk.
 */
const dir = path.resolve(__dirname, "../../public/scenarios");
const diskFetch = (url: string) => {
  const file = path.join(dir, url.slice(url.lastIndexOf("/") + 1));
  const ok = fs.existsSync(file);
  return Promise.resolve({
    ok,
    status: ok ? 200 : 404,
    json: () => Promise.resolve(JSON.parse(fs.readFileSync(file, "utf8")) as unknown),
  });
};

const PLANTED = [
  "khaki-root-cascade",
  "paginate-off-by-one",
  "save-contact-missing-await",
  "shift-timer-stale-closure",
  "weather-key-in-bundle",
  "contact-test-no-assertion",
  "import-phone-as-number",
  "day-key-utc",
];
const CLEAN = ["extract-use-debounced", "validated-settings-read"];

/** Number of lines on the "after" side of a file, or the new side of a unified diff. */
function afterLineCount(change: ScenarioChange, file: string): number {
  if (change.kind === "files") {
    const f = change.files.find((x) => x.path === file);
    return f ? f.after.replace(/\n$/, "").split("\n").length : 0;
  }
  let max = 0;
  for (const m of change.diff.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
    max = Math.max(max, Number(m[1]) + Number(m[2] ?? 1) - 1);
  }
  return max;
}

describe("first scenario set", async () => {
  const { scenarios, errors } = await loadScenarios("/scenarios/", diskFetch);
  const byId = new Map(scenarios.map((s) => [s.id, s] as const));

  it("loads all ten new scenarios (plus the two samples) without errors", () => {
    expect(errors).toEqual([]);
    for (const id of [...PLANTED, ...CLEAN]) expect(byId.has(id), id).toBe(true);
    expect(scenarios).toHaveLength(12);
  });

  it("has at least two clean ones, told apart only by hidden metadata", () => {
    const clean = scenarios.filter((s) => s.answer.review.verdict === "clean").map((s) => s.id);
    expect(clean).toEqual(expect.arrayContaining(CLEAN));
    for (const id of [...PLANTED, ...CLEAN]) {
      const view = toReviewerView(byId.get(id) as Scenario);
      const text = JSON.stringify(view);
      expect(view).not.toHaveProperty("answer");
      expect(text).not.toMatch(/"verdict"|"faults"|explanationHints/);
    }
  });

  it("points every planted fault at real lines of the changed file", () => {
    for (const id of PLANTED) {
      const s = byId.get(id) as Scenario;
      expect(s.answer.review.verdict, id).toBe("faulty");
      if (s.answer.review.verdict !== "faulty") continue;
      for (const f of s.answer.review.faults) {
        const n = afterLineCount(s.prompt.change, f.file);
        expect(n, `${id}: ${f.file}`).toBeGreaterThan(0);
        expect(f.lines.end, id).toBeLessThanOrEqual(n);
      }
    }
  });

  it("keeps secret-like values obviously fake", () => {
    const raw = fs
      .readdirSync(dir)
      .map((f) => fs.readFileSync(path.join(dir, f), "utf8"))
      .join("\n");
    // Any string assigned to something named like a key, token, secret or password.
    const assigned = [
      ...raw.matchAll(/\w*(?:api_?key|token|secret|password)\w*\s*[:=]\s*\\?["'`]([^"'`\\]+)/gi),
    ].map((m) => m[1] ?? "");
    expect(assigned.length).toBeGreaterThan(0);
    for (const value of assigned) expect(value).toMatch(/EXAMPLE|FAKE|do_not_use/i);
    // Shapes of real provider keys must never appear, even as examples.
    expect(raw).not.toMatch(/sk_live_|ghp_[A-Za-z0-9]{20}|AKIA[0-9A-Z]{16}|xox[bp]-/);
  });
});
