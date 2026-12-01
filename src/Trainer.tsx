import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ExplainStep } from "./review/ExplainStep";
import { Feedback } from "./review/Feedback";
import { ReviewScreen } from "./review/ReviewScreen";
import { pickQueue } from "./record/pick";
import { addResult, loadRecord, saveRecord } from "./record/record";
import { WeakSpots } from "./record/WeakSpots";
import { buildReport } from "./report/report";
import { SessionReport } from "./report/SessionReport";
import { fixOptions, scoreScenario, type FixAnswer } from "./scoring/score";
import type { ScenarioLoadResult } from "./scenarios/loader";
import { toReviewerView, type Scenario } from "./scenarios/schema";
import {
  newSession,
  readSession,
  writeSession,
  type Review,
  type Session,
} from "./session/session";

interface Props {
  /** null while loading. */
  loaded: ScenarioLoadResult | null;
}

/** Runs one session: a queue of scenario ids, one review each, saved after every step. */
export function Trainer({ loaded }: Props) {
  const [session, setSession] = useState<Session | null>(() => readSession());
  // Loaded once per visit; the load result decides whether saving is allowed (see record.ts).
  const [loadedRecord] = useState(() => loadRecord());
  const [record, setRecord] = useState(loadedRecord.record);
  useEffect(() => writeSession(session), [session]);

  const byId = useMemo(
    () => new Map((loaded?.scenarios ?? []).map((s) => [s.id, s] as const)),
    [loaded],
  );

  if (loaded === null) {
    return (
      <section className="panel" aria-busy="true">
        <p role="status">Loading scenarios…</p>
      </section>
    );
  }

  const errors =
    loaded.errors.length > 0 ? (
      <details className="small panel">
        <summary>
          {loaded.errors.length} scenario file{loaded.errors.length === 1 ? "" : "s"} skipped
        </summary>
        <ul className="load-errors">
          {loaded.errors.map((e) => (
            <li key={e.file}>
              <code>{e.file}</code>: {e.message}
            </li>
          ))}
        </ul>
      </details>
    ) : null;

  if (loaded.scenarios.length === 0) {
    return (
      <>
        <section className="panel">
          <h2 className="panel-title">No scenarios yet</h2>
          <p role="status">0 scenarios loaded. Add a file to public/scenarios/ and its index.</p>
        </section>
        {errors}
      </>
    );
  }

  const start = () => setSession(newSession(pickQueue(loaded.scenarios, record)));

  if (session === null) {
    return (
      <>
        <section className="panel">
          <h2 className="panel-title">Ready to review</h2>
          <p role="status">
            {loaded.scenarios.length} scenario{loaded.scenarios.length === 1 ? "" : "s"} loaded.
          </p>
          <button type="button" className="btn btn-primary" onClick={start}>
            Start a session
          </button>
        </section>
        <WeakSpots loaded={loadedRecord} record={record} />
        {errors}
      </>
    );
  }

  // The finished session stays in sessionStorage, so the report survives a refresh.
  if (session.index >= session.ids.length) {
    return (
      <>
        <SessionReport report={buildReport(session, byId)} onRestart={start} />
        <WeakSpots loaded={loadedRecord} record={record} />
        {errors}
      </>
    );
  }

  const id = session.ids[session.index] ?? "";
  const scenario: Scenario | undefined = byId.get(id);
  const review = session.reviews[id];
  const result = session.results?.[id];
  const last = session.index === session.ids.length - 1;

  // The step is derived from what is saved, so a refresh lands on the same step.
  const next = () => setSession((s) => s && { ...s, index: s.index + 1 });
  const saveReview = (r: Review) =>
    setSession((s) => s && { ...s, reviews: { ...s.reviews, [id]: r } });
  const saveAnswer = (explanation: string, fix: FixAnswer) => {
    if (!scenario || !review) return;
    const scored = scoreScenario(scenario, review, explanation, fix);
    const nextRecord = addResult(record, scenario.id, scenario.category, scored);
    setRecord(nextRecord);
    saveRecord(loadedRecord, nextRecord);
    setSession(
      (s) =>
        s && {
          ...s,
          answers: { ...s.answers, [id]: { explanation, fix } },
          results: { ...s.results, [id]: scored },
        },
    );
  };

  let step: ReactNode;
  if (!scenario) {
    step = (
      <section className="panel" role="alert">
        <h2 className="panel-title">Scenario unavailable</h2>
        <p>
          <code>{id}</code> is no longer in the scenario set or failed validation.
        </p>
        <button type="button" className="btn" onClick={next}>
          Skip it
        </button>
      </section>
    );
  } else if (!review) {
    step = <ReviewScreen key={id} scenario={toReviewerView(scenario)} onSubmit={saveReview} />;
  } else if (!result) {
    step = (
      <ExplainStep
        key={id}
        decision={review.decision}
        options={fixOptions(scenario)}
        onSubmit={saveAnswer}
      />
    );
  } else {
    step = <Feedback scenario={scenario} result={result} reveal onNext={next} last={last} />;
  }

  return (
    <>
      <div className="session-bar">
        <p className="small muted" role="status">
          Scenario {session.index + 1} of {session.ids.length}
        </p>
        <button
          type="button"
          className="btn"
          onClick={() => setSession((s) => s && { ...s, index: s.ids.length })}
        >
          End session
        </button>
      </div>
      {step}
      {errors}
    </>
  );
}
