import {
  ROLE_LABELS,
  WELLNESS_ESCALATION_STATUS_LABELS,
  type WellnessEscalationHistoryEntry,
  type WellnessEscalationStatus,
} from "@adulthood/shared";
import { cn } from "@/lib/utils";
import { formatGrievanceDate } from "@/components/grievances/grievance-badges";

export type OverallWellnessStatus =
  | "checked_in"
  | "pending"
  | "missed"
  | "escalated"
  | "attention_needed";

const OVERALL_LABELS: Record<OverallWellnessStatus, string> = {
  checked_in: "Checked In Today",
  pending: "Check-In Pending",
  missed: "Missed Check-In",
  escalated: "Escalated for Follow-Up",
  attention_needed: "Needs Attention",
};

const OVERALL_STYLES: Record<OverallWellnessStatus, string> = {
  checked_in: "border-emerald-200 bg-emerald-50 text-emerald-900",
  pending: "border-zinc-200 bg-zinc-50 text-zinc-800",
  missed: "border-amber-200 bg-amber-50 text-amber-900",
  escalated: "border-orange-300 bg-orange-100 text-orange-950",
  attention_needed: "border-amber-300 bg-amber-100 text-amber-950",
};

const ESCALATION_STATUS_STYLES: Record<WellnessEscalationStatus, string> = {
  open: "border-orange-300 bg-orange-100 text-orange-950",
  acknowledged: "border-amber-200 bg-amber-50 text-amber-900",
  assigned: "border-indigo-200 bg-indigo-50 text-indigo-900",
  in_progress: "border-purple-200 bg-purple-50 text-purple-900",
  resolved: "border-emerald-200 bg-emerald-50 text-emerald-900",
};

export function WellnessOverallStatusBadge({
  status,
}: {
  status: OverallWellnessStatus;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        OVERALL_STYLES[status]
      )}
    >
      {OVERALL_LABELS[status]}
    </span>
  );
}

export function WellnessEscalationStatusBadge({
  status,
}: {
  status: WellnessEscalationStatus;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        ESCALATION_STATUS_STYLES[status]
      )}
    >
      {WELLNESS_ESCALATION_STATUS_LABELS[status]}
    </span>
  );
}

export function WellnessEscalationHistoryList({
  history,
}: {
  history: WellnessEscalationHistoryEntry[];
}) {
  return (
    <ol className="relative ml-2 space-y-4 border-l-2 border-border pl-5">
      {history.map((entry, idx) => (
        <li
          key={`${entry.status}-${entry.changedAt}-${idx}`}
          className="relative"
        >
          <span
            aria-hidden="true"
            className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-amber-600 bg-card"
          />
          <div className="flex flex-wrap items-center gap-2">
            <WellnessEscalationStatusBadge status={entry.status} />
            <span className="text-xs text-muted-foreground">
              {formatGrievanceDate(entry.changedAt)}
            </span>
          </div>
          <p className="mt-1 text-sm text-foreground">{entry.note}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {entry.changedBy.name} ({ROLE_LABELS[entry.changedBy.role]})
          </p>
        </li>
      ))}
    </ol>
  );
}
