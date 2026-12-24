import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { emptyRecord, onlyNeedsPractice, type WeakSpotRecord } from "../record/record";
import { WeakSpots } from "../record/WeakSpots";

type Entry = WeakSpotRecord["history"][number];

const entry = (n: number, ok: boolean): Entry => ({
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

describe("onlyNeedsPractice (CRT-27)", () => {
  it("keeps only entries with ok false, in order, without mutating the list", () => {
    const list = [entry(1, true), entry(2, false), entry(3, true), entry(4, false)];
    const before = structuredClone(list);
    expect(onlyNeedsPractice(list).map((e) => e.id)).toEqual(["s-2", "s-4"]);
    expect(list).toEqual(before);
  });

  it("returns an empty list when nothing needs practice", () => {
    expect(onlyNeedsPractice([entry(1, true), entry(2, true)])).toEqual([]);
    expect(onlyNeedsPractice([])).toEqual([]);
  });
});

describe("Only needs practice filter on Recent reviews (CRT-27)", () => {
  it("shows the checkbox, filters to Needs practice entries and announces the count", async () => {
    const user = userEvent.setup();
    const record = withHistory([
      entry(1, true),
      entry(2, false),
      entry(3, true),
      entry(4, false),
      entry(5, false),
    ]);
    render(<WeakSpots loaded={{ record, status: "ok" }} record={record} />);
    const region = screen.getByRole("region", { name: "Recent reviews" });
    const box = within(region).getByRole("checkbox", { name: "Only needs practice" });
    expect(box).not.toBeChecked();
    expect(within(region).getAllByRole("listitem")).toHaveLength(5);

    await user.click(box);
    expect(box).toBeChecked();
    const items = within(region).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    for (const item of items) expect(item).toHaveTextContent("Needs practice");
    expect(within(region).getByRole("status")).toHaveTextContent(
      "3 of 5 recent reviews need practice",
    );

    await user.click(box);
    expect(within(region).getAllByRole("listitem")).toHaveLength(5);
    expect(within(region).queryByRole("status")).not.toBeInTheDocument();
  });

  it("hides the checkbox and says none need practice when every recent review was answered well", () => {
    const record = withHistory([entry(1, true), entry(2, true)]);
    render(<WeakSpots loaded={{ record, status: "ok" }} record={record} />);
    const region = screen.getByRole("region", { name: "Recent reviews" });
    expect(within(region).queryByRole("checkbox")).not.toBeInTheDocument();
    expect(region).toHaveTextContent("None of your recent reviews need practice.");
  });

  it("does not save the choice", async () => {
    const user = userEvent.setup();
    const record = withHistory([entry(1, true), entry(2, false)]);
    const first = render(<WeakSpots loaded={{ record, status: "ok" }} record={record} />);
    await user.click(screen.getByRole("checkbox", { name: "Only needs practice" }));
    expect(screen.getByRole("checkbox", { name: "Only needs practice" })).toBeChecked();
    first.unmount();
    render(<WeakSpots loaded={{ record, status: "ok" }} record={record} />);
    expect(screen.getByRole("checkbox", { name: "Only needs practice" })).not.toBeChecked();
  });
});
