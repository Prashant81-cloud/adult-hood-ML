"use client";

import * as React from "react";
import { CheckCircle2, RefreshCw, Stethoscope } from "lucide-react";
import {
  HEALTHCARE_REQUEST_KIND_LABELS,
  HEALTHCARE_REQUEST_STATUS_LABELS,
  type HealthcareAssistanceRequest,
  type HealthcareRequestDetailData,
  type HealthcareRequestsListData,
  type HealthcareRequestStatus,
} from "@adulthood/shared";
import { ApiClientError, apiFetch } from "@/lib/api-client";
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

const SELECT_CLASS =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const COORDINATOR_STATUSES: HealthcareRequestStatus[] = [
  "scheduled",
  "in_progress",
  "awaiting_partner_integration",
  "completed",
];

export function PersonnelHealthcareWorkspace() {
  const [requests, setRequests] = React.useState<HealthcareAssistanceRequest[]>(
    []
  );
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );
  const [statusSelections, setStatusSelections] = React.useState<
    Record<string, HealthcareRequestStatus>
  >({});
  const [notes, setNotes] = React.useState<Record<string, string>>({});

  const reload = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await apiFetch<HealthcareRequestsListData>(
        "/api/healthcare/requests",
        { method: "GET" }
      );
      setRequests(res.requests);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Failed to load healthcare coordination assignments"
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    apiFetch<HealthcareRequestsListData>("/api/healthcare/requests", {
      method: "GET",
    })
      .then((res) => {
        if (active) setRequests(res.requests);
      })
      .catch((err) => {
        if (active) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Failed to load healthcare assignments"
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUpdate = async (req: HealthcareAssistanceRequest) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await apiFetch<HealthcareRequestDetailData>(
        `/api/healthcare/requests/${req.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: statusSelections[req.id] ?? req.status,
            note: notes[req.id]?.trim() || undefined,
          }),
        }
      );
      setSuccessMessage(`Updated ${req.requestCode}.`);
      setNotes((prev) => ({ ...prev, [req.id]: "" }));
      await reload();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Failed to update request"
      );
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <Stethoscope className="h-5 w-5 text-primary" />
            Healthcare Coordination Assignments
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage appointment/home-care coordination assigned to you.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void reload()}
          disabled={isLoading}
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {errorMessage && (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}
      {successMessage && (
        <Alert>
          <CheckCircle2 className="h-4 w-4" />
          <AlertDescription>{successMessage}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            Assigned Healthcare Cases ({requests.length})
          </CardTitle>
          <CardDescription>
            Prescription files remain restricted to the senior and authorized
            administrators.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No healthcare coordination cases assigned yet.
            </p>
          ) : (
            <div className="space-y-3">
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="space-y-2.5 rounded-lg border border-border p-3 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-primary">
                      {req.requestCode}
                    </span>
                    <span className="font-semibold">{req.title}</span>
                    <Badge variant="outline">
                      {HEALTHCARE_REQUEST_STATUS_LABELS[req.status]}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {HEALTHCARE_REQUEST_KIND_LABELS[req.requestKind]} &middot;
                    Senior: {req.senior.name} &middot; Address:{" "}
                    {req.deliveryOrVisitAddress} &middot; Phone:{" "}
                    {req.contactPhone}
                  </p>
                  <div className="grid gap-2 md:grid-cols-[220px_1fr_auto]">
                    <select
                      className={SELECT_CLASS}
                      value={statusSelections[req.id] ?? req.status}
                      onChange={(e) =>
                        setStatusSelections((prev) => ({
                          ...prev,
                          [req.id]: e.target.value as HealthcareRequestStatus,
                        }))
                      }
                    >
                      {COORDINATOR_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {HEALTHCARE_REQUEST_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                    <Input
                      placeholder="Coordination progress note..."
                      value={notes[req.id] ?? ""}
                      onChange={(e) =>
                        setNotes((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }))
                      }
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleUpdate(req)}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
