import { ROLE_LABELS, type GrievanceHistoryEntry } from "@adulthood/shared";
import {
  formatGrievanceDate,
  GrievanceStatusBadge,
} from "./grievance-badges";

export function GrievanceTimeline({
  history,
}: {
  history: GrievanceHistoryEntry[];
}) {
  if (history.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No status updates recorded yet.
      </p>
    );
  }

  return (
    <ol className="relative ml-2 space-y-5 border-l-2 border-border pl-5">
      {history.map((entry, idx) => (
        <li key={`${entry.status}-${entry.changedAt}-${idx}`} className="relative">
          <span
            aria-hidden="true"
            className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-primary bg-card"
          />
          <div className="flex flex-wrap items-center gap-2">
            <GrievanceStatusBadge status={entry.status} />
            <span className="text-xs text-muted-foreground">
              {formatGrievanceDate(entry.changedAt)}
            </span>
          </div>
          <p className="mt-1.5 text-sm text-foreground">{entry.note}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Updated by {entry.changedBy.name} ({ROLE_LABELS[entry.changedBy.role]})
          </p>
        </li>
      ))}
    </ol>
  );
}
