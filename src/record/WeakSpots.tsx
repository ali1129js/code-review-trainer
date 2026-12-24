import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { downloadRecordBackup, importRecordBackup, readFileText } from "./backup";
import { downloadWeakSpotsCsv } from "./weakSpotsCsv";
import { copyWeakSpotsMarkdown, downloadWeakSpotsMarkdown } from "./weakSpotsMarkdown";
import { copyRecentReviewsText, recentReviewsToMarkdown } from "./recentReviewsMarkdown";
import {
  onlyNeedsPractice,
  recentReviews,
  reviewDay,
  type LoadedRecord,
  type WeakSpotRecord,
} from "./record";
import { computeRecordStats } from "../lib/recordStats";
import { weakSpots } from "./record";

interface Props {
  loaded: LoadedRecord;
  record: WeakSpotRecord;
  onImport?: (record: WeakSpotRecord) => void;
  /** Scenario id to title, for the recent reviews list (CRT-24). Unknown ids show the id. */
  scenarioTitles?: ReadonlyMap<string, string>;
}

/** Long-term view on the start screen: categories, weakest first, plus backup controls. */
export function WeakSpots({ loaded, record, onImport, scenarioTitles }: Props) {
  const spots = weakSpots(record);
  const recent = recentReviews(record);
  // CRT-27: not saved, so it starts unchecked on every visit.
  const [practiceOnly, setPracticeOnly] = useState(false);
  const recentNeedsPractice = onlyNeedsPractice(recent);
  const shownRecent = practiceOnly ? recentNeedsPractice : recent;
  const stats = computeRecordStats(record);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<{ kind: "status" | "alert"; text: string } | null>(null);
  // CRT-28: "Copied" label on the Recent reviews copy button, for 2 seconds.
  const [recentCopied, setRecentCopied] = useState(false);
  const recentCopiedTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (recentCopiedTimer.current !== null) window.clearTimeout(recentCopiedTimer.current);
    },
    [],
  );

  // CRT-28: copies only the entries currently shown, so the "Only needs practice" filter applies.
  async function handleCopyRecent() {
    const markdown = recentReviewsToMarkdown(
      shownRecent.map((entry) => ({
        ...entry,
        title: scenarioTitles?.get(entry.id) ?? entry.id,
      })),
    );
    const ok = await copyRecentReviewsText(markdown);
    if (recentCopiedTimer.current !== null) {
      window.clearTimeout(recentCopiedTimer.current);
      recentCopiedTimer.current = null;
    }
    setRecentCopied(ok);
    if (ok) {
      recentCopiedTimer.current = window.setTimeout(() => {
        recentCopiedTimer.current = null;
        setRecentCopied(false);
      }, 2000);
    }
    setNotice(
      ok
        ? { kind: "status", text: "Recent reviews copied as Markdown." }
        : { kind: "alert", text: "Could not copy recent reviews." },
    );
  }

  function handleExport() {
    downloadRecordBackup(record);
    setNotice({ kind: "status", text: "Weak-spot record backup downloaded." });
  }

  function handleExportCsv() {
    downloadWeakSpotsCsv(record);
    setNotice({ kind: "status", text: "Weak-spot CSV downloaded." });
  }

  async function handleCopyMarkdown() {
    const ok = await copyWeakSpotsMarkdown(record);
    setNotice(
      ok
        ? { kind: "status", text: "Weak spots copied as Markdown." }
        : { kind: "alert", text: "Could not copy weak spots. Use Export CSV instead." },
    );
  }

  function handleDownloadMarkdown() {
    downloadWeakSpotsMarkdown(record);
    setNotice({ kind: "status", text: "Downloaded as Markdown" });
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    void readFileText(file)
      .then((raw) => {
        const outcome = importRecordBackup(loaded, raw);
        if (!outcome.ok) {
          setNotice({ kind: "alert", text: outcome.error });
          return;
        }
        onImport?.(outcome.record);
        setNotice({
          kind: "status",
          text: outcome.backupKey
            ? `Backup imported. Previous record was backed up under ${outcome.backupKey}.`
            : "Backup imported.",
        });
      })
      .catch(() => {
        setNotice({ kind: "alert", text: "Could not read the selected file." });
      });
  }

  return (
    <section className="panel" aria-labelledby="ws-title">
      <div className="panel-head">
        <h2 id="ws-title" className="panel-title">
          Weak spots
        </h2>
        <div className="actions">
          <button type="button" className="btn" onClick={handleExport}>
            Export JSON
          </button>
          <button type="button" className="btn" onClick={handleExportCsv}>
            Export CSV
          </button>
          <button type="button" className="btn" onClick={() => void handleCopyMarkdown()}>
            Copy as Markdown
          </button>
          <button
            type="button"
            className="btn"
            onClick={handleDownloadMarkdown}
            disabled={spots.length === 0}
          >
            Download .md
          </button>
          <button type="button" className="btn" onClick={() => fileInputRef.current?.click()}>
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            aria-label="Import weak-spot backup JSON"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />
        </div>
      </div>
      {notice && (
        <p role={notice.kind === "alert" ? "alert" : "status"} className="small">
          {notice.text}
        </p>
      )}
      {loaded.status === "recovered" && (
        <p role="alert">
          Your saved record could not be read. A copy was kept under <code>{loaded.backupKey}</code>{" "}
          and a new record was started.
        </p>
      )}
      {loaded.status === "read-only" && (
        <p role="alert">
          Your saved record could not be read or backed up, so it was left untouched and this visit
          will not save progress.
        </p>
      )}
      {spots.length === 0 ? (
        <p className="muted">No history yet. Finish a few scenarios to see your weak spots.</p>
      ) : (
        <>
          <dl className="record-stats" aria-label="Weak-spot summary">
            <div className="record-stat">
              <dt>Total reviews</dt>
              <dd>{stats.totalReviews}</dd>
            </div>
            <div className="record-stat">
              <dt>Overall accuracy</dt>
              <dd>{stats.overallAccuracy}%</dd>
            </div>
            {stats.weakestCategory && (
              <div className="record-stat">
                <dt>Weakest category</dt>
                <dd>
                  {stats.weakestCategory.category} ({stats.weakestCategory.accuracy}%)
                </dd>
              </div>
            )}
          </dl>
          <table className="spots">
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col">Answered well</th>
                <th scope="col">Accuracy</th>
                <th scope="col">Points</th>
              </tr>
            </thead>
            <tbody>
              {spots.map(({ category, stat }) => (
                <tr key={category}>
                  <th scope="row">{category}</th>
                  <td>
                    {stat.correct} of {stat.attempts}
                  </td>
                  <td>{Math.round((stat.correct / stat.attempts) * 100)}%</td>
                  <td>{Math.round((stat.points / (stat.max || 1)) * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {recent.length > 0 && (
        <section className="recent-reviews" aria-labelledby="recent-reviews-title">
          <div className="recent-reviews-head">
            <h3 id="recent-reviews-title" className="recent-reviews-title">
              Recent reviews
            </h3>
            <button type="button" className="btn btn-small" onClick={() => void handleCopyRecent()}>
              {recentCopied ? "Copied" : "Copy recent as Markdown"}
            </button>
          </div>
          {recentNeedsPractice.length > 0 ? (
            <label className="recent-reviews-filter">
              <input
                type="checkbox"
                checked={practiceOnly}
                onChange={(event) => setPracticeOnly(event.target.checked)}
              />{" "}
              Only needs practice
            </label>
          ) : (
            <p className="muted small">None of your recent reviews need practice.</p>
          )}
          {practiceOnly && recentNeedsPractice.length > 0 && (
            <p role="status" aria-live="polite" className="small">
              {recentNeedsPractice.length} of {recent.length} recent reviews need practice
            </p>
          )}
          <ol className="report-list recent-reviews-list">
            {shownRecent.map((entry, index) => (
              <li key={index}>
                <strong>{scenarioTitles?.get(entry.id) ?? entry.id}</strong>{" "}
                <span className="muted small">({entry.category})</span>{" "}
                <time dateTime={entry.at}>{reviewDay(entry.at)}</time>{" "}
                <span>{entry.ok ? "Answered well" : "Needs practice"}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </section>
  );
}
