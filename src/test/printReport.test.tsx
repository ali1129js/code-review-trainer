import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SessionReport } from "../report/SessionReport";
import type { Report } from "../report/report";

const sampleReport: Report = {
  scored: 2,
  unanswered: 0,
  points: 5,
  max: 6,
  rightDecisions: 2,
  items: [
    {
      id: "s-1",
      title: "Missing null check",
      category: "null-safety",
      points: ["Missed lines 12–12"],
    },
  ],
};

describe("SessionReport print view (CRT-18)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders Print button and calls window.print()", async () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    const user = userEvent.setup();

    render(<SessionReport report={sampleReport} onRestart={() => {}} />);

    await user.click(screen.getByRole("button", { name: "Print" }));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it("defines @media print rules hiding trainer controls while keeping report list", () => {
    const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
    expect(css).toContain("@media print");
    expect(css).toContain(".no-print");
    expect(css).toContain(".report-list");
  });
});
