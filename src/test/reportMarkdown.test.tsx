import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Report } from "../report/report";
import { formatReportMarkdown, reportMarkdownFilename } from "../report/reportMarkdown";
import { SessionReport } from "../report/SessionReport";

const sampleReport: Report = {
  scored: 2,
  unanswered: 1,
  points: 7,
  max: 10,
  rightDecisions: 1,
  items: [
    {
      id: "s1",
      title: "Off-by-one pagination",
      category: "logic",
      points: ["Missed lines 12–14 in api.ts: skips last item"],
    },
  ],
};

describe("reportMarkdown (CRT-19)", () => {
  it("formats score table, unanswered count, extra note, and missed findings", () => {
    const md = formatReportMarkdown(sampleReport, "Finished in 03:12.");
    expect(md).toContain("# Code Review Session Report");
    expect(md).toContain("| Points | 7 / 10 |");
    expect(md).toContain("| Decisions right | 1 / 2 |");
    expect(md).toContain("| Unanswered | 1 |");
    expect(md).toContain("Finished in 03:12.");
    expect(md).toContain("## To follow up");
    expect(md).toContain("### Off-by-one pagination (logic)");
    expect(md).toContain("- Missed lines 12–14 in api.ts: skips last item");
  });

  it("handles clean sessions and zero-scored sessions", () => {
    const clean = formatReportMarkdown({
      scored: 2,
      unanswered: 0,
      points: 10,
      max: 10,
      rightDecisions: 2,
      items: [],
    });
    expect(clean).toContain("Clean session: nothing to follow up.");

    const empty = formatReportMarkdown({
      scored: 0,
      unanswered: 3,
      points: 0,
      max: 0,
      rightDecisions: 0,
      items: [],
    });
    expect(empty).toContain("No scenarios were scored in this session.");
  });

  it("copies Markdown from SessionReport and announces polite status", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(<SessionReport report={sampleReport} onRestart={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy as Markdown" }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0]?.[0]).toContain("| Points | 7 / 10 |");
    expect(screen.getByText("Copied as Markdown")).toBeInTheDocument();
  });
});

describe("reportMarkdown download (CRT-25)", () => {
  function mockDownload() {
    const createObjectURL = vi.fn().mockReturnValue("blob:mock-report-md");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revokeObjectURL, configurable: true });
    const downloads: string[] = [];
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });
    return { createObjectURL, revokeObjectURL, clickSpy, downloads };
  }

  function readBlob(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
  }

  it("builds a dated .md file name", () => {
    expect(reportMarkdownFilename(new Date("2026-12-24T10:00:00Z"))).toBe(
      "code-review-session-2026-12-24.md",
    );
  });

  it("downloads the same Markdown the Copy button copies, including the extra note", async () => {
    const { createObjectURL, clickSpy, downloads } = mockDownload();
    render(<SessionReport report={sampleReport} onRestart={vi.fn()} extra="Finished in 03:12." />);
    fireEvent.click(screen.getByRole("button", { name: "Download .md" }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(downloads[0]).toMatch(/^code-review-session-\d{4}-\d{2}-\d{2}\.md$/);
    const blob = createObjectURL.mock.calls[0]?.[0] as Blob;
    expect(blob.type).toBe("text/markdown;charset=utf-8");
    expect(await readBlob(blob)).toBe(formatReportMarkdown(sampleReport, "Finished in 03:12."));
    expect(screen.getByText("Downloaded as Markdown")).toBeInTheDocument();
    expect(document.querySelectorAll("a[download]")).toHaveLength(0);
  });
});
