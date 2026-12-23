import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { computeRecordStats } from "../lib/recordStats";
import { emptyRecord, type WeakSpotRecord } from "../record/record";
import { WeakSpots } from "../record/WeakSpots";

describe("recordStats (CRT-22)", () => {
  it("returns empty stats for an empty record", () => {
    const stats = computeRecordStats(emptyRecord());
    expect(stats).toEqual({
      totalReviews: 0,
      totalCorrect: 0,
      overallAccuracy: null,
      byCategory: [],
      weakestCategory: null,
    });
  });

  it("computes per-category accuracy, weakest category, and total reviews", () => {
    const record: WeakSpotRecord = {
      version: 2,
      categories: {
        correctness: { attempts: 4, correct: 4, points: 12, max: 12 },
        security: { attempts: 4, correct: 1, points: 3, max: 12 },
        async: { attempts: 2, correct: 1, points: 4, max: 6 },
        types: { attempts: 0, correct: 0, points: 0, max: 0 },
      },
      seen: {},
      history: [],
    };

    const stats = computeRecordStats(record);
    expect(stats.totalReviews).toBe(10);
    expect(stats.totalCorrect).toBe(6);
    expect(stats.overallAccuracy).toBe(60);
    expect(stats.weakestCategory).toEqual({
      category: "security",
      attempts: 4,
      correct: 1,
      accuracy: 25,
    });
    expect(stats.byCategory.map((c) => [c.category, c.accuracy])).toEqual([
      ["security", 25],
      ["async", 50],
      ["correctness", 100],
    ]);
  });

  it("renders compact stats strip and accuracy column in WeakSpots when history exists", () => {
    const record: WeakSpotRecord = {
      version: 2,
      categories: {
        security: { attempts: 4, correct: 1, points: 3, max: 12 },
        performance: { attempts: 2, correct: 2, points: 6, max: 6 },
      },
      seen: {},
      history: [],
    };

    render(<WeakSpots loaded={{ record, status: "ok" }} record={record} />);

    expect(screen.getByLabelText("Weak-spot summary")).toBeTruthy();
    expect(screen.getByText("Total reviews")).toBeTruthy();
    expect(screen.getByText("6")).toBeTruthy();
    expect(screen.getByText("Overall accuracy")).toBeTruthy();
    expect(screen.getByText("50%")).toBeTruthy();
    expect(screen.getByText("Weakest category")).toBeTruthy();
    expect(screen.getByText("security (25%)")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Accuracy" })).toBeTruthy();
  });

  it("omits stats strip when there is no history", () => {
    const rec = emptyRecord();
    render(<WeakSpots loaded={{ record: rec, status: "ok" }} record={rec} />);
    expect(screen.queryByLabelText("Weak-spot summary")).toBeNull();
  });
});
