import * as React from "react";
import {
  EMERGENCY_TYPE_LABELS,
  ROLE_LABELS,
  type Emergency,
} from "@adulthood/shared";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatGrievanceDate } from "@/components/grievances/grievance-badges";
import { EmergencyMap } from "@/components/maps/emergency-map";
import { EmergencyStatusBadge } from "./emergency-badges";

export function EmergencyDetailCard({
  emergency,
  actions,
}: {
  emergency: Emergency;
  actions?: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-md bg-red-50 px-2.5 py-1 font-mono text-xs font-semibold text-red-900">
            {emergency.alertCode}
          </span>
          <EmergencyStatusBadge status={emergency.status} />
        </div>
        <div>
          <CardTitle className="text-xl">
            {EMERGENCY_TYPE_LABELS[emergency.emergencyType]}
          </CardTitle>
          <CardDescription className="mt-1">
            Triggered {formatGrievanceDate(emergency.createdAt)} by{" "}
            {emergency.senior.name}
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {emergency.description ? (
          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold">Senior Note</h3>
            <p className="whitespace-pre-wrap rounded-lg border border-border bg-secondary/30 p-3.5 text-sm">
              {emergency.description}
            </p>
          </div>
        ) : null}

        <dl className="grid gap-3 rounded-lg border border-border p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">Senior Citizen</dt>
            <dd className="mt-0.5 font-medium">
              {emergency.senior.name} ({emergency.senior.email})
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Assigned Responder</dt>
            <dd className="mt-0.5 font-medium">
              {emergency.assignedPersonnel
                ? `${emergency.assignedPersonnel.name} (${emergency.assignedPersonnel.email})`
                : "Not assigned yet"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Location Source</dt>
            <dd className="mt-0.5 font-medium capitalize">
              {emergency.location.locationSource}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Last Updated</dt>
            <dd className="mt-0.5 font-medium">
              {formatGrievanceDate(emergency.updatedAt)}
            </dd>
          </div>
        </dl>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Location Map (OpenStreetMap)</h3>
          <EmergencyMap
            location={emergency.location}
            label={`${emergency.alertCode} (${emergency.senior.name})`}
          />
        </div>

        {emergency.resolutionNote ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-sm">
            <p className="font-semibold text-emerald-950">Resolution Note</p>
            <p className="mt-1 whitespace-pre-wrap text-emerald-900">
              {emergency.resolutionNote}
            </p>
          </div>
        ) : null}

        {actions ? (
          <div className="border-t border-border pt-5">{actions}</div>
        ) : null}

        <div className="border-t border-border pt-5">
          <h3 className="mb-4 text-sm font-semibold">Emergency Timeline</h3>
          <ol className="relative ml-2 space-y-4 border-l-2 border-border pl-5">
            {emergency.statusHistory.map((entry, idx) => (
              <li
                key={`${entry.status}-${entry.changedAt}-${idx}`}
                className="relative"
              >
                <span
                  aria-hidden="true"
                  className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-destructive bg-card"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <EmergencyStatusBadge status={entry.status} />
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
        </div>
      </CardContent>
    </Card>
  );
}
