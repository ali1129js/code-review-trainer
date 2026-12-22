import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { isTypingTarget, resolveTrainerShortcut, TRAINER_SHORTCUTS } from "../lib/shortcuts";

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

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("code-review-trainer shortcuts helper", () => {
  it("resolves n, ?, and Escape appropriately", () => {
    expect(TRAINER_SHORTCUTS.map((s) => s.keys)).toEqual(["n", "?", "Esc"]);
    expect(
      resolveTrainerShortcut(
        { key: "n", target: document.body },
        { helpOpen: false, canNext: true },
      ),
    ).toBe("next");
    expect(
      resolveTrainerShortcut(
        { key: "n", target: document.body },
        { helpOpen: false, canNext: false },
      ),
    ).toBeNull();
    expect(
      resolveTrainerShortcut(
        { key: "n", target: document.body },
        { helpOpen: true, canNext: true },
      ),
    ).toBeNull();
    expect(
      resolveTrainerShortcut(
        { key: "?", target: document.body },
        { helpOpen: false, canNext: false },
      ),
    ).toBe("open-help");
    expect(
      resolveTrainerShortcut(
        { key: "Escape", target: document.body },
        { helpOpen: true, canNext: false },
      ),
    ).toBe("close-help");
  });

  it("ignores keys while typing in form controls", () => {
    const textarea = document.createElement("textarea");
    expect(isTypingTarget(textarea)).toBe(true);
    expect(
      resolveTrainerShortcut({ key: "n", target: textarea }, { helpOpen: false, canNext: true }),
    ).toBeNull();
    expect(
      resolveTrainerShortcut({ key: "?", target: textarea }, { helpOpen: false, canNext: true }),
    ).toBeNull();
  });
});

describe("App shortcuts dialog & Trainer n shortcut", () => {
  it("opens help dialog on ? and closes on Escape returning focus", async () => {
    stubTwo();
    const user = userEvent.setup();
    render(<App />);
    const btn = screen.getByRole("button", { name: "Keyboard shortcuts (?)" });
    btn.focus();
    await user.keyboard("?");
    expect(screen.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(btn).toHaveFocus();
  });

  it("advances from feedback step on n while preserving step heading focus", async () => {
    stubTwo();
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: "Start a session" }));
    await user.click(screen.getByRole("button", { name: "Reject" }));
    await user.click(screen.getByRole("button", { name: "Submit review" }));

    await user.type(screen.getByLabelText("Why?"), "wrong type");
    await user.click(screen.getByLabelText("Write my own fix"));
    await user.type(screen.getByLabelText("Your fix"), "use a string");
    await user.click(screen.getByRole("button", { name: "Score it" }));
    expect(await screen.findByRole("heading", { name: /of 5 points$/ })).toHaveFocus();

    await user.keyboard("n");
    const headings = await screen.findAllByRole("heading", { level: 2 });
    expect(headings[0]).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(/Scenario 2 of 2/);
  });
});
