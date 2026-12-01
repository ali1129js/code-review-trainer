import type { ScenarioChange } from "../scenarios/schema";

/**
 * Turns either change form (before/after files or a unified diff) into one list of rows per file,
 * so the review screen renders a single kind of diff.
 *
 * Only rows that exist on the "after" side get a `newNo`: those are the lines a reviewer can mark,
 * and they are the same numbers the scenario's planted faults use (CRT-02).
 */
export type RowKind = "context" | "add" | "del";
export interface DiffRow {
  kind: RowKind;
  oldNo?: number;
  newNo?: number;
  text: string;
}
export interface FileDiff {
  path: string;
  rows: DiffRow[];
}

const splitLines = (s: string): string[] => (s === "" ? [] : s.replace(/\n$/, "").split("\n"));

/** Classic LCS line diff. Scenario files are tiny, so O(n*m) is fine and easy to read. */
export function diffFiles(before: string, after: string): DiffRow[] {
  const a = splitLines(before);
  const b = splitLines(after);
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      const row = lcs[i] as number[];
      row[j] =
        a[i] === b[j]
          ? (lcs[i + 1]?.[j + 1] ?? 0) + 1
          : Math.max(lcs[i + 1]?.[j] ?? 0, row[j + 1] ?? 0);
    }
  }
  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      rows.push({ kind: "context", oldNo: i + 1, newNo: j + 1, text: a[i] ?? "" });
      i++;
      j++;
    } else if (
      j < b.length &&
      (i >= a.length || (lcs[i]?.[j + 1] ?? 0) >= (lcs[i + 1]?.[j] ?? 0))
    ) {
      rows.push({ kind: "add", newNo: j + 1, text: b[j] ?? "" });
      j++;
    } else {
      rows.push({ kind: "del", oldNo: i + 1, text: a[i] ?? "" });
      i++;
    }
  }
  return rows;
}

/** Parses a unified diff. File names come from the "+++ b/..." line (or "--- a/..." for deletions). */
export function parseUnifiedDiff(diff: string): FileDiff[] {
  const files: FileDiff[] = [];
  let current: FileDiff | null = null;
  let oldNo = 0;
  let newNo = 0;
  let oldPath = "";
  for (const line of diff.replace(/\n$/, "").split("\n")) {
    if (line.startsWith("--- ")) {
      oldPath = line.slice(4).replace(/^a\//, "");
      continue;
    }
    if (line.startsWith("+++ ")) {
      const p = line.slice(4).replace(/^b\//, "");
      current = { path: p === "/dev/null" ? oldPath : p, rows: [] };
      files.push(current);
      continue;
    }
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) {
      if (!current) {
        current = { path: "change", rows: [] };
        files.push(current);
      }
      oldNo = Number(hunk[1]);
      newNo = Number(hunk[2]);
      continue;
    }
    if (!current) continue;
    if (line.startsWith("+"))
      current.rows.push({ kind: "add", newNo: newNo++, text: line.slice(1) });
    else if (line.startsWith("-"))
      current.rows.push({ kind: "del", oldNo: oldNo++, text: line.slice(1) });
    else if (line.startsWith("\\"))
      continue; // "\ No newline at end of file"
    else
      current.rows.push({ kind: "context", oldNo: oldNo++, newNo: newNo++, text: line.slice(1) });
  }
  return files;
}

export function toFileDiffs(change: ScenarioChange): FileDiff[] {
  return change.kind === "files"
    ? change.files.map((f) => ({ path: f.path, rows: diffFiles(f.before, f.after) }))
    : parseUnifiedDiff(change.diff);
}

/** Stable key for a marked line: file path plus its "after" line number. */
export const lineKey = (file: string, newNo: number): string => `${file}#${newNo}`;

export function parseLineKey(key: string): { file: string; line: number } | null {
  const at = key.lastIndexOf("#");
  const line = Number(key.slice(at + 1));
  return at > 0 && Number.isInteger(line) && line > 0 ? { file: key.slice(0, at), line } : null;
}
