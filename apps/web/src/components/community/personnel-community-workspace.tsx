"use client";

import * as React from "react";
import { CheckCircle2, Lock, Wrench, XCircle } from "lucide-react";
import {
  SAFETY_REPORT_CATEGORY_LABELS,
  SERVICE_STATUS_LABELS,
  SERVICE_TYPE_LABELS,
  type AssistanceServiceRequest,
  type SafetyReport,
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
import { SafetyReportStatusBadge, ServiceStatusBadge } from "./community-badges";

export function PersonnelCommunityWorkspace() {
  const [services, setServices] = React.useState<AssistanceServiceRequest[]>([]);
  const [reports, setReports] = React.useState<SafetyReport[]>([]);
  const [selectedService, setSelectedService] =
    React.useState<AssistanceServiceRequest | null>(null);
  const [selectedReport, setSelectedReport] =
    React.useState<SafetyReport | null>(null);
  const [note, setNote] = React.useState("");
  const [reportNote, setReportNote] = React.useState("");
  const [reportStatus, setReportStatus] = React.useState<
    "under_investigation" | "action_taken" | "resolved"
  >("under_investigation");
  const [error, setError] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [isBusy, setIsBusy] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ services: AssistanceServiceRequest[] }>("/api/services", {
        method: "GET",
      }),
      apiFetch<{ reports: SafetyReport[] }>("/api/reports", { method: "GET" }),
    ])
      .then(([srvRes, rptRes]) => {
        if (!active) return;
        setServices(srvRes.services);
        setSelectedService(srvRes.services[0] ?? null);
        setReports(rptRes.reports);
        setSelectedReport(rptRes.reports[0] ?? null);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const handleServiceRespond = async (decision: "accept" | "decline") => {
    if (!selectedService) return;
    setError(null);
    setSuccessMsg(null);
    setIsBusy(true);
    try {
      const data = await apiFetch<{ service: AssistanceServiceRequest }>(
        `/api/services/${selectedService.id}/respond`,
        {
          method: "PATCH",
          body: JSON.stringify({
            decision,
            note: note.trim() || undefined,
          }),
        }
      );
      setNote("");
      if (decision === "decline") {
        setServices((prev) => prev.filter((s) => s.id !== selectedService.id));
        setSelectedService(null);
      } else {
        setServices((prev) =>
          prev.map((s) => (s.id === data.service.id ? data.service : s))
        );
        setSelectedService(data.service);
      }
      setSuccessMsg(`Service ${data.service.requestCode} updated.`);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Failed to respond"
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleServiceComplete = async (status: "in_progress" | "completed") => {
    if (!selectedService) return;
    setError(null);
    setSuccessMsg(null);
    setIsBusy(true);
    try {
      const data = await apiFetch<{ service: AssistanceServiceRequest }>(
        `/api/services/${selectedService.id}/progress`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status,
            note: note.trim() || `Marked as ${SERVICE_STATUS_LABELS[status]}`,
          }),
        }
      );
      setNote("");
      setServices((prev) =>
        prev.map((s) => (s.id === data.service.id ? data.service : s))
      );
      setSelectedService(data.service);
      setSuccessMsg(`Service ${data.service.requestCode} updated.`);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update service status"
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleUpdateInvestigation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReport) return;
    setError(null);
    setSuccessMsg(null);
    setIsBusy(true);
    try {
      const data = await apiFetch<{ report: SafetyReport }>(
        `/api/reports/${selectedReport.id}/investigate`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: reportStatus,
            note: reportNote.trim(),
          }),
        }
      );
      setReports((prev) =>
        prev.map((r) => (r.id === data.report.id ? data.report : r))
      );
      setSelectedReport(data.report);
      setReportNote("");
      setSuccessMsg(`Report ${data.report.reportCode} updated.`);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update investigation"
      );
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {successMsg ? (
        <Alert>
          <AlertDescription>{successMsg}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Wrench className="h-5 w-5 text-primary" />
              <CardTitle className="text-xl">
                Assigned Assistance Services
              </CardTitle>
            </div>
            <CardDescription>
              Service tasks assigned to you by an administrator
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {services.length === 0 ? (
              <p className="text-muted-foreground">
                No assistance service tasks assigned.
              </p>
            ) : (
              <>
                <ul className="space-y-2">
                  {services.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedService(s)}
                        className={`w-full rounded-lg border p-3 text-left cursor-pointer ${
                          selectedService?.id === s.id
                            ? "border-primary bg-primary/5"
                            : "border-border"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs">
                            {s.requestCode}
                          </span>
                          <ServiceStatusBadge status={s.status} />
                        </div>
                        <p className="mt-1 font-medium">{s.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {SERVICE_TYPE_LABELS[s.serviceType]} &middot;{" "}
                          {s.senior.name}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
                {selectedService ? (
                  <div className="space-y-3 border-t border-border pt-3">
                    <Label htmlFor="pers-srv-note">Update Note</Label>
                    <Input
                      id="pers-srv-note"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Progress or response note"
                    />
                    {selectedService.status === "assigned" ? (
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void handleServiceRespond("accept")}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Accept
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={isBusy}
                          onClick={() => void handleServiceRespond("decline")}
                        >
                          <XCircle className="h-4 w-4" />
                          Decline
                        </Button>
                      </div>
                    ) : selectedService.status === "accepted" ||
                      selectedService.status === "in_progress" ? (
                      <div className="flex gap-2">
                        {selectedService.status === "accepted" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() =>
                              void handleServiceComplete("in_progress")
                            }
                          >
                            Start Task
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy}
                          onClick={() =>
                            void handleServiceComplete("completed")
                          }
                        >
                          Mark Completed
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>

        <Card className="border-amber-200/80">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-amber-700" />
              <CardTitle className="text-xl">
                Assigned Safety Investigations
              </CardTitle>
            </div>
            <CardDescription>
              Only confidential reports explicitly assigned to you appear here
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {reports.length === 0 ? (
              <p className="text-muted-foreground">
                No confidential safety investigations assigned to you.
              </p>
            ) : (
              <>
                <ul className="space-y-2">
                  {reports.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedReport(r)}
                        className={`w-full rounded-lg border p-3 text-left cursor-pointer ${
                          selectedReport?.id === r.id
                            ? "border-amber-600 bg-amber-50/50"
                            : "border-border"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs">
                            {r.reportCode}
                          </span>
                          <SafetyReportStatusBadge status={r.status} />
                        </div>
                        <p className="mt-1 font-medium">{r.subject}</p>
                        <p className="text-xs text-muted-foreground">
                          {SAFETY_REPORT_CATEGORY_LABELS[r.category]}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>

                {selectedReport && selectedReport.status !== "closed" ? (
                  <form
                    onSubmit={handleUpdateInvestigation}
                    className="space-y-3 border-t border-border pt-3"
                  >
                    <select
                      value={reportStatus}
                      onChange={(e) =>
                        setReportStatus(
                          e.target.value as
                            | "under_investigation"
                            | "action_taken"
                            | "resolved"
                        )
                      }
                      className="flex h-10 w-full rounded-lg border border-border bg-card px-3 text-sm"
                    >
                      <option value="under_investigation">
                        Under Investigation
                      </option>
                      <option value="action_taken">Action Taken</option>
                      <option value="resolved">Resolved</option>
                    </select>
                    <Input
                      value={reportNote}
                      onChange={(e) => setReportNote(e.target.value)}
                      placeholder="Confidential audit update note"
                    />
                    <Button type="submit" size="sm" disabled={isBusy}>
                      Update Investigation
                    </Button>
                  </form>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
