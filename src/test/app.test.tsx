import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "../App";

describe("App shell", () => {
  it("shows the title, a skip link and the main landmark", () => {
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "Code Review Trainer" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Skip to the content" })).toHaveAttribute(
      "href",
      "#main",
    );
    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  it("starts with the static background", () => {
    render(<App />);
    expect(document.documentElement.dataset.motion).toBe("static");
  });
});
