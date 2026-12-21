"use client";

import * as React from "react";
import { CheckCircle2, Radio, Siren, XCircle } from "lucide-react";
import {
  EMERGENCY_STATUS_LABELS,
  EMERGENCY_TYPE_LABELS,
  type Emergency,
  type EmergencyDetailData,
  type EmergencyListData,
  type EmergencySocketNotification,
} from "@adulthood/shared";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useEmergencySocket } from "@/lib/use-emergency-socket";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { formatGrievanceDate } from "@/components/grievances/grievance-badges";
import { EmergencyStatusBadge } from "./emergency-badges";
import { EmergencyDetailCard } from "./emergency-detail-card";

export function PersonnelEmergencyWorkspace() {
  const [emergencies, setEmergencies] = React.useState<Emergency[]>([]);
  const [selectedEmergency, setSelectedEmergency] =
    React.useState<Emergency | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [liveNotification, setLiveNotification] =
    React.useState<EmergencySocketNotification | null>(null);

  const [responseNote, setResponseNote] = React.useState("");
  const [progressStatus, setProgressStatus] = React.useState<
    "responding" | "assistance_provided"
  >("responding");
  const [progressNote, setProgressNote] = React.useState("");
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const syncEmergency = React.useCallback((updated: Emergency) => {
    setEmergencies((prev) => {
      // If personnel declined or was unassigned, remove from their assigned queue.
      if (!updated.assignedPersonnel) {
        return prev.filter((item) => item.id !== updated.id);
      }
      const exists = prev.some((item) => item.id === updated.id);
      return exists
        ? prev.map((item) => (item.id === updated.id ? updated : item))
        : [updated, ...prev];
    });
    setSelectedEmergency((prev) => {
      if (!updated.assignedPersonnel) {
        return prev?.id === updated.id ? null : prev;
      }
      return !prev || prev.id === updated.id ? updated : prev;
    });
  }, []);

  const { connectionStatus } = useEmergencySocket({
    onAssigned: syncEmergency,
    onUpdated: syncEmergency,
    onNotification: setLiveNotification,
  });

  const refreshAssigned = React.useCallback(async () => {
    try {
      const data = await apiFetch<EmergencyListData>("/api/emergencies", {
        method: "GET",
      });
      setEmergencies(data.emergencies);
      setError(null);
      setSelectedEmergency((prev) => {
        if (data.emergencies.length === 0) return null;
        if (!prev) return data.emergencies[0];
        return (
          data.emergencies.find((e) => e.id === prev.id) ?? data.emergencies[0]
        );
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load assigned emergencies"
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    apiFetch<EmergencyListData>("/api/emergencies", { method: "GET" })
      .then((data) => {
        if (!active) return;
        setEmergencies(data.emergencies);
        setSelectedEmergency(data.emergencies[0] ?? null);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load assigned emergencies"
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleDecision = async (decision: "accept" | "reject") => {
    if (!selectedEmergency) return;
    setActionError(null);
    setActionSuccess(null);
    setIsSubmitting(true);
    try {
      const data = await apiFetch<EmergencyDetailData>(
        `/api/emergencies/${selectedEmergency.id}/respond`,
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
        setEmergencies((prev) =>
          prev.filter((item) => item.id !== selectedEmergency.id)
        );
        setSelectedEmergency(null);
        setActionSuccess(
          `Declined ${data.emergency.alertCode}. Returned to coordinator queue.`
        );
      } else {
        syncEmergency(data.emergency);
        setActionSuccess(`Accepted SOS assignment ${data.emergency.alertCode}.`);
      }
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to submit assignment response"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const effectiveProgressStatus =
    selectedEmergency?.status === "responding"
      ? "assistance_provided"
      : progressStatus;

  const handleProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmergency) return;

    setActionError(null);
    setActionSuccess(null);
    setIsSubmitting(true);
    try {
      const data = await apiFetch<EmergencyDetailData>(
        `/api/emergencies/${selectedEmergency.id}/progress`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: effectiveProgressStatus,
            note: progressNote.trim(),
          }),
        }
      );
      syncEmergency(data.emergency);
      setProgressNote("");
      setActionSuccess(
        `Updated ${data.emergency.alertCode} to ${EMERGENCY_STATUS_LABELS[data.emergency.status]}.`
      );
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update emergency progress"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/40 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Siren className="h-5 w-5 text-destructive" />
          <div>
            <p className="text-sm font-semibold text-red-950">
              Assigned Emergency SOS Alerts
            </p>
            <p className="text-xs text-red-900/80">
              Incoming assignments appear automatically in real time
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant={connectionStatus === "connected" ? "default" : "secondary"}
            className="gap-1.5"
          >
            <Radio className="h-3.5 w-3.5" />
            {connectionStatus === "connected" ? "Live" : "Offline"}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refreshAssigned()}
          >
            Refresh
          </Button>
        </div>
      </div>

      {liveNotification ? (
        <Alert variant="destructive">
          <AlertDescription>
            <span className="font-semibold">{liveNotification.title}:</span>{" "}
            {liveNotification.message}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-xl">My SOS Assignments</CardTitle>
            <CardDescription>
              Select an alert to inspect location map and respond
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {actionSuccess && !selectedEmergency ? (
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
                Loading SOS assignments...
              </p>
            ) : emergencies.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No SOS alerts are currently assigned to you.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {emergencies.map((item) => {
                  const isSelected = selectedEmergency?.id === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEmergency(item);
                          setActionError(null);
                          setActionSuccess(null);
                        }}
                        className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "border-destructive bg-red-50/50"
                            : "border-border bg-card hover:bg-secondary/50"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-muted-foreground">
                            {item.alertCode}
                          </span>
                          <EmergencyStatusBadge status={item.status} />
                        </div>
                        <p className="mt-1.5 font-medium text-foreground">
                          {EMERGENCY_TYPE_LABELS[item.emergencyType]} &mdash;{" "}
                          {item.senior.name}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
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
          {selectedEmergency ? (
            <EmergencyDetailCard
              emergency={selectedEmergency}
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

                  {selectedEmergency.status === "assigned" ? (
                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold">
                        Incoming SOS Assignment
                      </h3>
                      <div className="space-y-1.5">
                        <Label htmlFor="sos-respond-note">
                          Note (required if declining, optional when accepting)
                        </Label>
                        <Input
                          id="sos-respond-note"
                          value={responseNote}
                          onChange={(e) => setResponseNote(e.target.value)}
                          disabled={isSubmitting}
                          placeholder="ETA or reason if unavailable"
                        />
                      </div>
                      <div className="flex flex-wrap gap-3">
                        <Button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => void handleDecision("accept")}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Accept SOS Assignment
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          disabled={isSubmitting}
                          onClick={() => void handleDecision("reject")}
                        >
                          <XCircle className="h-4 w-4" />
                          Decline Assignment
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {selectedEmergency.status === "accepted" ||
                  selectedEmergency.status === "responding" ? (
                    <form onSubmit={handleProgress} className="space-y-3">
                      <h3 className="text-sm font-semibold">
                        Update Field Response Status
                      </h3>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="sos-progress-status">Stage</Label>
                          <select
                            id="sos-progress-status"
                            value={effectiveProgressStatus}
                            onChange={(e) =>
                              setProgressStatus(
                                e.target.value as
                                  | "responding"
                                  | "assistance_provided"
                              )
                            }
                            disabled={isSubmitting}
                            className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                          >
                            {selectedEmergency.status === "accepted" ? (
                              <option value="responding">Responding</option>
                            ) : null}
                            <option value="assistance_provided">
                              Assistance Provided
                            </option>
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="sos-progress-note">
                            Update Note (required)
                          </Label>
                          <Input
                            id="sos-progress-note"
                            value={progressNote}
                            onChange={(e) => setProgressNote(e.target.value)}
                            disabled={isSubmitting}
                            placeholder="On the way / Reached senior residence"
                          />
                        </div>
                      </div>

                      <Button type="submit" disabled={isSubmitting}>
                        {isSubmitting ? "Updating..." : "Send Live Update"}
                      </Button>
                    </form>
                  ) : null}
                </div>
              }
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">SOS Assignment Details</CardTitle>
                <CardDescription>
                  Select an assigned SOS alert to view the senior&apos;s location
                  on OpenStreetMap and send live updates.
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
