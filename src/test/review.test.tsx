import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ReviewScreen } from "../review/ReviewScreen";
import type { ReviewerScenario } from "../scenarios/schema";

const scenario: ReviewerScenario = {
  formatVersion: 1,
  id: "t",
  title: "Tiny change",
  levels: ["junior"],
  category: "state",
  prompt: {
    context: "Context text",
    change: {
      kind: "files",
      files: [{ path: "src/a.ts", before: "one\ntwo\n", after: "one\nTWO\nthree\n" }],
    },
  },
};

const setup = () => {
  const onSubmit = vi.fn();
  const user = userEvent.setup();
  render(<ReviewScreen scenario={scenario} onSubmit={onSubmit} />);
  return { onSubmit, user };
};
const line = (n: number) => screen.getByRole("button", { name: `Line ${n} of src/a.ts` });

describe("ReviewScreen", () => {
  it("shows the diff, but only after-side lines can be marked", () => {
    setup();
    expect(screen.getByText("src/a.ts")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Line \d+ of/ })).toHaveLength(3);
    expect(screen.getByText("two")).toBeInTheDocument();
  });

  it("marks and unmarks lines, and clears all marks", async () => {
    const { user } = setup();
    await user.click(line(2));
    await user.click(line(3));
    expect(line(2)).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("2 lines marked.")).toBeInTheDocument();
    await user.click(line(2));
    expect(line(2)).toHaveAttribute("aria-pressed", "false");
    await user.click(screen.getByRole("button", { name: "Clear marks" }));
    expect(line(3)).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("No lines marked.")).toBeInTheDocument();
  });

  it("rejects with the marked lines", async () => {
    const { user, onSubmit } = setup();
    expect(screen.getByRole("button", { name: "Submit review" })).toBeDisabled();
    await user.click(line(3));
    await user.click(line(2));
    await user.click(screen.getByRole("button", { name: "Reject" }));
    await user.click(screen.getByRole("button", { name: "Submit review" }));
    expect(onSubmit).toHaveBeenCalledWith({
      decision: "reject",
      marks: ["src/a.ts#2", "src/a.ts#3"],
    });
  });

  it("approves with no marks", async () => {
    const { user, onSubmit } = setup();
    await user.click(screen.getByRole("button", { name: "Approve" }));
    expect(screen.getByRole("button", { name: "Approve" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Submit review" }));
    expect(onSubmit).toHaveBeenCalledWith({ decision: "approve", marks: [] });
  });

  it("works by keyboard: Tab to a line, Space marks, arrows move, Enter unmarks", async () => {
    const { user } = setup();
    line(1).focus();
    await user.keyboard(" ");
    expect(line(1)).toHaveAttribute("aria-pressed", "true");
    await user.keyboard("{ArrowDown}");
    expect(line(2)).toHaveFocus();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(line(3)).toHaveAttribute("aria-pressed", "true");
    await user.keyboard("{ArrowUp}{ArrowUp}{Enter}");
    expect(line(1)).toHaveAttribute("aria-pressed", "false");
  });
});
