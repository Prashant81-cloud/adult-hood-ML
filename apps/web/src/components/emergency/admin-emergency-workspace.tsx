"use client";

import * as React from "react";
import { Radio, ShieldAlert, UserPlus } from "lucide-react";
import {
  EMERGENCY_ACTIVE_STATUSES,
  EMERGENCY_STATUS_LABELS,
  EMERGENCY_TYPE_LABELS,
  type Emergency,
  type EmergencyDetailData,
  type EmergencyListData,
  type EmergencySocketNotification,
  type GrievanceUserSummary,
  type PersonnelListData,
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
import { Textarea } from "@/components/ui/textarea";
import { formatGrievanceDate } from "@/components/grievances/grievance-badges";
import { EmergencyStatusBadge } from "./emergency-badges";
import { EmergencyDetailCard } from "./emergency-detail-card";

export function AdminEmergencyWorkspace() {
  const [emergencies, setEmergencies] = React.useState<Emergency[]>([]);
  const [personnel, setPersonnel] = React.useState<GrievanceUserSummary[]>([]);
  const [selectedEmergency, setSelectedEmergency] =
    React.useState<Emergency | null>(null);
  const [activeOnly, setActiveOnly] = React.useState(true);

  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [liveNotification, setLiveNotification] =
    React.useState<EmergencySocketNotification | null>(null);

  const [selectedPersonnelId, setSelectedPersonnelId] = React.useState("");
  const [assignNote, setAssignNote] = React.useState("");
  const [adminStatus, setAdminStatus] = React.useState<
    "acknowledged" | "resolved" | "cancelled"
  >("acknowledged");
  const [adminNote, setAdminNote] = React.useState("");
  const [resolutionNote, setResolutionNote] = React.useState("");
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const upsertEmergency = React.useCallback((updated: Emergency) => {
    setEmergencies((prev) => {
      const exists = prev.some((item) => item.id === updated.id);
      return exists
        ? prev.map((item) => (item.id === updated.id ? updated : item))
        : [updated, ...prev];
    });
    setSelectedEmergency((prev) =>
      !prev || prev.id === updated.id ? updated : prev
    );
  }, []);

  const { connectionStatus } = useEmergencySocket({
    onCreated: upsertEmergency,
    onAssigned: upsertEmergency,
    onUpdated: upsertEmergency,
    onNotification: setLiveNotification,
  });

  const loadEmergencies = React.useCallback(async () => {
    setIsLoading(true);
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
        err instanceof Error ? err.message : "Failed to load emergency alerts"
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
          err instanceof Error ? err.message : "Failed to load emergency alerts"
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
      .catch(() => {
        // Handled cleanly if personnel list is unavailable
      });

    return () => {
      active = false;
    };
  }, []);

  const visibleEmergencies = React.useMemo(() => {
    if (!activeOnly) return emergencies;
    return emergencies.filter((item) =>
      (EMERGENCY_ACTIVE_STATUSES as readonly string[]).includes(item.status)
    );
  }, [activeOnly, emergencies]);

  const activeCount = emergencies.filter((e) =>
    (EMERGENCY_ACTIVE_STATUSES as readonly string[]).includes(e.status)
  ).length;
  const unassignedCount = emergencies.filter(
    (e) => e.status === "triggered" || e.status === "acknowledged"
  ).length;

  const canAssignSelected =
    selectedEmergency !== null &&
    ["triggered", "acknowledged", "assigned"].includes(
      selectedEmergency.status
    );
  const isTerminalSelected =
    selectedEmergency !== null &&
    (selectedEmergency.status === "resolved" ||
      selectedEmergency.status === "cancelled");

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmergency || !selectedPersonnelId) return;

    setActionError(null);
    setActionSuccess(null);
    setIsSubmitting(true);
    try {
      const data = await apiFetch<EmergencyDetailData>(
        `/api/emergencies/${selectedEmergency.id}/assign`,
        {
          method: "PATCH",
          body: JSON.stringify({
            personnelId: selectedPersonnelId,
            note: assignNote.trim() || undefined,
          }),
        }
      );
      upsertEmergency(data.emergency);
      setAssignNote("");
      setActionSuccess(
        `Assigned ${data.emergency.alertCode} to ${data.emergency.assignedPersonnel?.name ?? "personnel"}.`
      );
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to assign emergency"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdminStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmergency) return;

    setActionError(null);
    setActionSuccess(null);
    setIsSubmitting(true);
    try {
      const data = await apiFetch<EmergencyDetailData>(
        `/api/emergencies/${selectedEmergency.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: adminStatus,
            note: adminNote.trim() || undefined,
            resolutionNote: resolutionNote.trim() || undefined,
          }),
        }
      );
      upsertEmergency(data.emergency);
      setAdminNote("");
      setResolutionNote("");
      setActionSuccess(
        `Updated ${data.emergency.alertCode} to ${EMERGENCY_STATUS_LABELS[data.emergency.status]}.`
      );
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update emergency status"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/40 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="h-5 w-5 text-destructive" />
          <div>
            <p className="text-sm font-semibold text-red-950">
              Real-Time Emergency Operations Dashboard
            </p>
            <p className="text-xs text-red-900/80">
              Active SOS alerts: {activeCount} &middot; Awaiting assignment:{" "}
              {unassignedCount}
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
            onClick={() => void loadEmergencies()}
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
          <CardHeader className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-xl">Emergency Queue</CardTitle>
                <CardDescription>
                  Incoming and active senior SOS alerts
                </CardDescription>
              </div>
              <div className="inline-flex rounded-lg border border-border bg-secondary p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveOnly(true)}
                  className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                    activeOnly
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground"
                  }`}
                >
                  Active ({activeCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveOnly(false)}
                  className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                    !activeOnly
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground"
                  }`}
                >
                  All ({emergencies.length})
                </button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {error ? (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : isLoading ? (
              <p className="text-sm text-muted-foreground">
                Loading emergencies...
              </p>
            ) : visibleEmergencies.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No {activeOnly ? "active " : ""}emergencies at the moment.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {visibleEmergencies.map((item) => {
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
                          {formatGrievanceDate(item.createdAt)}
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
                <div className="space-y-6">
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

                  <form onSubmit={handleAssign} className="space-y-3">
                    <div className="flex items-center gap-2">
                      <UserPlus className="h-4 w-4 text-primary" />
                      <h3 className="text-sm font-semibold">
                        Assign Support Personnel
                      </h3>
                    </div>

                    {personnel.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No active support personnel found.
                      </p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="sos-assign-personnel">
                            Responder
                          </Label>
                          <select
                            id="sos-assign-personnel"
                            value={selectedPersonnelId}
                            onChange={(e) =>
                              setSelectedPersonnelId(e.target.value)
                            }
                            disabled={!canAssignSelected || isSubmitting}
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
                          <Label htmlFor="sos-assign-note">
                            Dispatch Note (optional)
                          </Label>
                          <Input
                            id="sos-assign-note"
                            value={assignNote}
                            onChange={(e) => setAssignNote(e.target.value)}
                            disabled={!canAssignSelected || isSubmitting}
                            placeholder="Priority guidance for responder"
                          />
                        </div>
                      </div>
                    )}

                    <Button
                      type="submit"
                      disabled={
                        !canAssignSelected ||
                        personnel.length === 0 ||
                        isSubmitting
                      }
                    >
                      {selectedEmergency.assignedPersonnel
                        ? "Reassign Personnel"
                        : "Assign Personnel"}
                    </Button>
                  </form>

                  <form
                    onSubmit={handleAdminStatus}
                    className="space-y-3 border-t border-border pt-5"
                  >
                    <h3 className="text-sm font-semibold">
                      Coordinator Status Actions
                    </h3>

                    {isTerminalSelected ? (
                      <p className="text-sm text-muted-foreground">
                        This SOS alert is {selectedEmergency.status} and cannot
                        be modified.
                      </p>
                    ) : (
                      <>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label htmlFor="sos-admin-status">Status</Label>
                            <select
                              id="sos-admin-status"
                              value={adminStatus}
                              onChange={(e) =>
                                setAdminStatus(
                                  e.target.value as
                                    | "acknowledged"
                                    | "resolved"
                                    | "cancelled"
                                )
                              }
                              disabled={isSubmitting}
                              className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                            >
                              <option value="acknowledged">Acknowledged</option>
                              <option value="resolved">Resolved</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </div>

                          <div className="space-y-1.5">
                            <Label htmlFor="sos-admin-note">
                              Status Note (optional)
                            </Label>
                            <Input
                              id="sos-admin-note"
                              value={adminNote}
                              onChange={(e) => setAdminNote(e.target.value)}
                              disabled={isSubmitting}
                              placeholder="Coordination update"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="sos-admin-resolution">
                            Resolution Note (optional)
                          </Label>
                          <Textarea
                            id="sos-admin-resolution"
                            value={resolutionNote}
                            onChange={(e) => setResolutionNote(e.target.value)}
                            disabled={isSubmitting}
                            placeholder="Outcome summary"
                          />
                        </div>

                        <Button
                          type="submit"
                          variant="secondary"
                          disabled={isSubmitting}
                        >
                          Update SOS Status
                        </Button>
                      </>
                    )}
                  </form>
                </div>
              }
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">Emergency Details</CardTitle>
                <CardDescription>
                  Select an SOS alert to view its OpenStreetMap location and
                  assign a responder.
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
