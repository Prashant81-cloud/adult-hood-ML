import {
  SAFETY_REPORT_STATUS_LABELS,
  SERVICE_STATUS_LABELS,
  VOLUNTEER_APPROVAL_LABELS,
  VOLUNTEER_AVAILABILITY_LABELS,
  type SafetyReportStatus,
  type ServiceStatus,
  type VolunteerApprovalStatus,
  type VolunteerAvailabilityStatus,
} from "@adulthood/shared";
import { cn } from "@/lib/utils";

const SERVICE_STYLES: Record<ServiceStatus, string> = {
  requested: "border-sky-200 bg-sky-50 text-sky-900",
  assigned: "border-indigo-200 bg-indigo-50 text-indigo-900",
  accepted: "border-teal-200 bg-teal-50 text-teal-900",
  in_progress: "border-purple-200 bg-purple-50 text-purple-900",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-900",
  cancelled: "border-zinc-300 bg-zinc-100 text-zinc-700",
};

const APPROVAL_STYLES: Record<VolunteerApprovalStatus, string> = {
  pending: "border-amber-200 bg-amber-50 text-amber-900",
  approved: "border-emerald-200 bg-emerald-50 text-emerald-900",
  rejected: "border-red-200 bg-red-50 text-red-900",
  suspended: "border-red-300 bg-red-100 text-red-950",
};

const AVAILABILITY_STYLES: Record<VolunteerAvailabilityStatus, string> = {
  available: "border-emerald-200 bg-emerald-50 text-emerald-900",
  busy: "border-amber-200 bg-amber-50 text-amber-900",
  unavailable: "border-zinc-300 bg-zinc-100 text-zinc-700",
};

const REPORT_STYLES: Record<SafetyReportStatus, string> = {
  submitted: "border-red-200 bg-red-50 text-red-900",
  under_investigation: "border-amber-200 bg-amber-50 text-amber-900",
  action_taken: "border-indigo-200 bg-indigo-50 text-indigo-900",
  resolved: "border-emerald-200 bg-emerald-50 text-emerald-900",
  closed: "border-zinc-300 bg-zinc-100 text-zinc-800",
};

export function ServiceStatusBadge({ status }: { status: ServiceStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        SERVICE_STYLES[status]
      )}
    >
      {SERVICE_STATUS_LABELS[status]}
    </span>
  );
}

export function VolunteerApprovalBadge({
  status,
}: {
  status: VolunteerApprovalStatus;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        APPROVAL_STYLES[status]
      )}
    >
      {VOLUNTEER_APPROVAL_LABELS[status]}
    </span>
  );
}

export function VolunteerAvailabilityBadge({
  status,
}: {
  status: VolunteerAvailabilityStatus;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        AVAILABILITY_STYLES[status]
      )}
    >
      {VOLUNTEER_AVAILABILITY_LABELS[status]}
    </span>
  );
}

export function SafetyReportStatusBadge({
  status,
}: {
  status: SafetyReportStatus;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        REPORT_STYLES[status]
      )}
    >
      {SAFETY_REPORT_STATUS_LABELS[status]}
    </span>
  );
}
