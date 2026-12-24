import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyRecord, type WeakSpotRecord } from "../record/record";
import { recentReviewsToMarkdown } from "../record/recentReviewsMarkdown";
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

const titles = new Map([
  ["s-1", "Missing null check"],
  ["s-2", "Token in the log"],
  ["s-3", "Off-by-one loop"],
]);

function stubClipboard(writeText: ReturnType<typeof vi.fn> | undefined) {
  Object.defineProperty(navigator, "clipboard", {
    value: writeText ? { writeText } : undefined,
    configurable: true,
  });
}

const record = withHistory([entry(1, true), entry(2, false), entry(3, false)]);

function renderPanel() {
  render(<WeakSpots loaded={{ record, status: "ok" }} record={record} scenarioTitles={titles} />);
  return screen.getByRole("region", { name: "Recent reviews" });
}

describe("recentReviewsToMarkdown (CRT-28)", () => {
  it("lists title, category, day and result under a Recent reviews heading", () => {
    const md = recentReviewsToMarkdown([
      { ...entry(2, false), title: "Token in the log" },
      { ...entry(1, true), title: "Missing null check" },
    ]);
    expect(md).toBe(
      [
        "# Recent reviews",
        "",
        "- Token in the log (security), 2026-12-02, Needs practice",
        "- Missing null check (correctness), 2026-12-01, Answered well",
        "",
      ].join("\n"),
    );
  });

  it("keeps titles on one line and notes an empty list", () => {
    expect(recentReviewsToMarkdown([{ ...entry(1, true), title: "Two\nlines" }])).toContain(
      "- Two lines (correctness)",
    );
    expect(recentReviewsToMarkdown([])).toBe("# Recent reviews\n\n_No recent reviews to show._\n");
  });
});

describe("Copy recent as Markdown (CRT-28)", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("sits next to the Recent reviews heading", () => {
    const region = renderPanel();
    const heading = within(region).getByRole("heading", { name: "Recent reviews" });
    const button = within(region).getByRole("button", { name: "Copy recent as Markdown" });
    expect(heading.nextElementSibling).toBe(button);
  });

  it("copies the shown entries as Markdown and announces it politely", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    const region = renderPanel();
    await userEvent.click(within(region).getByRole("button", { name: "Copy recent as Markdown" }));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0]?.[0]).toBe(
      [
        "# Recent reviews",
        "",
        "- Off-by-one loop (correctness), 2026-12-03, Needs practice",
        "- Token in the log (security), 2026-12-02, Needs practice",
        "- Missing null check (correctness), 2026-12-01, Answered well",
        "",
      ].join("\n"),
    );
    expect(within(region).getByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Recent reviews copied as Markdown.");
  });

  it("respects the Only needs practice filter", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    const user = userEvent.setup();
    const region = renderPanel();
    await user.click(within(region).getByRole("checkbox", { name: "Only needs practice" }));
    // user-event installs its own clipboard stub, so stub ours after its clicks.
    stubClipboard(writeText);
    await act(async () => {
      fireEvent.click(within(region).getByRole("button", { name: "Copy recent as Markdown" }));
    });
    const copied = String(writeText.mock.calls[0]?.[0]);
    expect(copied).toContain("- Off-by-one loop (correctness), 2026-12-03, Needs practice");
    expect(copied).toContain("- Token in the log (security), 2026-12-02, Needs practice");
    expect(copied).not.toContain("Missing null check");
  });

  it("shows Copied for 2 seconds and then returns to Copy recent as Markdown", async () => {
    vi.useFakeTimers();
    stubClipboard(vi.fn().mockResolvedValue(undefined));
    const region = renderPanel();
    const button = within(region).getByRole("button", { name: "Copy recent as Markdown" });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(button.textContent).toBe("Copied");
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(button.textContent).toBe("Copied");
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(button.textContent).toBe("Copy recent as Markdown");
  });

  it("announces a failure when the clipboard refuses", async () => {
    stubClipboard(vi.fn().mockRejectedValue(new Error("denied")));
    const region = renderPanel();
    await userEvent.click(within(region).getByRole("button", { name: "Copy recent as Markdown" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not copy recent reviews.");
    expect(
      within(region).getByRole("button", { name: "Copy recent as Markdown" }),
    ).toBeInTheDocument();
  });

  it("announces a failure when the clipboard is unavailable", async () => {
    stubClipboard(undefined);
    const region = renderPanel();
    await userEvent.click(within(region).getByRole("button", { name: "Copy recent as Markdown" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not copy recent reviews.");
  });
});
