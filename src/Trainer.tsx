import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useStepFocus } from "./hooks/useStepFocus";
import { useStoredState } from "./hooks/useStoredState";
import { resolveTrainerShortcut } from "./lib/shortcuts";
import { KEYS } from "./lib/storage";
import { modeForLevel, resolveLevelFromUrl, syncUrlState } from "./lib/urlState";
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
import { LevelPicker } from "./session/LevelPicker";
import { LEVEL_RULES, helpText, levelSchema } from "./session/levels";
import { Timer } from "./session/Timer";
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
  const [initialUrlLevel] = useState(() =>
    typeof window === "undefined" ? null : resolveLevelFromUrl(window.location.search),
  );
  const [level, setLevel] = useStoredState(KEYS.level, levelSchema, initialUrlLevel ?? "find");
  useEffect(() => {
    if (initialUrlLevel) {
      setLevel(initialUrlLevel);
    }
  }, [initialUrlLevel, setLevel]);
  useEffect(() => {
    syncUrlState({ level, mode: modeForLevel(level) });
  }, [level]);
  // Stable, because the timer's effect depends on it.
  const expire = useCallback(
    () => setSession((s) => s && { ...s, index: s.ids.length, timedOut: true }),
    [],
  );
  useEffect(() => writeSession(session), [session]);
  const stepRef = useStepFocus(stepKey(session));
  const currentId =
    session && session.index < session.ids.length ? session.ids[session.index] : undefined;
  const canAdvanceWithKey = Boolean(
    session && currentId && session.reviews[currentId] && session.results?.[currentId],
  );
  useEffect(() => {
    if (!canAdvanceWithKey) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const dialogOpen = document.querySelector('[role="dialog"]') !== null;
      const action = resolveTrainerShortcut(event, {
        helpOpen: dialogOpen,
        canNext: canAdvanceWithKey,
      });
      if (action === "next") {
        event.preventDefault();
        setSession(
          (s) =>
            s &&
            (s.index + 1 >= s.ids.length
              ? { ...s, index: s.ids.length }
              : { ...s, index: s.index + 1 }),
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canAdvanceWithKey]);

  const byId = useMemo(
    () => new Map((loaded?.scenarios ?? []).map((s) => [s.id, s] as const)),
    [loaded],
  );
  const scenarioTitles = useMemo(
    () => new Map([...byId].map(([id, scenario]) => [id, scenario.title] as const)),
    [byId],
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

  const start = () =>
    setSession(newSession(pickQueue(loaded.scenarios, record), new Date(), level));

  if (session === null) {
    return (
      <>
        <div ref={stepRef} className="step">
          <section className="panel">
            <h2 className="panel-title">Ready to review</h2>
            <p role="status">
              {loaded.scenarios.length} scenario{loaded.scenarios.length === 1 ? "" : "s"} loaded.
            </p>
            <LevelPicker value={level} onChange={setLevel} />
            <button type="button" className="btn btn-primary" onClick={start}>
              Start a session
            </button>
          </section>
        </div>
        <WeakSpots
          loaded={loadedRecord}
          record={record}
          onImport={setRecord}
          scenarioTitles={scenarioTitles}
        />
        {errors}
      </>
    );
  }

  // The finished session stays in sessionStorage, so the report survives a refresh.
  if (session.index >= session.ids.length) {
    return (
      <>
        <div ref={stepRef} className="step">
          <SessionReport
            report={buildReport(session, byId)}
            onRestart={() => setSession(null)}
            extra={interviewNote(session)}
          />
        </div>
        <WeakSpots
          loaded={loadedRecord}
          record={record}
          onImport={setRecord}
          scenarioTitles={scenarioTitles}
        />
        {errors}
      </>
    );
  }

  const id = session.ids[session.index] ?? "";
  const scenario: Scenario | undefined = byId.get(id);
  const review = session.reviews[id];
  const result = session.results?.[id];
  const last = session.index === session.ids.length - 1;
  // Rules come from the session, so changing the picker mid-session changes nothing.
  const rules = LEVEL_RULES[session.level ?? "find"];
  const finish = (s: Session): Session => ({
    ...s,
    index: s.ids.length,
    ...(s.deadline ? { timedOut: false } : {}),
  });

  // The step is derived from what is saved, so a refresh lands on the same step.
  const next = () =>
    setSession(
      (s) => s && (s.index + 1 >= s.ids.length ? finish(s) : { ...s, index: s.index + 1 }),
    );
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

  const hint = scenario ? helpText(session.level ?? "find", scenario) : null;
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
    step = (
      <ReviewScreen
        key={id}
        scenario={toReviewerView(scenario)}
        help={hint && <p className="hint">{hint}</p>}
        onSubmit={saveReview}
      />
    );
  } else if (!result) {
    step = (
      <ExplainStep
        key={id}
        decision={review.decision}
        options={rules.fixPickList ? fixOptions(scenario) : []}
        onSubmit={saveAnswer}
      />
    );
  } else {
    step = (
      <Feedback
        scenario={scenario}
        result={result}
        reveal={rules.revealAfterEach}
        onNext={next}
        last={last}
      />
    );
  }

  return (
    <>
      <div className="session-bar">
        <p className="small muted" role="status">
          Scenario {session.index + 1} of {session.ids.length}
        </p>
        <button type="button" className="btn" onClick={() => setSession((s) => s && finish(s))}>
          End session
        </button>
        {session.deadline && <Timer deadline={session.deadline} onExpire={expire} />}
      </div>
      <div ref={stepRef} className="step">
        {step}
      </div>
      {errors}
    </>
  );
}

/** Identifies the visible step, so focus moves only when the step really changes. */
function stepKey(session: Session | null): string {
  if (session === null) return "start";
  if (session.index >= session.ids.length) return "report";
  const id = session.ids[session.index] ?? "";
  if (!session.reviews[id]) return `${id}:review`;
  return session.results?.[id] ? `${id}:feedback` : `${id}:explain`;
}

/** The interview line for the report: whether the work was finished in time. */
function interviewNote(session: Session): string | undefined {
  if (!session.deadline) return undefined;
  const left = session.ids.filter((id) => !session.results?.[id]).length;
  if (session.timedOut) return `Interview: time ran out with ${left} not answered.`;
  return left === 0
    ? "Interview: finished in time."
    : `Interview: ended early, ${left} not answered.`;
}
