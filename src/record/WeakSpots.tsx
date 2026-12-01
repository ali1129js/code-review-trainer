import type { LoadedRecord, WeakSpotRecord } from "./record";
import { weakSpots } from "./record";

interface Props {
  loaded: LoadedRecord;
  record: WeakSpotRecord;
}

/** Long-term view on the start screen: categories, weakest first, plus any recovery notice. */
export function WeakSpots({ loaded, record }: Props) {
  const spots = weakSpots(record);
  return (
    <section className="panel" aria-labelledby="ws-title">
      <h2 id="ws-title" className="panel-title">
        Weak spots
      </h2>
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
        <table className="spots">
          <thead>
            <tr>
              <th scope="col">Category</th>
              <th scope="col">Answered well</th>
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
                <td>{Math.round((stat.points / (stat.max || 1)) * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
