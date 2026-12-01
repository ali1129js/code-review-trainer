import type { Scenario } from "../scenarios/schema";
import type { ScenarioResult } from "../scoring/score";

interface Props {
  scenario: Scenario;
  result: ScenarioResult;
  /** false hides the answer (Fix and Interview levels, CRT-09): only the score is shown. */
  reveal: boolean;
  onNext: () => void;
  last: boolean;
}

/** Shown after scoring. The answer appears here for the first time, never before the decision. */
export function Feedback({ scenario, result, reveal, onNext, last }: Props) {
  const verdict = scenario.answer.review;
  return (
    <section className="panel" aria-labelledby="fb-title">
      <h2 id="fb-title" className="panel-title">
        {result.points} of {result.max} points
      </h2>
      {reveal ? (
        <ul>
          <li>
            Decision: {result.decisionCorrect ? "right" : "wrong"} (this change should be{" "}
            {result.expected === "approve" ? "approved" : "rejected"}).
          </li>
          {verdict.verdict === "faulty" &&
            verdict.faults.map((f) => (
              <li key={`${f.file}${f.lines.start}`}>
                {f.file} lines {f.lines.start}–{f.lines.end}: {f.summary}
              </li>
            ))}
          {result.extraLines.length > 0 && (
            <li>Marked without a fault: {result.extraLines.join(", ")}</li>
          )}
          <li>Explanation: {result.explanationOk ? "fits" : "missed the main point"}.</li>
          {result.fixOk !== null && <li>Fix: {result.fixOk ? "right" : "not the right fix"}.</li>}
        </ul>
      ) : (
        <p className="muted">The answers are shown in the session report.</p>
      )}
      <button type="button" className="btn btn-primary" onClick={onNext}>
        {last ? "Finish session" : "Next scenario"}
      </button>
    </section>
  );
}
