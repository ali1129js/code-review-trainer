import { weakSpots, type WeakSpotRecord } from "./record";

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

/** RFC-4180 CSV cell escaping with spreadsheet formula neutralization. */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** Pure CSV serializer for weak-spot stats (ordered weakest first). */
export function weakSpotsToCsv(record: WeakSpotRecord): string {
  const header = ["Category", "Attempts", "Correct", "Misses", "Points (%)", "Last Seen"];
  const lastSeenByCategory = new Map<string, string>();
  for (const item of record.history) {
    const prev = lastSeenByCategory.get(item.category);
    if (!prev || item.at > prev) {
      lastSeenByCategory.set(item.category, item.at);
    }
  }

  const rows = weakSpots(record).map(({ category, stat }) => {
    const misses = Math.max(0, stat.attempts - stat.correct);
    const pct = Math.round((stat.points / (stat.max || 1)) * 100);
    const lastSeen = lastSeenByCategory.get(category) ?? "";
    return [
      escapeCsvCell(category),
      escapeCsvCell(stat.attempts),
      escapeCsvCell(stat.correct),
      escapeCsvCell(misses),
      escapeCsvCell(pct),
      escapeCsvCell(lastSeen),
    ].join(",");
  });

  return [header.map(escapeCsvCell).join(","), ...rows].join("\r\n");
}

/** Triggers a browser CSV download of weak-spot stats. */
export function downloadWeakSpotsCsv(record: WeakSpotRecord, filename = "weak-spots.csv"): void {
  const csv = weakSpotsToCsv(record);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
