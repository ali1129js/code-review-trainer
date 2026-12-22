import type { Report } from "./report";

export function formatReportMarkdown(report: Report, extra?: string): string {
  const { scored, unanswered, points, max, rightDecisions, items } = report;
  const lines: string[] = ["# Code Review Session Report", ""];

  if (scored === 0) {
    lines.push("No scenarios were scored in this session.");
  } else {
    lines.push(
      "| Metric | Value |",
      "| --- | --- |",
      `| Points | ${points} / ${max} |`,
      `| Decisions right | ${rightDecisions} / ${scored} |`,
    );
    if (unanswered > 0) {
      lines.push(`| Unanswered | ${unanswered} |`);
    }
  }

  if (extra) {
    lines.push("", extra);
  }

  if (scored > 0 && items.length === 0) {
    lines.push("", "Clean session: nothing to follow up.");
  } else if (items.length > 0) {
    lines.push("", "## To follow up");
    for (const item of items) {
      lines.push("", `### ${item.title} (${item.category})`);
      for (const point of item.points) {
        lines.push(`- ${point}`);
      }
    }
  }

  return lines.join("\n");
}
