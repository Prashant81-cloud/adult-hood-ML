"use client";

import * as React from "react";
import { CheckCircle2, Database, RefreshCw, ShieldCheck } from "lucide-react";
import {
  DATA_SUBJECT_REQUEST_STATUSES,
  DPDP_COMPLIANCE_NOTE,
  type AdminPrivacyOverviewData,
  type DataSubjectRequestDto,
  type DataSubjectRequestStatus,
  type RetentionCleanupResult,
  type RetentionPolicyDto,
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
import { Label } from "@/components/ui/label";

const SELECT_CLASS =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function AdminPrivacyWorkspace() {
  const [data, setData] = React.useState<AdminPrivacyOverviewData | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );

  // Retention inputs
  const [notifDays, setNotifDays] = React.useState("90");
  const [intLogDays, setIntLogDays] = React.useState("180");
  const [auditMinDays, setAuditMinDays] = React.useState("2555");
  const [safetyMinDays, setSafetyMinDays] = React.useState("2555");

  // Review selections
  const [statusEdits, setStatusEdits] = React.useState<
    Record<string, DataSubjectRequestStatus>
  >({});
  const [notes, setNotes] = React.useState<Record<string, string>>({});

  const sync = React.useCallback((overview: AdminPrivacyOverviewData) => {
    setData(overview);
    setNotifDays(String(overview.retentionPolicy.notificationsDays));
    setIntLogDays(String(overview.retentionPolicy.integrationLogsDays));
    setAuditMinDays(String(overview.retentionPolicy.auditLogsMinRetentionDays));
    setSafetyMinDays(
      String(overview.retentionPolicy.safetyReportsMinRetentionDays)
    );
  }, []);

  const reload = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await apiFetch<AdminPrivacyOverviewData>(
        "/api/privacy/admin/overview",
        { method: "GET" }
      );
      sync(res);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Failed to load privacy & retention governance"
      );
    } finally {
      setIsLoading(false);
    }
  }, [sync]);

  React.useEffect(() => {
    let active = true;
    apiFetch<AdminPrivacyOverviewData>("/api/privacy/admin/overview", {
      method: "GET",
    })
      .then((res) => {
        if (active) sync(res);
      })
      .catch((err) => {
        if (active) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Failed to load privacy governance"
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sync]);

  const handleSaveRetention = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await apiFetch<{ retentionPolicy: RetentionPolicyDto }>(
        "/api/privacy/admin/retention",
        {
          method: "PATCH",
          body: JSON.stringify({
            notificationsDays: Number(notifDays),
            integrationLogsDays: Number(intLogDays),
            auditLogsMinRetentionDays: Number(auditMinDays),
            safetyReportsMinRetentionDays: Number(safetyMinDays),
          }),
        }
      );
      setSuccessMessage("Updated configurable data retention policy.");
      await reload();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update retention policy"
      );
    }
  };

  const handleRunCleanup = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await apiFetch<RetentionCleanupResult>(
        "/api/privacy/admin/retention/run",
        { method: "POST" }
      );
      setSuccessMessage(
        `Cleanup finished: removed ${res.notificationsRemoved} read notification(s) and ${res.integrationLogsRemoved} expired integration log(s); preserved ${res.auditLogsPreserved} audit log(s) and ${res.safetyReportsPreserved} safety report(s).`
      );
      await reload();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Cleanup run failed"
      );
    }
  };

  const handleReviewRequest = async (req: DataSubjectRequestDto) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await apiFetch<{ request: DataSubjectRequestDto }>(
        `/api/privacy/admin/requests/${req.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: statusEdits[req.id] ?? req.status,
            resolutionNote: notes[req.id]?.trim() || undefined,
          }),
        }
      );
      setSuccessMessage(`Updated privacy request ${req.requestCode}.`);
      setNotes((prev) => ({ ...prev, [req.id]: "" }));
      await reload();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Failed to update request"
      );
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Data Privacy, Retention &amp; Governance
          </h2>
          <p className="text-sm text-muted-foreground">
            Configure data retention schedules, run safe cleanup on expired
            ephemeral data while preserving statutory logs, and process data
            correction or deletion requests.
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

      <Alert>
        <AlertDescription className="text-xs">
          {DPDP_COMPLIANCE_NOTE}
        </AlertDescription>
      </Alert>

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
          <CardTitle className="flex items-center gap-2 text-lg">
            <Database className="h-4 w-4 text-primary" />
            Data Retention Rules
          </CardTitle>
          <CardDescription>
            Audit logs and safety abuse/fraud investigations have a mandatory
            365-day minimum and are never automatically deleted during cleanup.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveRetention} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label>Read Notifications (days)</Label>
                <Input
                  type="number"
                  min={1}
                  max={3650}
                  value={notifDays}
                  onChange={(e) => setNotifDays(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Integration Logs (days)</Label>
                <Input
                  type="number"
                  min={7}
                  max={3650}
                  value={intLogDays}
                  onChange={(e) => setIntLogDays(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Audit Logs Min (days &ge; 365)</Label>
                <Input
                  type="number"
                  min={365}
                  max={3650}
                  value={auditMinDays}
                  onChange={(e) => setAuditMinDays(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Safety Reports Min (days &ge; 365)</Label>
                <Input
                  type="number"
                  min={365}
                  max={3650}
                  value={safetyMinDays}
                  onChange={(e) => setSafetyMinDays(e.target.value)}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm">
                Save Retention Policy
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleRunCleanup()}
              >
                Run Ephemeral Cleanup Now
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            Data Correction &amp; Deletion Requests (
            {data?.requests.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!data || data.requests.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No pending data subject requests.
            </p>
          ) : (
            <div className="space-y-3">
              {data.requests.map((req) => (
                <div
                  key={req.id}
                  className="space-y-2 rounded-lg border border-border p-3 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-primary">
                      {req.requestCode}
                    </span>
                    <Badge variant="outline">{req.requestType}</Badge>
                    <Badge variant="secondary">{req.status}</Badge>
                    <span className="text-xs text-muted-foreground">
                      {req.user.name} ({req.user.email})
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Target: {req.targetArea} &mdash; {req.details}
                  </p>
                  <div className="grid gap-2 md:grid-cols-[200px_1fr_auto]">
                    <select
                      className={SELECT_CLASS}
                      value={statusEdits[req.id] ?? req.status}
                      onChange={(e) =>
                        setStatusEdits((prev) => ({
                          ...prev,
                          [req.id]: e.target.value as DataSubjectRequestStatus,
                        }))
                      }
                    >
                      {DATA_SUBJECT_REQUEST_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <Input
                      placeholder="Resolution or hold explanation..."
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
                      onClick={() => void handleReviewRequest(req)}
                    >
                      Update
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
