import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Trainer } from "../Trainer";
import { buildUrlSearch, modeForLevel, parseUrlState, resolveLevelFromUrl } from "../lib/urlState";
import { loadScenario } from "./helpers";

afterEach(() => {
  window.history.replaceState(null, "", "/");
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("urlState helpers", () => {
  it("parses valid level and mode values and ignores unknown values", () => {
    expect(parseUrlState("?level=read&mode=practice")).toEqual({
      level: "read",
      mode: "practice",
    });
    expect(parseUrlState("?level=interview&mode=interview")).toEqual({
      level: "interview",
      mode: "interview",
    });
    expect(parseUrlState("?level=unknown&mode=bogus")).toEqual({});
    expect(resolveLevelFromUrl("?mode=interview")).toBe("interview");
    expect(resolveLevelFromUrl("?level=nope")).toBeNull();
  });

  it("serializes level and mode while preserving unrelated query params", () => {
    expect(buildUrlSearch("?foo=1", { level: "fix" })).toBe("?foo=1&level=fix&mode=practice");
    expect(buildUrlSearch("?level=read", { level: "interview" })).toBe(
      "?level=interview&mode=interview",
    );
    expect(modeForLevel("interview")).toBe("interview");
    expect(modeForLevel("find")).toBe("practice");
  });
});

describe("Trainer URL sync", () => {
  it("hydrates level from ?level= and updates ?level= and ?mode= via replaceState", () => {
    window.history.replaceState(null, "", "/?level=read&mode=practice");
    render(<Trainer loaded={{ scenarios: [loadScenario("sample-counter-reset")], errors: [] }} />);

    expect(screen.getByRole("radio", { name: /Read & explain/i })).toBeChecked();

    fireEvent.click(screen.getByRole("radio", { name: /Interview/i }));
    expect(window.location.search).toBe("?level=interview&mode=interview");
  });

  it("falls back safely when ?level= and ?mode= are unknown", () => {
    window.history.replaceState(null, "", "/?level=unknown&mode=bogus");
    render(<Trainer loaded={{ scenarios: [loadScenario("sample-counter-reset")], errors: [] }} />);

    expect(screen.getByRole("radio", { name: /Find/i })).toBeChecked();
    expect(window.location.search).toBe("?level=find&mode=practice");
  });
});
