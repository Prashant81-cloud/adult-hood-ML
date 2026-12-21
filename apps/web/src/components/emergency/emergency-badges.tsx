import {
  EMERGENCY_STATUS_LABELS,
  type EmergencyStatus,
} from "@adulthood/shared";
import { cn } from "@/lib/utils";

const EMERGENCY_STATUS_STYLES: Record<EmergencyStatus, string> = {
  triggered: "border-red-300 bg-red-100 text-red-950",
  acknowledged: "border-amber-200 bg-amber-50 text-amber-900",
  assigned: "border-indigo-200 bg-indigo-50 text-indigo-900",
  accepted: "border-teal-200 bg-teal-50 text-teal-900",
  responding: "border-purple-200 bg-purple-50 text-purple-900",
  assistance_provided: "border-sky-200 bg-sky-50 text-sky-900",
  resolved: "border-emerald-200 bg-emerald-50 text-emerald-900",
  cancelled: "border-zinc-300 bg-zinc-100 text-zinc-700",
};

export function EmergencyStatusBadge({ status }: { status: EmergencyStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        EMERGENCY_STATUS_STYLES[status]
      )}
    >
      {EMERGENCY_STATUS_LABELS[status]}
    </span>
  );
}
