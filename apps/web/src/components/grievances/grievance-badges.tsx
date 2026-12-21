import {
  GRIEVANCE_PRIORITY_LABELS,
  GRIEVANCE_STATUS_LABELS,
  type GrievancePriority,
  type GrievanceStatus,
} from "@adulthood/shared";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<GrievanceStatus, string> = {
  submitted: "border-sky-200 bg-sky-50 text-sky-900",
  under_review: "border-amber-200 bg-amber-50 text-amber-900",
  assigned: "border-indigo-200 bg-indigo-50 text-indigo-900",
  accepted: "border-teal-200 bg-teal-50 text-teal-900",
  in_progress: "border-purple-200 bg-purple-50 text-purple-900",
  resolved: "border-emerald-200 bg-emerald-50 text-emerald-900",
  closed: "border-zinc-300 bg-zinc-100 text-zinc-800",
  rejected: "border-red-200 bg-red-50 text-red-900",
};

const PRIORITY_STYLES: Record<GrievancePriority, string> = {
  low: "border-zinc-200 bg-zinc-50 text-zinc-700",
  medium: "border-amber-200 bg-amber-50 text-amber-800",
  high: "border-orange-200 bg-orange-50 text-orange-900",
  urgent: "border-red-300 bg-red-100 text-red-900",
};

export function GrievanceStatusBadge({ status }: { status: GrievanceStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        STATUS_STYLES[status]
      )}
    >
      {GRIEVANCE_STATUS_LABELS[status]}
    </span>
  );
}

export function GrievancePriorityBadge({
  priority,
}: {
  priority: GrievancePriority;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        PRIORITY_STYLES[priority]
      )}
    >
      {GRIEVANCE_PRIORITY_LABELS[priority]}
    </span>
  );
}

export function formatGrievanceDate(isoString: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}
