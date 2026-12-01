import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { ReviewerScenario } from "../scenarios/schema";
import type { Decision, Review } from "../session/session";
import { lineKey, toFileDiffs } from "./diffLines";

interface Props {
  /** Only the reviewer view: the answer is stripped before it ever reaches this component. */
  scenario: ReviewerScenario;
  initial?: Review | undefined;
  /** Optional help shown above the diff (levels, CRT-09). */
  help?: ReactNode;
  onSubmit: (review: Review) => void;
}

const SIGN = { add: "+", del: "-", context: " " } as const;

/**
 * Review step: read the diff, mark suspicious lines, approve or reject.
 * Every markable line is a real toggle button, so mouse, Tab + Space/Enter and screen readers all
 * work; Arrow Up/Down jumps between line buttons so a long diff is quick to walk by keyboard.
 */
export function ReviewScreen({ scenario, initial, help, onSubmit }: Props) {
  const files = useMemo(() => toFileDiffs(scenario.prompt.change), [scenario]);
  const [marks, setMarks] = useState<ReadonlySet<string>>(() => new Set(initial?.marks ?? []));
  const [decision, setDecision] = useState<Decision | null>(initial?.decision ?? null);
  const listRef = useRef<HTMLDivElement>(null);

  const toggle = (key: string) =>
    setMarks((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const onLineKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const buttons = Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>("button.line-toggle") ?? [],
    );
    const at = buttons.indexOf(e.currentTarget);
    const next = buttons[at + (e.key === "ArrowDown" ? 1 : -1)];
    if (next) {
      e.preventDefault();
      next.focus();
    }
  };

  return (
    <section className="panel review" aria-labelledby="review-title">
      <h2 id="review-title" className="panel-title">
        {scenario.title}
      </h2>
      <p className="muted">{scenario.prompt.context}</p>
      {help}
      <p className="small muted" id="mark-help">
        Click a line, or Tab to it and press Space, to mark it as faulty. Arrow keys move between
        lines.
      </p>
      <div ref={listRef} className="diff-files">
        {files.map((f) => (
          <figure key={f.path} className="diff-file">
            <figcaption className="diff-path">
              <code>{f.path}</code>
            </figcaption>
            <div className="diff-scroll">
              <table className="diff">
                <tbody>
                  {f.rows.map((r, i) => {
                    const key = r.newNo === undefined ? null : lineKey(f.path, r.newNo);
                    const marked = key !== null && marks.has(key);
                    return (
                      <tr key={i} className={`row-${r.kind}${marked ? " is-marked" : ""}`}>
                        <td className="ln">{r.oldNo ?? ""}</td>
                        <td className="ln">
                          {key === null ? (
                            ""
                          ) : (
                            <button
                              type="button"
                              className="line-toggle"
                              aria-pressed={marked}
                              aria-describedby="mark-help"
                              aria-label={`Line ${r.newNo} of ${f.path}`}
                              onClick={() => toggle(key)}
                              onKeyDown={onLineKey}
                            >
                              {marked ? "✗" : ""}
                              {r.newNo}
                            </button>
                          )}
                        </td>
                        <td className="code">
                          <span aria-hidden="true" className="sign">
                            {SIGN[r.kind]}
                          </span>
                          <span className="sr-only">
                            {r.kind === "add" ? "added: " : r.kind === "del" ? "removed: " : ""}
                          </span>
                          {r.text}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </figure>
        ))}
      </div>

      <div className="review-actions">
        <p className="small" aria-live="polite">
          {marks.size === 0
            ? "No lines marked."
            : `${marks.size} line${marks.size === 1 ? "" : "s"} marked.`}
        </p>
        <button
          type="button"
          className="btn"
          disabled={marks.size === 0}
          onClick={() => setMarks(new Set())}
        >
          Clear marks
        </button>
        <div className="segmented" role="group" aria-label="Decision">
          {(["approve", "reject"] as const).map((d) => (
            <button
              key={d}
              type="button"
              className="segment"
              aria-pressed={decision === d}
              onClick={() => setDecision(d)}
            >
              {d === "approve" ? "Approve" : "Reject"}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={decision === null}
          onClick={() => decision && onSubmit({ decision, marks: [...marks].sort() })}
        >
          Submit review
        </button>
      </div>
    </section>
  );
}
