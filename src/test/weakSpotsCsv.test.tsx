import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyRecord, type WeakSpotRecord } from "../record/record";
import { WeakSpots } from "../record/WeakSpots";
import { escapeCsvCell, weakSpotsToCsv } from "../record/weakSpotsCsv";

describe("weakSpotsCsv", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("escapes RFC-4180 characters and neutralizes spreadsheet formulas", () => {
    expect(escapeCsvCell("security")).toBe("security");
    expect(escapeCsvCell("a,b")).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("+1")).toBe("'+1");
    expect(escapeCsvCell("-1")).toBe("'-1");
    expect(escapeCsvCell("@cmd")).toBe("'@cmd");
  });

  it("returns header row only for an empty record", () => {
    expect(weakSpotsToCsv(emptyRecord())).toBe(
      "Category,Attempts,Correct,Misses,Points (%),Last Seen",
    );
  });

  it("serializes weak spots weakest first with column order and last seen", () => {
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

    const lines = weakSpotsToCsv(record).split("\r\n");
    expect(lines).toEqual([
      "Category,Attempts,Correct,Misses,Points (%),Last Seen",
      "security,4,1,3,25,2026-12-21T12:00:00.000Z",
      "correctness,2,2,0,100,2026-12-19T08:00:00.000Z",
    ]);
  });

  it("downloads CSV when clicking Export CSV in WeakSpots", () => {
    const createObjectURL = vi.fn().mockReturnValue("blob:ws");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { ...URL, createObjectURL, revokeObjectURL });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const rec = emptyRecord();
    render(<WeakSpots loaded={{ record: rec, status: "ok" }} record={rec} />);
    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:ws");
    expect(screen.getByRole("status").textContent).toBe("Weak-spot CSV downloaded.");
    vi.unstubAllGlobals();
  });
});
