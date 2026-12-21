import * as React from "react";
import {
  GRIEVANCE_CATEGORY_LABELS,
  type Grievance,
} from "@adulthood/shared";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  formatGrievanceDate,
  GrievancePriorityBadge,
  GrievanceStatusBadge,
} from "./grievance-badges";
import { GrievanceTimeline } from "./grievance-timeline";

export function GrievanceDetailCard({
  grievance,
  actions,
}: {
  grievance: Grievance;
  actions?: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-md bg-secondary px-2.5 py-1 font-mono text-xs font-semibold text-foreground">
            {grievance.trackingId}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <GrievancePriorityBadge priority={grievance.priority} />
            <GrievanceStatusBadge status={grievance.status} />
          </div>
        </div>
        <div>
          <CardTitle className="text-xl">{grievance.title}</CardTitle>
          <CardDescription className="mt-1">
            {GRIEVANCE_CATEGORY_LABELS[grievance.category]} &middot; Submitted{" "}
            {formatGrievanceDate(grievance.createdAt)}
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-foreground">Description</h3>
          <p className="whitespace-pre-wrap rounded-lg border border-border bg-secondary/30 p-3.5 text-sm leading-relaxed text-foreground">
            {grievance.description}
          </p>
        </div>

        <dl className="grid gap-3 rounded-lg border border-border p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">Submitted By</dt>
            <dd className="mt-0.5 font-medium">
              {grievance.senior.name} ({grievance.senior.email})
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Location</dt>
            <dd className="mt-0.5 font-medium">
              {grievance.location || "Not specified"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Assigned Personnel</dt>
            <dd className="mt-0.5 font-medium">
              {grievance.assignedPersonnel
                ? `${grievance.assignedPersonnel.name} (${grievance.assignedPersonnel.email})`
                : "Not currently assigned"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Last Updated</dt>
            <dd className="mt-0.5 font-medium">
              {formatGrievanceDate(grievance.updatedAt)}
            </dd>
          </div>
        </dl>

        {grievance.resolutionSummary ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-sm">
            <p className="font-semibold text-emerald-950">Resolution Summary</p>
            <p className="mt-1 whitespace-pre-wrap text-emerald-900">
              {grievance.resolutionSummary}
            </p>
          </div>
        ) : null}

        {actions ? (
          <div className="border-t border-border pt-5">{actions}</div>
        ) : null}

        <div className="border-t border-border pt-5">
          <h3 className="mb-4 text-sm font-semibold text-foreground">
            Tracking Timeline
          </h3>
          <GrievanceTimeline history={grievance.statusHistory} />
        </div>
      </CardContent>
    </Card>
  );
}
