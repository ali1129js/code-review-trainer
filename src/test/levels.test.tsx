import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { KEYS } from "../lib/storage";
import { INTERVIEW_SECONDS, LEVEL_RULES, formatClock, helpText } from "../session/levels";
import { SESSION_KEY, newSession } from "../session/session";
import { loadScenario, stubScenarios } from "./helpers";

const bug = loadScenario("paginate-off-by-one");
const clean = loadScenario("extract-use-debounced");

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

/** Starts a one-scenario session at a level and submits a reject on line 8. */
async function startAndReject(level: string) {
  localStorage.setItem(KEYS.level, JSON.stringify(level));
  stubScenarios([bug.id]);
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Start a session" }));
  return user;
}

describe("level rules", () => {
  it("help shrinks from Read to Find to none", () => {
    expect(helpText("read", bug)).toBe(
      "Category: correctness. Hint: this change has 1 planted fault.",
    );
    expect(helpText("read", clean)).toContain("this change is clean");
    expect(helpText("find", bug)).toBe("Category: correctness.");
    expect(helpText("fix", bug)).toBeNull();
    expect(helpText("interview", bug)).toBeNull();
  });

  it("Fix and Interview hide the answer and the pick list; only Interview is timed", () => {
    for (const l of ["fix", "interview"] as const) {
      expect(LEVEL_RULES[l]).toMatchObject({ fixPickList: false, revealAfterEach: false });
    }
    expect(LEVEL_RULES.read.timeLimit).toBeNull();
    expect(LEVEL_RULES.find.timeLimit).toBeNull();
    expect(LEVEL_RULES.fix.timeLimit).toBeNull();
    expect(LEVEL_RULES.interview.timeLimit).toBe(INTERVIEW_SECONDS);
    expect(formatClock(65)).toBe("1:05");
  });

  it("Read & explain shows the hint and the answer after the step", async () => {
    const user = await startAndReject("read");
    expect(screen.getByText(/Hint: this change has 1 planted fault/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reject" }));
    await user.click(screen.getByRole("button", { name: "Submit review" }));
    expect(screen.getAllByRole("radio").length).toBeGreaterThan(1);
    await user.type(screen.getByLabelText("Why?"), "drops the last item");
    await user.click(screen.getByLabelText(bug.answer.fix?.description ?? ""));
    await user.click(screen.getByRole("button", { name: "Score it" }));
    expect(screen.getByText(/slice's end index is exclusive/)).toBeInTheDocument();
  });

  it("Fix level: no hints, no pick list, and the answer waits for the report", async () => {
    const user = await startAndReject("fix");
    expect(screen.queryByText(/Category:|Hint:/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reject" }));
    await user.click(screen.getByRole("button", { name: "Submit review" }));
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    await user.type(screen.getByLabelText("Why?"), "drops the last item");
    await user.type(screen.getByLabelText("Your fix"), "slice(start, start + pageSize)");
    await user.click(screen.getByRole("button", { name: "Score it" }));
    expect(screen.getByText("The answers are shown in the session report.")).toBeInTheDocument();
    expect(screen.queryByText(/slice's end index is exclusive/)).not.toBeInTheDocument();
    expect(screen.queryByRole("timer")).not.toBeInTheDocument();
  });

  it("Interview shows a timer and records finishing in time", async () => {
    const user = await startAndReject("interview");
    expect(screen.getByRole("timer")).toHaveTextContent("Time left 10:00");
    expect(screen.queryByText(/Category:|Hint:/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reject" }));
    await user.click(screen.getByRole("button", { name: "Submit review" }));
    await user.type(screen.getByLabelText("Why?"), "drops the last item");
    await user.type(screen.getByLabelText("Your fix"), "slice(start, start + pageSize)");
    await user.click(screen.getByRole("button", { name: "Score it" }));
    await user.click(screen.getByRole("button", { name: "Finish session" }));
    expect(screen.getByText("Interview: finished in time.")).toBeInTheDocument();
    expect(JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "{}")).toMatchObject({
      timedOut: false,
    });
  });

  it("an interview that runs out of time ends the session and records it", async () => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
    });
    vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify(newSession([bug.id, clean.id], new Date(), "interview")),
    );
    stubScenarios([bug.id, clean.id]);
    render(<App />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByRole("timer")).toHaveTextContent("10:00");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(INTERVIEW_SECONDS * 1000 + 1000);
    });
    expect(screen.getByRole("heading", { name: "Session report" })).toBeInTheDocument();
    expect(screen.getByText("Interview: time ran out with 2 not answered.")).toBeInTheDocument();
    expect(JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "{}")).toMatchObject({
      timedOut: true,
    });
  });
});
