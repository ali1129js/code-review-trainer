import { useEffect, useMemo, useState } from "react";
import { ReviewScreen } from "./review/ReviewScreen";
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

  const start = () => setSession(newSession(loaded.scenarios.map((s) => s.id)));

  if (session === null || session.index >= session.ids.length) {
    const reviewed = session ? Object.keys(session.reviews).length : 0;
    return (
      <>
        <section className="panel">
          <h2 className="panel-title">{session ? "Session complete" : "Ready to review"}</h2>
          <p role="status">
            {session
              ? `${reviewed} review${reviewed === 1 ? "" : "s"} kept for scoring.`
              : `${loaded.scenarios.length} scenario${loaded.scenarios.length === 1 ? "" : "s"} loaded.`}
          </p>
          <button type="button" className="btn btn-primary" onClick={start}>
            {session ? "Start a new session" : "Start a session"}
          </button>
        </section>
        {errors}
      </>
    );
  }

  const id = session.ids[session.index] ?? "";
  const scenario: Scenario | undefined = byId.get(id);
  const advance = (review?: Review) =>
    setSession(
      (s) =>
        s && {
          ...s,
          index: s.index + 1,
          reviews: review ? { ...s.reviews, [id]: review } : s.reviews,
        },
    );

  return (
    <>
      <p className="small muted" role="status">
        Scenario {session.index + 1} of {session.ids.length}
      </p>
      {scenario ? (
        <ReviewScreen
          key={id}
          scenario={toReviewerView(scenario)}
          initial={session.reviews[id]}
          onSubmit={advance}
        />
      ) : (
        <section className="panel" role="alert">
          <h2 className="panel-title">Scenario unavailable</h2>
          <p>
            <code>{id}</code> is no longer in the scenario set or failed validation.
          </p>
          <button type="button" className="btn" onClick={() => advance()}>
            Skip it
          </button>
        </section>
      )}
      {errors}
    </>
  );
}
