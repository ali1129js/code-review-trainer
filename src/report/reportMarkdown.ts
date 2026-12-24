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

/** File name for the downloaded session report, e.g. code-review-session-2026-12-24.md. */
export function reportMarkdownFilename(now: Date = new Date()): string {
  return `code-review-session-${now.toISOString().slice(0, 10)}.md`;
}

/** CRT-25: trigger a UTF-8 .md file download of the session report (same text as Copy as Markdown). */
export function downloadReportMarkdown(
  report: Report,
  extra?: string,
  now: Date = new Date(),
): void {
  const md = formatReportMarkdown(report, extra);
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = reportMarkdownFilename(now);
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
