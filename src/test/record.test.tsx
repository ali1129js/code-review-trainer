import fs from "node:fs";
import path from "node:path";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  BACKUP_PREFIX,
  RECORD_KEY,
  addResult,
  emptyRecord,
  loadRecord,
  saveRecord,
  weakSpots,
} from "../record/record";
import { WeakSpots } from "../record/WeakSpots";
import type { ScenarioResult } from "../scoring/score";

const v1 = fs.readFileSync(path.resolve(__dirname, "fixtures/record-v1.json"), "utf8");
const result = (points: number, decisionCorrect = true): ScenarioResult => ({
  expected: "reject",
  decisionCorrect,
  foundFaults: [],
  missedFaults: [],
  extraLines: [],
  explanationOk: true,
  fixOk: true,
  points,
  max: 6,
});

describe("weak-spot record", () => {
  it("first use: an empty record and nothing written on read", () => {
    const loaded = loadRecord();
    expect(loaded).toEqual({ record: emptyRecord(), status: "new" });
    expect(localStorage.length).toBe(0);
  });

  it("migrates a v1 record forward and keeps the raw value until a real save", () => {
    localStorage.setItem(RECORD_KEY, v1);
    const loaded = loadRecord();
    expect(loaded.status).toBe("migrated");
    expect(loaded.record.categories.async).toEqual({ attempts: 4, correct: 1, points: 1, max: 4 });
    expect(loaded.record.categories.state).toEqual({ attempts: 4, correct: 4, points: 4, max: 4 });
    expect(localStorage.getItem(RECORD_KEY)).toBe(v1);
    const next = addResult(loaded.record, "x", "async", result(6));
    expect(saveRecord(loaded, next)).toBe(true);
    const again = loadRecord();
    expect(again.status).toBe("ok");
    expect(again.record.categories.async?.attempts).toBe(5);
  });

  it("corrupt input: backs the raw text up before starting fresh, never wipes it", () => {
    localStorage.setItem(RECORD_KEY, "{not json");
    const loaded = loadRecord(localStorage, new Date("2026-12-01T12:00:00Z"));
    expect(loaded.status).toBe("recovered");
    expect(loaded.backupKey).toBe(`${BACKUP_PREFIX}2026-12-01T12:00:00.000Z`);
    expect(localStorage.getItem(loaded.backupKey ?? "")).toBe("{not json");
    // Still untouched until a good write happens.
    expect(localStorage.getItem(RECORD_KEY)).toBe("{not json");
  });

  it("valid JSON of the wrong shape is treated as corrupt too", () => {
    localStorage.setItem(RECORD_KEY, JSON.stringify({ version: 9, stuff: true }));
    expect(loadRecord().status).toBe("recovered");
  });

  it("if the backup cannot be written, the visit is read-only and the raw value stays", () => {
    const store = new Map<string, string>([[RECORD_KEY, "broken"]]);
    const full = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    } as unknown as Storage;
    const loaded = loadRecord(full);
    expect(loaded.status).toBe("read-only");
    expect(saveRecord(loaded, emptyRecord(), full)).toBe(false);
    expect(store.get(RECORD_KEY)).toBe("broken");
  });

  it("adds results, remembers when a scenario was seen, and sorts weakest first", () => {
    let r = emptyRecord();
    r = addResult(r, "a", "async", result(1, false), new Date("2026-12-01T10:00:00Z"));
    r = addResult(r, "b", "state", result(6));
    expect(r.seen.a).toBe("2026-12-01T10:00:00.000Z");
    expect(r.history.map((h) => h.ok)).toEqual([false, true]);
    expect(weakSpots(r).map((w) => w.category)).toEqual(["async", "state"]);
  });

  it("shows the table and a recovery notice", () => {
    localStorage.setItem(RECORD_KEY, "{broken");
    const loaded = loadRecord();
    const rec = addResult(loaded.record, "a", "testing", result(3));
    render(<WeakSpots loaded={loaded} record={rec} />);
    expect(screen.getByRole("alert")).toHaveTextContent("could not be read");
    const row = screen.getByRole("row", { name: /testing/ });
    expect(within(row).getByText("50%")).toBeInTheDocument();
  });
});
