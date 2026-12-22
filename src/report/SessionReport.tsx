import type { Report } from "./report";

interface Props {
  report: Report;
  onRestart: () => void;
  /** Extra lines from later steps (for example the interview timer, CRT-09). */
  extra?: string | undefined;
}

export function SessionReport({ report, onRestart, extra }: Props) {
  const { scored, unanswered, points, max, rightDecisions, items } = report;
  return (
    <section className="panel" aria-labelledby="report-title">
      <h2 id="report-title" className="panel-title">
        Session report
      </h2>
      {scored === 0 ? (
        <p role="status">No scenarios were scored in this session.</p>
      ) : (
        <p role="status">
          {points} of {max} points. {rightDecisions} of {scored} decisions right.
          {unanswered > 0 ? ` ${unanswered} not answered.` : ""}
        </p>
      )}
      {extra && <p>{extra}</p>}
      {scored > 0 && items.length === 0 && <p>Clean session: nothing to follow up.</p>}
      {items.length > 0 && (
        <>
          <h3>To follow up</h3>
          <ul className="report-list">
            {items.map((it) => (
              <li key={it.id}>
                <strong>{it.title}</strong> <span className="muted small">({it.category})</span>
                <ul>
                  {it.points.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="row no-print">
        <button type="button" className="btn btn-primary" onClick={onRestart}>
          Start a new session
        </button>
        <button type="button" className="btn" onClick={() => window.print()}>
          Print
        </button>
      </div>
    </section>
  );
}
