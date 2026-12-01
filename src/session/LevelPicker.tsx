import { LEVEL_IDS, LEVEL_LABELS, type Level } from "./levels";

interface Props {
  value: Level;
  onChange: (level: Level) => void;
}

const NOTES: Readonly<Record<Level, string>> = {
  read: "category and a clean/bug hint, answers after each",
  find: "category only, answers after each",
  fix: "no hints, write the fix, answers in the report",
  interview: "like Fix, with a 10 minute timer",
};

/** Native radio buttons: arrow keys, labels and screen readers work without extra code. */
export function LevelPicker({ value, onChange }: Props) {
  return (
    <fieldset className="levels">
      <legend>Level</legend>
      {LEVEL_IDS.map((l) => (
        <label key={l} className="choice">
          <input
            type="radio"
            name="level"
            value={l}
            checked={value === l}
            onChange={() => onChange(l)}
          />
          <span>
            <strong>{LEVEL_LABELS[l]}</strong> <span className="muted small">({NOTES[l]})</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
