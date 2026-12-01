import type { Scenario } from "../scenarios/schema";
import type { Session } from "../session/session";

/**
 * Session report (CRT-06): exceptions only, like a trainee report. Anything that went right is
 * only counted in the summary; every listed line is a miss or a learning point.
 */
export interface ReportItem {
  id: string;
  title: string;
  category: string;
  points: string[];
}
export interface Report {
  scored: number;
  unanswered: number;
  points: number;
  max: number;
  rightDecisions: number;
  items: ReportItem[];
}

export function buildReport(session: Session, byId: ReadonlyMap<string, Scenario>): Report {
  const results = session.results ?? {};
  const report: Report = {
    scored: 0,
    unanswered: 0,
    points: 0,
    max: 0,
    rightDecisions: 0,
    items: [],
  };
  for (const id of session.ids) {
    const r = results[id];
    const s = byId.get(id);
    if (!r || !s) {
      report.unanswered++;
      continue;
    }
    report.scored++;
    report.points += r.points;
    report.max += r.max;
    if (r.decisionCorrect) report.rightDecisions++;

    const points: string[] = [];
    if (!r.decisionCorrect) {
      points.push(
        r.expected === "reject"
          ? "Missed bug: you approved a change with a planted fault."
          : "Rejected a clean change: there was nothing wrong with it.",
      );
    }
    const verdict = s.answer.review;
    if (verdict.verdict === "faulty") {
      for (const f of verdict.faults) {
        const label = `${f.file}#${f.lines.start}-${f.lines.end}`;
        if (r.missedFaults.includes(label)) {
          points.push(`Missed lines ${f.lines.start}–${f.lines.end} in ${f.file}: ${f.summary}`);
        }
      }
    }
    if (r.extraLines.length > 0) {
      points.push(
        `Marked lines with no fault: ${r.extraLines.map((k) => k.replace("#", " line ")).join(", ")}.`,
      );
    }
    if (!r.explanationOk) {
      points.push(`Weak explanation. Key points: ${s.answer.explanationHints.join("; ")}.`);
    }
    if (r.fixOk === false) {
      const right =
        verdict.verdict === "clean" ? "no fix needed" : (s.answer.fix?.description ?? "");
      points.push(`Wrong fix. The right one: ${right}`);
    }
    if (points.length > 0) report.items.push({ id, title: s.title, category: s.category, points });
  }
  return report;
}
