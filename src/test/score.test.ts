import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { scenarioSchema, type Scenario } from "../scenarios/schema";
import { NO_FIX, fixOptions, overlap, scoreScenario } from "../scoring/score";

const load = (id: string): Scenario =>
  scenarioSchema.parse(
    JSON.parse(
      fs.readFileSync(path.resolve(__dirname, `../../public/scenarios/${id}.json`), "utf8"),
    ),
  );
const clean = load("extract-use-debounced");
const offByOne = load("paginate-off-by-one"); // fault on line 8 of src/lib/paginate.ts
const right = offByOne.answer.fix?.description ?? "";

describe("scoring", () => {
  it("clean change approved, no marks, fair explanation: full points", () => {
    const r = scoreScenario(
      clean,
      { decision: "approve", marks: [] },
      "Looks fine: the timeout is cleared and the deps are right.",
      { kind: "pick", text: NO_FIX },
    );
    expect(r).toMatchObject({ expected: "approve", decisionCorrect: true, fixOk: true });
    expect(r.extraLines).toEqual([]);
    expect(r.points).toBe(r.max);
  });

  it("reject with the right lines and the right fix: full points", () => {
    const r = scoreScenario(
      offByOne,
      { decision: "reject", marks: ["src/lib/paginate.ts#8"] },
      "slice end is exclusive so each page loses its last item",
      { kind: "pick", text: right },
    );
    expect(r.foundFaults).toEqual(["src/lib/paginate.ts#8-8"]);
    expect(r.missedFaults).toEqual([]);
    expect(r.explanationOk).toBe(true);
    expect(r.points).toBe(6);
  });

  it("reject with the wrong lines: decision counts, lines do not", () => {
    const r = scoreScenario(
      offByOne,
      { decision: "reject", marks: ["src/lib/paginate.ts#7"] },
      "start is wrong",
      { kind: "pick", text: "Change start to page * pageSize." },
    );
    expect(r.decisionCorrect).toBe(true);
    expect(r.missedFaults).toEqual(["src/lib/paginate.ts#8-8"]);
    expect(r.extraLines).toEqual(["src/lib/paginate.ts#7"]);
    expect(r).toMatchObject({ explanationOk: false, fixOk: false, points: 2 });
  });

  it("a missed bug (approved a planted change) scores no decision or line points", () => {
    const r = scoreScenario(offByOne, { decision: "approve", marks: [] }, "fine", {
      kind: "pick",
      text: NO_FIX,
    });
    expect(r).toMatchObject({ expected: "reject", decisionCorrect: false, fixOk: false });
    expect(r.missedFaults).toHaveLength(1);
    expect(r.points).toBe(0);
  });

  it("extra marks on a clean change cost the line points", () => {
    const r = scoreScenario(
      clean,
      { decision: "approve", marks: ["src/hooks/useDebounced.ts#7"] },
      "fine",
      {
        kind: "pick",
        text: NO_FIX,
      },
    );
    expect(r.extraLines).toEqual(["src/hooks/useDebounced.ts#7"]);
    expect(r.points).toBe(r.max - 2);
  });

  it("accepts a written fix in your own words", () => {
    const r = scoreScenario(
      offByOne,
      { decision: "reject", marks: ["src/lib/paginate.ts#8"] },
      "drops the last item",
      { kind: "write", text: "items.slice(start, start + pageSize)" },
    );
    expect(r.fixOk).toBe(true);
  });

  it("offers the right fix among a short, stable list", () => {
    const opts = fixOptions(offByOne);
    expect(opts).toContain(right);
    expect(opts).toContain(NO_FIX);
    expect(new Set(opts).size).toBe(opts.length);
    expect(fixOptions(offByOne)).toEqual(opts);
    expect(opts.length).toBeLessThanOrEqual(5);
  });

  it("matches words, not exact phrases", () => {
    expect(overlap("The promise is never awaited", "the promise is not awaited")).toBe(1);
  });
});
