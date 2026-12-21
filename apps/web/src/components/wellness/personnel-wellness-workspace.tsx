"use client";

import * as React from "react";
import { HeartPulse } from "lucide-react";
import {
  WELLNESS_ESCALATION_REASON_LABELS,
  WELLNESS_ESCALATION_STATUS_LABELS,
  WELLNESS_SOCKET_EVENTS,
  type WellnessEscalation,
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
} from "./wellness-badges";

export function PersonnelWellnessWorkspace() {
  const [followUps, setFollowUps] = React.useState<WellnessEscalation[]>([]);
  const [selected, setSelected] = React.useState<WellnessEscalation | null>(
    null
  );
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [liveNotif, setLiveNotif] =
    React.useState<WellnessSocketNotification | null>(null);

  const [followUpStatus, setFollowUpStatus] = React.useState<
    "in_progress" | "resolved"
  >("in_progress");
  const [followUpNote, setFollowUpNote] = React.useState("");
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    apiFetch<{ escalations: WellnessEscalation[] }>(
      "/api/wellness/follow-ups",
      { method: "GET" }
    )
      .then((data) => {
        if (!active) return;
        setFollowUps(data.escalations);
        setSelected(data.escalations[0] ?? null);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load wellness follow-ups"
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    const socket = createAppSocket();

    socket.on(
      WELLNESS_SOCKET_EVENTS.ESCALATION_UPDATED,
      (updated: WellnessEscalation) => {
        setFollowUps((prev) => {
          const exists = prev.some((e) => e.id === updated.id);
          return exists
            ? prev.map((e) => (e.id === updated.id ? updated : e))
            : [updated, ...prev];
        });
        setSelected((prev) =>
          !prev || prev.id === updated.id ? updated : prev
        );
      }
    );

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

  const handleSubmitFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;

    setActionError(null);
    setActionSuccess(null);
    setIsSubmitting(true);
    try {
      const data = await apiFetch<{ escalation: WellnessEscalation }>(
        `/api/wellness/escalations/${selected.id}/follow-up`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: followUpStatus,
            note: followUpNote.trim(),
          }),
        }
      );

      setFollowUps((prev) =>
        prev.map((e) => (e.id === data.escalation.id ? data.escalation : e))
      );
      setSelected(data.escalation);
      setFollowUpNote("");
      setActionSuccess(
        `Follow-up updated to ${WELLNESS_ESCALATION_STATUS_LABELS[data.escalation.status]}.`
      );
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to record follow-up"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {liveNotif ? (
        <Alert>
          <AlertDescription>
            <span className="font-semibold">{liveNotif.title}:</span>{" "}
            {liveNotif.message}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <HeartPulse className="h-5 w-5 text-primary" />
              <CardTitle className="text-xl">Wellness Follow-Ups</CardTitle>
            </div>
            <CardDescription>
              Assigned missed check-in and assistance follow-ups
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error ? (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : isLoading ? (
              <p className="text-sm text-muted-foreground">
                Loading wellness follow-ups...
              </p>
            ) : followUps.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No wellness follow-ups assigned to you.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {followUps.map((item) => {
                  const isSelected = selected?.id === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(item);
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
                            {item.alertCode}
                          </span>
                          <WellnessEscalationStatusBadge status={item.status} />
                        </div>
                        <p className="mt-1.5 font-medium">
                          {item.senior.name} &mdash;{" "}
                          {WELLNESS_ESCALATION_REASON_LABELS[item.reason]}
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
          {selected ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-muted-foreground">
                    {selected.alertCode}
                  </span>
                  <WellnessEscalationStatusBadge status={selected.status} />
                </div>
                <CardTitle className="text-xl">
                  {selected.senior.name} ({selected.senior.email})
                </CardTitle>
                <CardDescription>
                  {selected.missedDates.length > 0
                    ? `Missed dates: ${selected.missedDates.join(", ")}`
                    : WELLNESS_ESCALATION_REASON_LABELS[selected.reason]}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-5">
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

                {selected.status === "assigned" ||
                selected.status === "in_progress" ? (
                  <form
                    onSubmit={handleSubmitFollowUp}
                    className="space-y-3 border-b border-border pb-5"
                  >
                    <h3 className="text-sm font-semibold">
                      Record Wellness Follow-Up
                    </h3>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="followup-status">Follow-Up Stage</Label>
                        <select
                          id="followup-status"
                          value={followUpStatus}
                          onChange={(e) =>
                            setFollowUpStatus(
                              e.target.value as "in_progress" | "resolved"
                            )
                          }
                          disabled={isSubmitting}
                          className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                        >
                          <option value="in_progress">
                            Follow-Up In Progress
                          </option>
                          <option value="resolved">Mark Resolved</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="followup-note">
                          Follow-Up Note (required)
                        </Label>
                        <Input
                          id="followup-note"
                          value={followUpNote}
                          onChange={(e) => setFollowUpNote(e.target.value)}
                          disabled={isSubmitting}
                          placeholder="Spoke with senior; doing well"
                        />
                      </div>
                    </div>

                    <Button type="submit" disabled={isSubmitting}>
                      {isSubmitting ? "Saving..." : "Save Follow-Up"}
                    </Button>
                  </form>
                ) : null}

                <div>
                  <h3 className="mb-3 text-sm font-semibold">
                    Escalation History
                  </h3>
                  <WellnessEscalationHistoryList
                    history={selected.escalationHistory}
                  />
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">Follow-Up Details</CardTitle>
                <CardDescription>
                  Select an assigned wellness follow-up to inspect history and
                  record your call or visit outcome.
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
