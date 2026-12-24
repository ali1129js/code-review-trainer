import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { emptyRecord, recentReviews, reviewDay, type WeakSpotRecord } from "../record/record";
import { WeakSpots } from "../record/WeakSpots";

type Entry = WeakSpotRecord["history"][number];

const entry = (n: number, ok = n % 2 === 0): Entry => ({
  id: `s-${n}`,
  category: n % 2 === 0 ? "security" : "correctness",
  at: `2026-12-${String(n).padStart(2, "0")}T10:00:00.000Z`,
  ok,
});

function withHistory(history: Entry[]): WeakSpotRecord {
  return {
    ...emptyRecord(),
    categories: { security: { attempts: 3, correct: 1, points: 2, max: 6 } },
    history,
  };
}

describe("recentReviews (CRT-24)", () => {
  it("returns an empty list for an empty history", () => {
    expect(recentReviews(emptyRecord())).toEqual([]);
  });

  it("returns the last 10 entries, newest first, without mutating the record", () => {
    const history = Array.from({ length: 12 }, (_, i) => entry(i + 1));
    const record = withHistory(history);
    const before = structuredClone(record);

    const recent = recentReviews(record);

    expect(recent.map((e) => e.id)).toEqual([
      "s-12",
      "s-11",
      "s-10",
      "s-9",
      "s-8",
      "s-7",
      "s-6",
      "s-5",
      "s-4",
      "s-3",
    ]);
    expect(record).toEqual(before);
  });

  it("returns all entries when there are fewer than the limit, and none for a limit of 0", () => {
    const record = withHistory([entry(1), entry(2)]);
    expect(recentReviews(record).map((e) => e.id)).toEqual(["s-2", "s-1"]);
    expect(recentReviews(record, 0)).toEqual([]);
  });

  it("reviewDay gives the calendar day and keeps unparseable text", () => {
    expect(reviewDay("2026-12-20T10:00:00.000Z")).toBe("2026-12-20");
    expect(reviewDay("not a date")).toBe("not a date");
  });
});

describe("Recent reviews list in WeakSpots (CRT-24)", () => {
  it("lists title, category, date and result, newest first, at most 10", () => {
    const history = Array.from({ length: 12 }, (_, i) => entry(i + 1));
    const record = withHistory(history);
    const titles = new Map(history.map((e) => [e.id, `Scenario ${e.id}`]));
    render(<WeakSpots loaded={{ record, status: "ok" }} record={record} scenarioTitles={titles} />);

    const region = screen.getByRole("region", { name: "Recent reviews" });
    const items = within(region).getAllByRole("listitem");
    expect(items).toHaveLength(10);
    expect(items[0]).toHaveTextContent("Scenario s-12 (security) 2026-12-12 Answered well");
    expect(items[1]).toHaveTextContent("Scenario s-11 (correctness) 2026-12-11 Needs practice");
    expect(items[9]).toHaveTextContent("Scenario s-3");
    expect(within(region).queryByText(/Scenario s-2\b/)).not.toBeInTheDocument();
  });

  it("falls back to the scenario id when the title is unknown", () => {
    const record = withHistory([entry(1, false)]);
    render(<WeakSpots loaded={{ record, status: "ok" }} record={record} />);
    const region = screen.getByRole("region", { name: "Recent reviews" });
    expect(within(region).getByRole("listitem")).toHaveTextContent(
      "s-1 (correctness) 2026-12-01 Needs practice",
    );
  });

  it("shows no Recent reviews section when there is no history", () => {
    const record = emptyRecord();
    render(<WeakSpots loaded={{ record, status: "new" }} record={record} />);
    expect(screen.queryByRole("region", { name: "Recent reviews" })).not.toBeInTheDocument();
  });
});
