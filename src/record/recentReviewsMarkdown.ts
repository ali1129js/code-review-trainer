import { reviewDay, type RecentReview } from "./record";

export interface RecentReviewMarkdownEntry extends RecentReview {
  /** Scenario title; the id is used when the title is unknown. */
  title: string;
}

/** Keeps a free-text value on one Markdown line. */
function oneLine(value: string): string {
  return value
    .replace(/\r?\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * CRT-28: pure Markdown list of the Recent reviews entries currently shown, newest first:
 * a "Recent reviews" heading, then one item per entry with scenario title, category, day and
 * "Answered well" or "Needs practice". An empty list gives the heading and a short note.
 */
export function recentReviewsToMarkdown(entries: readonly RecentReviewMarkdownEntry[]): string {
  const lines: string[] = ["# Recent reviews", ""];
  if (entries.length === 0) {
    lines.push("_No recent reviews to show._");
  } else {
    for (const entry of entries) {
      const result = entry.ok ? "Answered well" : "Needs practice";
      lines.push(
        `- ${oneLine(entry.title)} (${oneLine(entry.category)}), ${reviewDay(entry.at)}, ${result}`,
      );
    }
  }
  return `${lines.join("\n")}\n`;
}

/** CRT-28: copies text to the clipboard. Resolves false when unavailable or denied. */
export async function copyRecentReviewsText(text: string): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
