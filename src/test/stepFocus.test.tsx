import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { SESSION_KEY } from "../session/session";

const scenario = (id: string, title: string) => ({
  formatVersion: 1,
  id,
  title,
  levels: ["junior"],
  category: "types",
  prompt: { context: "c", change: { kind: "diff", diff: "@@ -1 +1 @@\n-a\n+b\n" } },
  answer: {
    review: {
      verdict: "faulty",
      faults: [
        { file: "change", lines: { start: 1, end: 1 }, category: "types", summary: "SUMMARY" },
      ],
    },
    explanationHints: ["HINT"],
  },
});

function stubTwo() {
  const files: Record<string, unknown> = {
    "index.json": { formatVersion: 1, scenarios: ["one.json", "two.json"] },
    "one.json": scenario("one", "First change"),
    "two.json": scenario("two", "Second change"),
  };
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const name = url.slice(url.lastIndexOf("/") + 1);
      return Promise.resolve({
        ok: name in files,
        status: name in files ? 200 : 404,
        json: () => Promise.resolve(files[name]),
      });
    }),
  );
}

const heading = (name: string | RegExp) => screen.findByRole("heading", { name });

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe("focus follows the session step", () => {
  it("does not take focus on the first render", async () => {
    stubTwo();
    render(<App />);
    await heading("Ready to review");
    expect(document.body).toHaveFocus();
  });

  it("does not take focus when a saved session is restored", async () => {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        version: 1,
        startedAt: "x",
        ids: ["one", "two"],
        index: 0,
        reviews: { one: { decision: "reject", marks: [] } },
      }),
    );
    stubTwo();
    render(<App />);
    await heading("Explain and fix");
    expect(document.body).toHaveFocus();
  });

  it("moves focus to the heading of each new step", async () => {
    stubTwo();
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Start a session" }));
    const first = (await screen.findAllByRole("heading", { level: 2 }))[0];
    expect(first).toHaveFocus(); // start screen -> review
    expect(first).toHaveAttribute("tabindex", "-1");

    await user.click(screen.getByRole("button", { name: "Reject" }));
    await user.click(screen.getByRole("button", { name: "Submit review" }));
    expect(await heading("Explain and fix")).toHaveFocus(); // review -> explanation

    await user.type(screen.getByLabelText("Why?"), "wrong type");
    await user.click(screen.getByLabelText("Write my own fix"));
    await user.type(screen.getByLabelText("Your fix"), "use a string");
    await user.click(screen.getByRole("button", { name: "Score it" }));
    expect(await heading(/of 5 points$/)).toHaveFocus(); // explanation -> feedback

    await user.click(screen.getByRole("button", { name: "Next scenario" }));
    const second = await screen.findAllByRole("heading", { level: 2 });
    expect(second[0]).toHaveFocus(); // feedback -> next scenario's review
    expect(screen.queryByRole("heading", { name: "Explain and fix" })).toBeNull();
  });

  it("moves focus to the report when the session ends, and to the start screen on restart", async () => {
    stubTwo();
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Start a session" }));
    await user.click(screen.getByRole("button", { name: "End session" }));
    expect(await heading("Session report")).toHaveFocus();

    await user.click(screen.getByRole("button", { name: /new session|start|again/i }));
    expect(await heading("Ready to review")).toHaveFocus();
  });

  it("keeps arrow-key movement between lines", async () => {
    stubTwo();
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Start a session" }));
    const lines = screen.getAllByRole("button", { name: /^Line \d+ of change$/ });
    lines[0]?.focus();
    await user.keyboard("{ArrowDown}");
    if (lines.length > 1) expect(lines[1]).toHaveFocus();
    else expect(lines[0]).toHaveFocus();
  });
});
