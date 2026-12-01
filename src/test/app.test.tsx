import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { SESSION_KEY } from "../session/session";

const valid = {
  formatVersion: 1,
  id: "tiny",
  title: "Tiny",
  levels: ["junior"],
  category: "types",
  prompt: { context: "c", change: { kind: "diff", diff: "@@ -1 +1 @@\n-a\n+b\n" } },
  answer: {
    review: {
      verdict: "faulty",
      faults: [
        {
          file: "change",
          lines: { start: 1, end: 1 },
          category: "types",
          summary: "SECRET-SUMMARY",
        },
      ],
    },
    explanationHints: ["HINT-TEXT"],
  },
};

function stubFetch(files: Record<string, unknown>) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const name = url.slice(url.lastIndexOf("/") + 1);
      const found = name in files;
      return Promise.resolve({
        ok: found,
        status: found ? 200 : 404,
        json: () => Promise.resolve(files[name]),
      });
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe("App shell", () => {
  it("shows the title, a skip link and the main landmark", () => {
    stubFetch({});
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "Code Review Trainer" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Skip to the content" })).toHaveAttribute(
      "href",
      "#main",
    );
    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  it("starts with the static background", () => {
    stubFetch({});
    render(<App />);
    expect(document.documentElement.dataset.motion).toBe("static");
  });

  it("shows a loading state, then the empty state when nothing loads", async () => {
    stubFetch({});
    render(<App />);
    expect(screen.getByText("Loading scenarios…")).toBeInTheDocument();
    expect(await screen.findByText("No scenarios yet")).toBeInTheDocument();
    expect(screen.getByText("1 scenario file skipped")).toBeInTheDocument();
  });

  it("loads scenarios at runtime, lists skipped files, and never shows the answer", async () => {
    stubFetch({
      "index.json": { formatVersion: 1, scenarios: ["tiny.json", "gone.json"] },
      "tiny.json": valid,
    });
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByText("1 scenario loaded.")).toBeInTheDocument();
    expect(screen.getByText("1 scenario file skipped")).toBeInTheDocument();
    expect(screen.getByText("gone.json")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Start a session" }));
    expect(screen.getByRole("heading", { name: "Tiny" })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/SECRET-SUMMARY|HINT-TEXT/);
  });

  it("keeps the decision and marks for scoring, across a refresh", async () => {
    stubFetch({ "index.json": { formatVersion: 1, scenarios: ["tiny.json"] }, "tiny.json": valid });
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await user.click(await screen.findByRole("button", { name: "Start a session" }));
    await user.click(screen.getByRole("button", { name: "Line 1 of change" }));
    await user.click(screen.getByRole("button", { name: "Reject" }));
    await user.click(screen.getByRole("button", { name: "Submit review" }));
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "null") as {
      reviews: Record<string, unknown>;
    };
    expect(saved.reviews.tiny).toEqual({ decision: "reject", marks: ["change#1"] });
    unmount();
    render(<App />);
    // After a refresh the session continues at the explain step.
    expect(await screen.findByRole("heading", { name: "Explain and fix" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Why?"), "the type is wrong");
    await user.click(screen.getByLabelText("Write my own fix"));
    await user.type(screen.getByLabelText("Your fix"), "use a string");
    await user.click(screen.getByRole("button", { name: "Score it" }));
    expect(await screen.findByRole("heading", { name: /of 5 points$/ })).toBeInTheDocument();
    expect(screen.getByText(/SECRET-SUMMARY/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Finish session" }));
    expect(screen.getByRole("heading", { name: "Session report" })).toBeInTheDocument();
  });

  it("shows an unavailable state for a scenario that no longer loads", async () => {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ version: 1, startedAt: "x", ids: ["gone"], index: 0, reviews: {} }),
    );
    stubFetch({ "index.json": { formatVersion: 1, scenarios: ["tiny.json"] }, "tiny.json": valid });
    render(<App />);
    expect(
      await screen.findByRole("heading", { name: "Scenario unavailable" }),
    ).toBeInTheDocument();
  });
});
