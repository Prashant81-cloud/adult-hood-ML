"use client";

import * as React from "react";
import { Activity, RefreshCw, UserPlus } from "lucide-react";
import {
  WELLNESS_ESCALATION_REASON_LABELS,
  WELLNESS_MOOD_LABELS,
  WELLNESS_SOCKET_EVENTS,
  type AdminWellnessMonitoringData,
  type GrievanceUserSummary,
  type PersonnelListData,
  type WellnessEscalation,
  type WellnessEvaluationResultData,
  type WellnessSocketNotification,
} from "@adulthood/shared";
import { createAppSocket } from "@/lib/socket-client";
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
import { formatGrievanceDate } from "@/components/grievances/grievance-badges";
import {
  WellnessEscalationHistoryList,
  WellnessEscalationStatusBadge,
  WellnessOverallStatusBadge,
} from "./wellness-badges";

export function AdminWellnessWorkspace() {
  const [monitoring, setMonitoring] =
    React.useState<AdminWellnessMonitoringData | null>(null);
  const [personnel, setPersonnel] = React.useState<GrievanceUserSummary[]>([]);
  const [selectedEscalation, setSelectedEscalation] =
    React.useState<WellnessEscalation | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [liveNotif, setLiveNotif] =
    React.useState<WellnessSocketNotification | null>(null);

  const [isEvaluating, setIsEvaluating] = React.useState(false);
  const [evalMessage, setEvalMessage] = React.useState<string | null>(null);

  const [selectedPersonnelId, setSelectedPersonnelId] = React.useState("");
  const [assignNote, setAssignNote] = React.useState("");
  const [statusNote, setStatusNote] = React.useState("");
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const refreshMonitoring = React.useCallback(async () => {
    try {
      const data = await apiFetch<AdminWellnessMonitoringData>(
        "/api/wellness/monitoring",
        { method: "GET" }
      );
      setMonitoring(data);
      setError(null);
      setSelectedEscalation((prev) => {
        if (data.escalations.length === 0) return null;
        if (!prev) return data.escalations[0];
        return (
          data.escalations.find((e) => e.id === prev.id) ?? data.escalations[0]
        );
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load wellness monitoring data"
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    apiFetch<AdminWellnessMonitoringData>("/api/wellness/monitoring", {
      method: "GET",
    })
      .then((data) => {
        if (!active) return;
        setMonitoring(data);
        setSelectedEscalation(data.escalations[0] ?? null);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load wellness monitoring data"
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    apiFetch<PersonnelListData>("/api/grievances/personnel", { method: "GET" })
      .then((data) => {
        if (!active) return;
        setPersonnel(data.personnel);
        if (data.personnel.length > 0) {
          setSelectedPersonnelId((prev) => prev || data.personnel[0].id);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    const socket = createAppSocket();

    const handleEscalation = (updated: WellnessEscalation) => {
      setMonitoring((prev) => {
        if (!prev) return prev;
        const exists = prev.escalations.some((e) => e.id === updated.id);
        const escalations = exists
          ? prev.escalations.map((e) => (e.id === updated.id ? updated : e))
          : [updated, ...prev.escalations];
        return {
          ...prev,
          escalations,
          summary: {
            ...prev.summary,
            openEscalations: escalations.filter((e) => e.status !== "resolved")
              .length,
          },
        };
      });
      setSelectedEscalation((prev) =>
        !prev || prev.id === updated.id ? updated : prev
      );
    };

    socket.on(WELLNESS_SOCKET_EVENTS.ESCALATION_CREATED, handleEscalation);
    socket.on(WELLNESS_SOCKET_EVENTS.ESCALATION_UPDATED, handleEscalation);
    socket.on(
      WELLNESS_SOCKET_EVENTS.NOTIFICATION,
      (notif: WellnessSocketNotification) => {
        setLiveNotif(notif);
      }
    );

    return () => {
      socket.disconnect();
    };
  }, []);

  const handleRunSweep = async () => {
    setIsEvaluating(true);
    setEvalMessage(null);
    setActionError(null);
    try {
      const result = await apiFetch<WellnessEvaluationResultData>(
        "/api/wellness/evaluate",
        {
          method: "POST",
          body: JSON.stringify({}),
        }
      );
      setEvalMessage(
        `Evaluated ${result.evaluatedSeniors} senior(s) for ${result.referenceDate}: ${result.missedDetected} with missed check-ins, ${result.escalationsTriggeredOrUpdated.length} escalation(s) triggered or updated.`
      );
      await refreshMonitoring();
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to evaluate missed check-ins"
      );
    } finally {
      setIsEvaluating(false);
    }
  };

  const syncEscalation = (updated: WellnessEscalation) => {
    setSelectedEscalation(updated);
    setMonitoring((prev) =>
      prev
        ? {
            ...prev,
            escalations: prev.escalations.map((e) =>
              e.id === updated.id ? updated : e
            ),
            summary: {
              ...prev.summary,
              openEscalations: prev.escalations
                .map((e) => (e.id === updated.id ? updated : e))
                .filter((e) => e.status !== "resolved").length,
            },
          }
        : prev
    );
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEscalation || !selectedPersonnelId) return;
    setActionError(null);
    setActionSuccess(null);
    setIsSubmitting(true);
    try {
      const data = await apiFetch<{ escalation: WellnessEscalation }>(
        `/api/wellness/escalations/${selectedEscalation.id}/assign`,
        {
          method: "PATCH",
          body: JSON.stringify({
            personnelId: selectedPersonnelId,
            note: assignNote.trim() || undefined,
          }),
        }
      );
      syncEscalation(data.escalation);
      setAssignNote("");
      setActionSuccess(
        `Assigned ${data.escalation.alertCode} to ${data.escalation.assignedPersonnel?.name ?? "personnel"}.`
      );
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to assign wellness follow-up"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusUpdate = async (status: "acknowledged" | "resolved") => {
    if (!selectedEscalation) return;
    setActionError(null);
    setActionSuccess(null);
    setIsSubmitting(true);
    try {
      const data = await apiFetch<{ escalation: WellnessEscalation }>(
        `/api/wellness/escalations/${selectedEscalation.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status,
            note: statusNote.trim() || undefined,
          }),
        }
      );
      syncEscalation(data.escalation);
      setStatusNote("");
      setActionSuccess(`Marked ${data.escalation.alertCode} as ${status}.`);
      await refreshMonitoring();
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update escalation status"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/40 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Activity className="h-5 w-5 text-amber-700" />
          <div>
            <p className="text-sm font-semibold text-amber-950">
              Wellness Monitoring &amp; Escalation Dashboard
            </p>
            <p className="text-xs text-amber-900/80">
              Missed check-ins trigger non-emergency wellness follow-up alerts
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isEvaluating}
            onClick={() => void handleRunSweep()}
          >
            <RefreshCw className="h-4 w-4" />
            {isEvaluating ? "Checking..." : "Check Missed Check-Ins"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void refreshMonitoring()}
          >
            Refresh
          </Button>
        </div>
      </div>

      {liveNotif ? (
        <Alert>
          <AlertDescription>
            <span className="font-semibold">{liveNotif.title}:</span>{" "}
            {liveNotif.message}
          </AlertDescription>
        </Alert>
      ) : null}

      {evalMessage ? (
        <Alert>
          <AlertDescription>{evalMessage}</AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {monitoring ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Seniors</CardDescription>
              <CardTitle className="text-2xl">
                {monitoring.summary.totalSeniors}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Checked In Today</CardDescription>
              <CardTitle className="text-2xl">
                {monitoring.summary.checkedInToday}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Missed / Escalated</CardDescription>
              <CardTitle className="text-2xl">
                {monitoring.summary.missedOrEscalated}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Open Escalation Alerts</CardDescription>
              <CardTitle className="text-2xl">
                {monitoring.summary.openEscalations}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-xl">
              Missed Check-In &amp; Follow-Up Alerts
            </CardTitle>
            <CardDescription>
              Select an alert to assign personnel or manage resolution
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-sm text-muted-foreground">
                Loading wellness alerts...
              </p>
            ) : !monitoring || monitoring.escalations.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No wellness escalations recorded.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {monitoring.escalations.map((esc) => {
                  const isSelected = selectedEscalation?.id === esc.id;
                  return (
                    <li key={esc.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEscalation(esc);
                          setActionError(null);
                          setActionSuccess(null);
                        }}
                        className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "border-amber-600 bg-amber-50/60"
                            : "border-border bg-card hover:bg-secondary/50"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-muted-foreground">
                            {esc.alertCode}
                          </span>
                          <WellnessEscalationStatusBadge status={esc.status} />
                        </div>
                        <p className="mt-1.5 font-medium text-foreground">
                          {esc.senior.name} &mdash;{" "}
                          {WELLNESS_ESCALATION_REASON_LABELS[esc.reason]}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Missed days: {esc.missedDaysCount} &middot;{" "}
                          {formatGrievanceDate(esc.createdAt)}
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
          {selectedEscalation ? (
            <Card>
              <CardHeader className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-md bg-amber-50 px-2.5 py-1 font-mono text-xs font-semibold text-amber-900">
                    {selectedEscalation.alertCode}
                  </span>
                  <WellnessEscalationStatusBadge
                    status={selectedEscalation.status}
                  />
                </div>
                <CardTitle className="text-xl">
                  {selectedEscalation.senior.name} (
                  {WELLNESS_ESCALATION_REASON_LABELS[selectedEscalation.reason]})
                </CardTitle>
                <CardDescription>
                  {selectedEscalation.missedDates.length > 0
                    ? `Missed dates: ${selectedEscalation.missedDates.join(", ")}`
                    : "Requested follow-up during daily check-in"}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-6">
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

                {selectedEscalation.status !== "resolved" ? (
                  <div className="space-y-5 border-b border-border pb-5">
                    <form onSubmit={handleAssign} className="space-y-3">
                      <div className="flex items-center gap-2">
                        <UserPlus className="h-4 w-4 text-primary" />
                        <h3 className="text-sm font-semibold">
                          Assign Personnel for Follow-Up
                        </h3>
                      </div>

                      {personnel.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          No active support personnel accounts found.
                        </p>
                      ) : (
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label htmlFor="wellness-assign-personnel">
                              Personnel
                            </Label>
                            <select
                              id="wellness-assign-personnel"
                              value={selectedPersonnelId}
                              onChange={(e) =>
                                setSelectedPersonnelId(e.target.value)
                              }
                              disabled={isSubmitting}
                              className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                            >
                              {personnel.map((person) => (
                                <option key={person.id} value={person.id}>
                                  {person.name} ({person.email})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-1.5">
                            <Label htmlFor="wellness-assign-note">
                              Follow-Up Note (optional)
                            </Label>
                            <Input
                              id="wellness-assign-note"
                              value={assignNote}
                              onChange={(e) => setAssignNote(e.target.value)}
                              disabled={isSubmitting}
                              placeholder="Call or visit instructions"
                            />
                          </div>
                        </div>
                      )}

                      <Button
                        type="submit"
                        disabled={personnel.length === 0 || isSubmitting}
                      >
                        Assign Follow-Up
                      </Button>
                    </form>

                    <div className="space-y-3 border-t border-border pt-4">
                      <Label htmlFor="wellness-status-note">
                        Admin Note (optional)
                      </Label>
                      <Input
                        id="wellness-status-note"
                        value={statusNote}
                        onChange={(e) => setStatusNote(e.target.value)}
                        disabled={isSubmitting}
                        placeholder="Follow-up outcome or acknowledgement note"
                      />
                      <div className="flex flex-wrap gap-3">
                        {selectedEscalation.status === "open" ? (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={isSubmitting}
                            onClick={() =>
                              void handleStatusUpdate("acknowledged")
                            }
                          >
                            Acknowledge Alert
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={isSubmitting}
                          onClick={() => void handleStatusUpdate("resolved")}
                        >
                          Mark Escalation Resolved
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : null}

                <div>
                  <h3 className="mb-3 text-sm font-semibold">
                    Escalation History
                  </h3>
                  <WellnessEscalationHistoryList
                    history={selectedEscalation.escalationHistory}
                  />
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">Escalation Details</CardTitle>
                <CardDescription>
                  Select an alert to assign personnel or inspect escalation
                  history.
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </div>
      </div>

      {monitoring && monitoring.seniors.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Senior Wellness Roster</CardTitle>
            <CardDescription>
              Daily check-in status across all active seniors (
              {monitoring.referenceDate})
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 md:grid-cols-2">
              {monitoring.seniors.map((row) => (
                <div
                  key={row.senior.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-border p-3.5 text-sm"
                >
                  <div>
                    <p className="font-medium text-foreground">
                      {row.senior.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {row.senior.email}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {row.latestCheckIn
                        ? `Last check-in: ${row.latestCheckIn.checkInDate} (${WELLNESS_MOOD_LABELS[row.latestCheckIn.mood]})`
                        : "No check-ins recorded yet"}{" "}
                      &middot; Missed streak: {row.consecutiveMissedDays}d
                    </p>
                  </div>
                  <WellnessOverallStatusBadge status={row.overallStatus} />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
