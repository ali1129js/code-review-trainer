import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";

const valid = {
  formatVersion: 1,
  id: "tiny",
  title: "Tiny",
  levels: ["junior"],
  category: "types",
  prompt: { context: "c", change: { kind: "diff", diff: "@@ -1 +1 @@\n-a\n+b\n" } },
  answer: { review: { verdict: "clean" }, explanationHints: ["h"] },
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

  it("loads scenarios at runtime and lists skipped files", async () => {
    stubFetch({
      "index.json": { formatVersion: 1, scenarios: ["tiny.json", "gone.json"] },
      "tiny.json": valid,
    });
    render(<App />);
    expect(await screen.findByText("1 scenario loaded.")).toBeInTheDocument();
    expect(screen.getByText("1 file skipped")).toBeInTheDocument();
    expect(screen.getByText("gone.json")).toBeInTheDocument();
  });
});
