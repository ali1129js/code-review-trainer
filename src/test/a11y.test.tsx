import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { axe } from "vitest-axe";
import { emptyRecord, loadRecord } from "../record/record";
import { WeakSpots } from "../record/WeakSpots";
import { SessionReport } from "../report/SessionReport";
import { ReviewScreen } from "../review/ReviewScreen";
import { toReviewerView } from "../scenarios/schema";
import { Trainer } from "../Trainer";
import { loadScenario } from "./helpers";

const AXE_OPTIONS = {
  rules: {
    "color-contrast": { enabled: false },
  },
};

const sampleScenario = loadScenario("save-contact-missing-await");

describe("CRT-17 vitest-axe accessibility suite", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("Trainer start screen has no axe violations", async () => {
    const { container } = render(
      <main>
        <h1>Code Review Trainer</h1>
        <Trainer loaded={{ scenarios: [sampleScenario], errors: [] }} />
      </main>,
    );
    const results = await axe(container, AXE_OPTIONS);
    expect(results.violations).toEqual([]);
  });

  it("ReviewScreen has no axe violations", async () => {
    const { container } = render(
      <main>
        <h1>Code Review Trainer</h1>
        <ReviewScreen scenario={toReviewerView(sampleScenario)} onSubmit={() => {}} />
      </main>,
    );
    const results = await axe(container, AXE_OPTIONS);
    expect(results.violations).toEqual([]);
  });

  it("SessionReport has no axe violations", async () => {
    const { container } = render(
      <main>
        <h1>Code Review Trainer</h1>
        <SessionReport
          report={{
            scored: 1,
            unanswered: 0,
            points: 2,
            max: 3,
            rightDecisions: 1,
            items: [
              {
                id: sampleScenario.id,
                title: sampleScenario.title,
                category: sampleScenario.category,
                points: ["Check boundary conditions on loop termination."],
              },
            ],
          }}
          onRestart={() => {}}
        />
      </main>,
    );
    const results = await axe(container, AXE_OPTIONS);
    expect(results.violations).toEqual([]);
  });

  it("WeakSpots record view has no axe violations", async () => {
    const loaded = loadRecord();
    const record = {
      ...emptyRecord(),
      categories: {
        security: {
          attempts: 3,
          correct: 1,
          points: 2,
          max: 6,
        },
      },
    };
    const { container } = render(
      <main>
        <h1>Code Review Trainer</h1>
        <WeakSpots loaded={loaded} record={record} />
      </main>,
    );
    const results = await axe(container, AXE_OPTIONS);
    expect(results.violations).toEqual([]);
  });
});
