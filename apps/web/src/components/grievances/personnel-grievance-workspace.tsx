"use client";

import * as React from "react";
import { CheckCircle2, ClipboardList, XCircle } from "lucide-react";
import {
  GRIEVANCE_CATEGORY_LABELS,
  GRIEVANCE_STATUS_LABELS,
  type Grievance,
  type GrievanceDetailData,
  type GrievanceListData,
} from "@adulthood/shared";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  formatGrievanceDate,
  GrievancePriorityBadge,
  GrievanceStatusBadge,
} from "./grievance-badges";
import { GrievanceDetailCard } from "./grievance-detail-card";

export function PersonnelGrievanceWorkspace() {
  const [grievances, setGrievances] = React.useState<Grievance[]>([]);
  const [selectedGrievance, setSelectedGrievance] =
    React.useState<Grievance | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [responseNote, setResponseNote] = React.useState("");
  const [progressStatus, setProgressStatus] = React.useState<
    "in_progress" | "resolved"
  >("in_progress");
  const [progressNote, setProgressNote] = React.useState("");
  const [resolutionSummary, setResolutionSummary] = React.useState("");

  const refreshAssigned = React.useCallback(async () => {
    try {
      const data = await apiFetch<GrievanceListData>("/api/grievances", {
        method: "GET",
      });
      setGrievances(data.grievances);
      setError(null);
      setSelectedGrievance((prev) => {
        if (data.grievances.length === 0) return null;
        if (!prev) return data.grievances[0];
        return (
          data.grievances.find((g) => g.id === prev.id) ?? data.grievances[0]
        );
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load assigned grievances"
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    apiFetch<GrievanceListData>("/api/grievances", { method: "GET" })
      .then((data) => {
        if (!active) return;
        setGrievances(data.grievances);
        setSelectedGrievance(data.grievances[0] ?? null);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load assigned grievances"
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleAssignmentDecision = async (decision: "accept" | "reject") => {
    if (!selectedGrievance) return;
    setActionError(null);
    setActionSuccess(null);
    setIsSubmitting(true);
    try {
      const data = await apiFetch<GrievanceDetailData>(
        `/api/grievances/${selectedGrievance.id}/respond`,
        {
          method: "PATCH",
          body: JSON.stringify({
            decision,
            note: responseNote.trim() || undefined,
          }),
        }
      );

      setResponseNote("");
      if (decision === "reject") {
        // Rejected grievances are unassigned and leave the personnel queue.
        const remaining = grievances.filter(
          (g) => g.id !== selectedGrievance.id
        );
        setGrievances(remaining);
        setSelectedGrievance(remaining[0] ?? null);
        setActionSuccess(
          `Rejected assignment for ${data.grievance.trackingId}. Returned to admin queue.`
        );
      } else {
        setGrievances((prev) =>
          prev.map((g) => (g.id === data.grievance.id ? data.grievance : g))
        );
        setSelectedGrievance(data.grievance);
        setActionSuccess(
          `Accepted assignment for ${data.grievance.trackingId}.`
        );
      }
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to record your response"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleProgressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGrievance) return;

    setActionError(null);
    setActionSuccess(null);
    setIsSubmitting(true);
    try {
      const data = await apiFetch<GrievanceDetailData>(
        `/api/grievances/${selectedGrievance.id}/progress`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: progressStatus,
            note: progressNote.trim(),
            resolutionSummary: resolutionSummary.trim() || undefined,
          }),
        }
      );
      setGrievances((prev) =>
        prev.map((g) => (g.id === data.grievance.id ? data.grievance : g))
      );
      setSelectedGrievance(data.grievance);
      setProgressNote("");
      setResolutionSummary("");
      setActionSuccess(
        `Updated ${data.grievance.trackingId} to ${GRIEVANCE_STATUS_LABELS[data.grievance.status]}.`
      );
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to update progress"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-5">
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-primary" />
              <CardTitle className="text-xl">Assigned Grievances</CardTitle>
            </div>
            <CardDescription>
              Review assignments and update case progress
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refreshAssigned()}
          >
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {actionSuccess && !selectedGrievance ? (
            <Alert>
              <AlertDescription>{actionSuccess}</AlertDescription>
            </Alert>
          ) : null}

          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : isLoading ? (
            <p className="text-sm text-muted-foreground">
              Loading assigned grievances...
            </p>
          ) : grievances.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No grievances are currently assigned to you.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {grievances.map((item) => {
                const isSelected = selectedGrievance?.id === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedGrievance(item);
                        setActionError(null);
                        setActionSuccess(null);
                      }}
                      className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? "border-primary bg-primary/5"
                          : "border-border bg-card hover:bg-secondary/50"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-muted-foreground">
                          {item.trackingId}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <GrievancePriorityBadge priority={item.priority} />
                          <GrievanceStatusBadge status={item.status} />
                        </div>
                      </div>
                      <p className="mt-1.5 font-medium text-foreground">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {GRIEVANCE_CATEGORY_LABELS[item.category]} &middot;{" "}
                        {formatGrievanceDate(item.updatedAt)}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="lg:col-span-7">
        {selectedGrievance ? (
          <GrievanceDetailCard
            grievance={selectedGrievance}
            actions={
              <div className="space-y-5">
                {actionError ? (
                  <Alert variant="destructive">
                    <AlertDescription>{actionError}</AlertDescription>
                  </Alert>
                ) : null}
                {actionSuccess ? (
                  <Alert>
                    <AlertDescription>{actionSuccess}</AlertDescription>
                  </Alert>
                ) : null}

                {selectedGrievance.status === "assigned" ? (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold">
                      Respond to Assignment
                    </h3>
                    <div className="space-y-1.5">
                      <Label htmlFor="response-note">
                        Note (required if rejecting, optional when accepting)
                      </Label>
                      <Input
                        id="response-note"
                        value={responseNote}
                        onChange={(e) => setResponseNote(e.target.value)}
                        disabled={isSubmitting}
                        placeholder="Add acceptance note or reason for rejection"
                      />
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <Button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => void handleAssignmentDecision("accept")}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Accept Assignment
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        disabled={isSubmitting}
                        onClick={() => void handleAssignmentDecision("reject")}
                      >
                        <XCircle className="h-4 w-4" />
                        Reject Assignment
                      </Button>
                    </div>
                  </div>
                ) : null}

                {selectedGrievance.status === "accepted" ||
                selectedGrievance.status === "in_progress" ? (
                  <form onSubmit={handleProgressSubmit} className="space-y-3">
                    <h3 className="text-sm font-semibold">Update Progress</h3>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="progress-status">Progress Stage</Label>
                        <select
                          id="progress-status"
                          value={progressStatus}
                          onChange={(e) =>
                            setProgressStatus(
                              e.target.value as "in_progress" | "resolved"
                            )
                          }
                          disabled={isSubmitting}
                          className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                        >
                          <option value="in_progress">In Progress</option>
                          <option value="resolved">Mark Resolved</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="progress-note">
                          Progress Note (required)
                        </Label>
                        <Input
                          id="progress-note"
                          value={progressNote}
                          onChange={(e) => setProgressNote(e.target.value)}
                          disabled={isSubmitting}
                          placeholder="What action did you take?"
                        />
                      </div>
                    </div>

                    {progressStatus === "resolved" ? (
                      <div className="space-y-1.5">
                        <Label htmlFor="progress-resolution">
                          Resolution Summary (optional)
                        </Label>
                        <Textarea
                          id="progress-resolution"
                          value={resolutionSummary}
                          onChange={(e) => setResolutionSummary(e.target.value)}
                          disabled={isSubmitting}
                          placeholder="Summary of how the grievance was resolved"
                        />
                      </div>
                    ) : null}

                    <Button type="submit" disabled={isSubmitting}>
                      {isSubmitting ? "Saving update..." : "Save Progress"}
                    </Button>
                  </form>
                ) : null}

                {selectedGrievance.status !== "assigned" &&
                selectedGrievance.status !== "accepted" &&
                selectedGrievance.status !== "in_progress" ? (
                  <p className="text-sm text-muted-foreground">
                    This grievance is currently{" "}
                    <span className="font-medium text-foreground">
                      {GRIEVANCE_STATUS_LABELS[selectedGrievance.status]}
                    </span>
                    . No further personnel actions are available.
                  </p>
                ) : null}
              </div>
            }
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Grievance Details</CardTitle>
              <CardDescription>
                Select an assigned grievance to inspect details and update its
                status.
              </CardDescription>
            </CardHeader>
          </Card>
        )}
      </div>
    </div>
  );
}
