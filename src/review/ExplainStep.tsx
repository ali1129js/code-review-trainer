import { useId, useState } from "react";
import type { FixAnswer } from "../scoring/score";

interface Props {
  decision: "approve" | "reject";
  /** The pick list; empty means "write your own" is the only way (Fix level, CRT-09). */
  options: string[];
  onSubmit: (explanation: string, fix: FixAnswer) => void;
}

const WRITE = "__write__";

/** After the decision: one sentence on why, then pick a fix from a short list or write one. */
export function ExplainStep({ decision, options, onSubmit }: Props) {
  const [explanation, setExplanation] = useState("");
  const [choice, setChoice] = useState<string>(options.length === 0 ? WRITE : "");
  const [written, setWritten] = useState("");
  const id = useId();

  const fix: FixAnswer | null =
    choice === WRITE
      ? written.trim()
        ? { kind: "write", text: written.trim() }
        : null
      : choice
        ? { kind: "pick", text: choice }
        : null;
  const ready = explanation.trim().length > 0 && fix !== null;

  return (
    <section className="panel" aria-labelledby={`${id}-t`}>
      <h2 id={`${id}-t`} className="panel-title">
        Explain and fix
      </h2>
      <p className="muted">You chose to {decision}. Say why in one sentence.</p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && fix) onSubmit(explanation.trim(), fix);
        }}
      >
        <label htmlFor={`${id}-why`}>Why?</label>
        <textarea
          id={`${id}-why`}
          rows={2}
          value={explanation}
          onChange={(e) => setExplanation(e.target.value)}
        />
        <fieldset>
          <legend>Fix</legend>
          {options.map((o) => (
            <label key={o} className="choice">
              <input
                type="radio"
                name={`${id}-fix`}
                checked={choice === o}
                onChange={() => setChoice(o)}
              />
              {o}
            </label>
          ))}
          {options.length > 0 && (
            <label className="choice">
              <input
                type="radio"
                name={`${id}-fix`}
                checked={choice === WRITE}
                onChange={() => setChoice(WRITE)}
              />
              Write my own fix
            </label>
          )}
          {choice === WRITE && (
            <>
              <label htmlFor={`${id}-own`}>Your fix</label>
              <textarea
                id={`${id}-own`}
                rows={2}
                value={written}
                onChange={(e) => setWritten(e.target.value)}
              />
            </>
          )}
        </fieldset>
        <div>
          <button type="submit" className="btn btn-primary" disabled={!ready}>
            Score it
          </button>
        </div>
      </form>
    </section>
  );
}
