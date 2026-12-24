import { computeRecordStats } from "../lib/recordStats";
import { weakSpots, type WeakSpotRecord } from "./record";

/** Escapes pipes and flattens newlines so a category name cannot break a Markdown table row. */
export function escapeMarkdownCell(value: string): string {
  return value
    .replace(/\r?\n+/g, " ")
    .replace(/\|/g, "\\|")
    .trim();
}

/**
 * Pure Markdown serializer for the weak-spot accuracy table, in the same order as the table on
 * screen (weakest by points first). Summary numbers come from computeRecordStats.
 */
export function weakSpotsToMarkdown(record: WeakSpotRecord): string {
  const spots = weakSpots(record);
  if (spots.length === 0) {
    return "# Weak spots\n\n_No history yet._\n";
  }

  const stats = computeRecordStats(record);
  const lines: string[] = ["# Weak spots", ""];
  lines.push(`- **Total reviews:** ${stats.totalReviews}`);
  if (stats.overallAccuracy !== null) {
    lines.push(`- **Overall accuracy:** ${stats.overallAccuracy}%`);
  }
  if (stats.weakestCategory) {
    lines.push(
      `- **Weakest category:** ${escapeMarkdownCell(stats.weakestCategory.category)} (${stats.weakestCategory.accuracy}%)`,
    );
  }
  lines.push("", "| Category | Answered well | Accuracy | Points |", "| --- | --- | --- | --- |");
  for (const { category, stat } of spots) {
    const accuracy = Math.round((stat.correct / stat.attempts) * 100);
    const points = Math.round((stat.points / (stat.max || 1)) * 100);
    lines.push(
      `| ${escapeMarkdownCell(category)} | ${stat.correct} of ${stat.attempts} | ${accuracy}% | ${points}% |`,
    );
  }
  return lines.join("\n") + "\n";
}

/** CRT-26: file name of the downloaded weak-spots Markdown. */
export const WEAK_SPOTS_MARKDOWN_FILENAME = "weak-spots.md";

/** CRT-26: saves the same Markdown that Copy as Markdown copies, as weak-spots.md. */
export function downloadWeakSpotsMarkdown(record: WeakSpotRecord): void {
  const blob = new Blob([weakSpotsToMarkdown(record)], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = WEAK_SPOTS_MARKDOWN_FILENAME;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Copies the weak-spot Markdown to the clipboard. Resolves false when unavailable or denied. */
export async function copyWeakSpotsMarkdown(record: WeakSpotRecord): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return false;
  try {
    await navigator.clipboard.writeText(weakSpotsToMarkdown(record));
    return true;
  } catch {
    return false;
  }
}
