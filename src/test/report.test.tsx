import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { buildReport } from "../report/report";
import { NO_FIX, scoreScenario } from "../scoring/score";
import { newSession, type Session } from "../session/session";
import { loadScenario, stubScenarios } from "./helpers";

const clean = loadScenario("extract-use-debounced");
const bug = loadScenario("paginate-off-by-one");
const byId = new Map([
  [clean.id, clean],
  [bug.id, bug],
]);
const goodClean = scoreScenario(clean, { decision: "approve", marks: [] }, "looks fine", {
  kind: "pick",
  text: NO_FIX,
});
const goodBug = scoreScenario(
  bug,
  { decision: "reject", marks: ["src/lib/paginate.ts#8"] },
  "slice end is exclusive so the last item is lost",
  { kind: "pick", text: bug.answer.fix?.description ?? "" },
);
const missedBug = scoreScenario(bug, { decision: "approve", marks: [] }, "fine", {
  kind: "pick",
  text: NO_FIX,
});

const finished = (results: Session["results"]): Session => ({
  ...newSession([clean.id, bug.id]),
  index: 2,
  results,
});

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe("session report", () => {
  it("all correct: a score summary and no padding", () => {
    const r = buildReport(finished({ [clean.id]: goodClean, [bug.id]: goodBug }), byId);
    expect(r).toMatchObject({ scored: 2, rightDecisions: 2, items: [] });
    expect(r.points).toBe(r.max);
  });

  it("mixed: lists only the misses", () => {
    const r = buildReport(finished({ [clean.id]: goodClean, [bug.id]: missedBug }), byId);
    expect(r.items).toHaveLength(1);
    const points = r.items[0]?.points ?? [];
    expect(points[0]).toMatch(/^Missed bug/);
    expect(points.some((p) => p.startsWith("Missed lines 8–8"))).toBe(true);
    expect(points.some((p) => p.startsWith("Wrong fix"))).toBe(true);
    expect(JSON.stringify(r)).not.toContain(clean.title);
  });

  it("empty: says nothing was scored", () => {
    const r = buildReport(finished({}), byId);
    expect(r).toMatchObject({ scored: 0, unanswered: 2, items: [] });
  });

  it("renders, survives a refresh, and an empty session says so", async () => {
    stubScenarios([clean.id]);
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await user.click(await screen.findByRole("button", { name: "Start a session" }));
    await user.click(screen.getByRole("button", { name: "End session" }));
    expect(screen.getByText("No scenarios were scored in this session.")).toBeInTheDocument();
    unmount();
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Session report" })).toBeInTheDocument();
  });

  it("a clean run in the UI shows the clean-session line", async () => {
    stubScenarios([clean.id]);
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Start a session" }));
    await user.click(screen.getByRole("button", { name: "Approve" }));
    await user.click(screen.getByRole("button", { name: "Submit review" }));
    await user.type(screen.getByLabelText("Why?"), "Looks fine, the timeout is cleared.");
    await user.click(screen.getByLabelText(NO_FIX));
    await user.click(screen.getByRole("button", { name: "Score it" }));
    await user.click(screen.getByRole("button", { name: "Finish session" }));
    expect(screen.getByText("Clean session: nothing to follow up.")).toBeInTheDocument();
    expect(screen.getByText(/1 of 1 decisions right/)).toBeInTheDocument();
  });
});
