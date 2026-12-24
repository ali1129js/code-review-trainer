import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyRecord, type WeakSpotRecord } from "../record/record";
import { WeakSpots } from "../record/WeakSpots";
import {
  copyWeakSpotsMarkdown,
  escapeMarkdownCell,
  weakSpotsToMarkdown,
} from "../record/weakSpotsMarkdown";

const record: WeakSpotRecord = {
  version: 2,
  categories: {
    security: { attempts: 4, correct: 1, points: 2, max: 8 },
    correctness: { attempts: 2, correct: 2, points: 6, max: 6 },
  },
  seen: { "s-1": "2026-12-20T10:00:00.000Z" },
  history: [
    { id: "s-1", category: "security", at: "2026-12-20T10:00:00.000Z", ok: false },
    { id: "s-2", category: "security", at: "2026-12-21T12:00:00.000Z", ok: true },
    { id: "s-3", category: "correctness", at: "2026-12-19T08:00:00.000Z", ok: true },
  ],
};

function stubClipboard(writeText: (t: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
}

describe("weakSpotsMarkdown (CRT-23)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("escapes pipes and newlines in table cells", () => {
    expect(escapeMarkdownCell("a|b\nc")).toBe("a\\|b c");
  });

  it("returns a short note for an empty record", () => {
    expect(weakSpotsToMarkdown(emptyRecord())).toBe("# Weak spots\n\n_No history yet._\n");
  });

  it("serializes the summary and the accuracy table weakest first", () => {
    expect(weakSpotsToMarkdown(record)).toBe(
      [
        "# Weak spots",
        "",
        "- **Total reviews:** 6",
        "- **Overall accuracy:** 50%",
        "- **Weakest category:** security (25%)",
        "",
        "| Category | Answered well | Accuracy | Points |",
        "| --- | --- | --- | --- |",
        "| security | 1 of 4 | 25% | 25% |",
        "| correctness | 2 of 2 | 100% | 100% |",
        "",
      ].join("\n"),
    );
  });

  it("copyWeakSpotsMarkdown resolves false when the clipboard rejects", async () => {
    stubClipboard(() => Promise.reject(new Error("denied")));
    expect(await copyWeakSpotsMarkdown(record)).toBe(false);
  });

  it("copies the Markdown and announces it from the WeakSpots panel", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    const user = userEvent.setup();
    render(<WeakSpots loaded={{ record, status: "ok" }} record={record} />);
    stubClipboard(writeText);

    await user.click(screen.getByRole("button", { name: "Copy as Markdown" }));

    expect(writeText).toHaveBeenCalledWith(weakSpotsToMarkdown(record));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Weak spots copied as Markdown."),
    );
  });

  it("shows an alert when copying fails", async () => {
    const user = userEvent.setup();
    render(<WeakSpots loaded={{ record, status: "ok" }} record={record} />);
    stubClipboard(() => Promise.reject(new Error("denied")));

    await user.click(screen.getByRole("button", { name: "Copy as Markdown" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Could not copy weak spots. Use Export CSV instead.",
      ),
    );
  });
});
