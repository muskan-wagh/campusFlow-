import type { StatusHistoryEntry } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { StatusBadge } from "./status-badge";

export function ApplicationTimeline({ entries }: { entries: StatusHistoryEntry[] }) {
  if (entries.length === 0) {
    return <p className="muted">No status history is available yet.</p>;
  }

  return (
    <ol className="timeline" aria-label="Application status history">
      {entries.map((entry, index) => (
        <li key={`${entry.status}-${entry.at}-${index}`} className="timeline-item">
          <span className="timeline-marker" aria-hidden="true">
            <span />
          </span>
          <div className="timeline-content">
            <div className="timeline-head">
              <StatusBadge kind="application" status={entry.status} />
              <time dateTime={entry.at}>{formatDateTime(entry.at)}</time>
            </div>
            {entry.note ? <p>{entry.note}</p> : <p className="muted">Status updated.</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
