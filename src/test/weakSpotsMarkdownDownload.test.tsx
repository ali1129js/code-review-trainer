import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyRecord, type WeakSpotRecord } from "../record/record";
import { WeakSpots } from "../record/WeakSpots";
import {
  downloadWeakSpotsMarkdown,
  WEAK_SPOTS_MARKDOWN_FILENAME,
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

function mockDownload() {
  const blobs: Blob[] = [];
  Object.defineProperty(URL, "createObjectURL", {
    value: vi.fn((blob: Blob) => {
      blobs.push(blob);
      return "blob:mock-weak-spots-md";
    }),
    configurable: true,
  });
  Object.defineProperty(URL, "revokeObjectURL", { value: vi.fn(), configurable: true });
  const downloads: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download);
  });
  return { blobs, downloads };
}

describe("weak spots Markdown download (CRT-26)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("names the file weak-spots.md", () => {
    expect(WEAK_SPOTS_MARKDOWN_FILENAME).toBe("weak-spots.md");
  });

  it("downloadWeakSpotsMarkdown saves the same Markdown the copy button copies", async () => {
    const { blobs, downloads } = mockDownload();
    downloadWeakSpotsMarkdown(record);
    expect(downloads).toEqual(["weak-spots.md"]);
    expect(blobs[0]?.type).toBe("text/markdown;charset=utf-8");
    expect(await blobs[0]!.text()).toBe(weakSpotsToMarkdown(record));
  });

  it("downloads weak-spots.md from the button next to Copy as Markdown and says so", async () => {
    const { blobs, downloads } = mockDownload();
    const user = userEvent.setup();
    render(<WeakSpots loaded={{ record, status: "ok" }} record={record} />);
    const copy = screen.getByRole("button", { name: "Copy as Markdown" });
    const download = screen.getByRole("button", { name: "Download .md" });
    expect(copy.nextElementSibling).toBe(download);
    expect(download).toBeEnabled();

    await user.click(download);

    expect(downloads).toEqual(["weak-spots.md"]);
    expect(await blobs[0]!.text()).toBe(weakSpotsToMarkdown(record));
    expect(screen.getByRole("status")).toHaveTextContent("Downloaded as Markdown");
  });

  it("is disabled when there is no history", () => {
    const { downloads } = mockDownload();
    const empty = emptyRecord();
    render(<WeakSpots loaded={{ record: empty, status: "ok" }} record={empty} />);
    expect(screen.getByRole("button", { name: "Download .md" })).toBeDisabled();
    expect(downloads).toEqual([]);
  });
});
