"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Lock, ShieldCheck } from "lucide-react";
import {
  COMMUNITY_SOCKET_EVENTS,
  SAFETY_REPORT_CATEGORIES,
  SAFETY_REPORT_CATEGORY_LABELS,
  createSafetyReportFormSchema,
  type CreateSafetyReportFormInput,
  type SafetyReport,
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
import { Textarea } from "@/components/ui/textarea";
import { formatGrievanceDate } from "@/components/grievances/grievance-badges";
import { SafetyReportStatusBadge } from "./community-badges";

export function SeniorSafetyReportsWorkspace() {
  const [reports, setReports] = React.useState<SafetyReport[]>([]);
  const [selected, setSelected] = React.useState<SafetyReport | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateSafetyReportFormInput>({
    resolver: zodResolver(createSafetyReportFormSchema),
    defaultValues: {
      category: "financial_fraud",
      subject: "",
      description: "",
      incidentLocation: "",
      suspectedParty: "",
      confidential: true,
    },
  });

  React.useEffect(() => {
    let active = true;
    apiFetch<{ reports: SafetyReport[] }>("/api/reports", { method: "GET" })
      .then((data) => {
        if (!active) return;
        setReports(data.reports);
        setSelected(data.reports[0] ?? null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load confidential reports"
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
      COMMUNITY_SOCKET_EVENTS.SAFETY_REPORT_UPDATED,
      (updated: SafetyReport) => {
        setReports((prev) =>
          prev.map((r) => (r.id === updated.id ? updated : r))
        );
        setSelected((prev) => (prev?.id === updated.id ? updated : prev));
      }
    );

    return () => {
      socket.disconnect();
    };
  }, []);

  const onSubmit = async (values: CreateSafetyReportFormInput) => {
    setError(null);
    setSuccessMsg(null);
    try {
      const data = await apiFetch<{ report: SafetyReport }>("/api/reports", {
        method: "POST",
        body: JSON.stringify(values),
      });
      reset();
      setReports((prev) => [data.report, ...prev]);
      setSelected(data.report);
      setSuccessMsg(
        `Confidential report recorded (${data.report.reportCode}). Only authorized safety administrators can access it.`
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to submit safety report"
      );
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="border-amber-200/80 lg:col-span-5">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-amber-700" />
            <CardTitle className="text-xl">
              Confidential Abuse &amp; Fraud Reporting
            </CardTitle>
          </div>
          <CardDescription>
            Reports are strictly confidential and accessible only to authorized
            administrators — never visible to ordinary volunteers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4"
            noValidate
          >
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

            <div className="space-y-1.5">
              <Label htmlFor="rpt-category">Report Category</Label>
              <select
                id="rpt-category"
                className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                {...register("category")}
              >
                {SAFETY_REPORT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {SAFETY_REPORT_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rpt-subject">Subject</Label>
              <Input
                id="rpt-subject"
                placeholder="Brief summary of concern"
                {...register("subject")}
              />
              {errors.subject ? (
                <p className="text-sm text-destructive">
                  {errors.subject.message}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="rpt-location">Location (optional)</Label>
                <Input
                  id="rpt-location"
                  placeholder="Where it occurred"
                  {...register("incidentLocation")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rpt-party">
                  Suspected Person/Entity (optional)
                </Label>
                <Input
                  id="rpt-party"
                  placeholder="Caller ID, name, or unknown"
                  {...register("suspectedParty")}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rpt-desc">Incident Description</Label>
              <Textarea
                id="rpt-desc"
                placeholder="Describe what happened safely and in as much detail as you wish..."
                {...register("description")}
              />
              {errors.description ? (
                <p className="text-sm text-destructive">
                  {errors.description.message}
                </p>
              ) : null}
            </div>

            <label className="flex items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border"
                {...register("confidential")}
              />
              <span>Keep identity restricted to the safety review team</span>
            </label>

            <Button
              type="submit"
              size="lg"
              variant="secondary"
              className="w-full"
              disabled={isSubmitting}
            >
              <ShieldCheck className="h-5 w-5" />
              {isSubmitting ? "Submitting..." : "Submit Confidential Report"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-6 lg:col-span-7">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">My Confidential Reports</CardTitle>
            <CardDescription>
              Track investigation status securely
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-sm text-muted-foreground">
                Loading your reports...
              </p>
            ) : reports.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No abuse or fraud reports submitted.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {reports.map((item) => {
                  const isSelected = selected?.id === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setSelected(item)}
                        className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "border-amber-600 bg-amber-50/50"
                            : "border-border bg-card hover:bg-secondary/50"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-muted-foreground">
                            {item.reportCode}
                          </span>
                          <SafetyReportStatusBadge status={item.status} />
                        </div>
                        <p className="mt-1.5 font-medium">{item.subject}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {SAFETY_REPORT_CATEGORY_LABELS[item.category]}{" "}
                          &middot; {formatGrievanceDate(item.createdAt)}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {selected ? (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-muted-foreground">
                  {selected.reportCode}
                </span>
                <SafetyReportStatusBadge status={selected.status} />
              </div>
              <CardTitle className="text-xl">{selected.subject}</CardTitle>
              <CardDescription>
                {SAFETY_REPORT_CATEGORY_LABELS[selected.category]}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p className="rounded-lg border border-border bg-secondary/30 p-3">
                {selected.description}
              </p>
              {selected.resolutionSummary ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-emerald-950">
                  <span className="font-semibold">Outcome Summary: </span>
                  {selected.resolutionSummary}
                </div>
              ) : null}
              <div className="border-t border-border pt-3">
                <h4 className="mb-2 font-semibold">Report Progress</h4>
                <ol className="space-y-2 text-xs">
                  {selected.auditHistory.map((entry, idx) => (
                    <li
                      key={`${entry.action}-${entry.timestamp}-${idx}`}
                      className="rounded-lg border border-border p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <SafetyReportStatusBadge status={entry.status} />
                        <span className="text-muted-foreground">
                          {formatGrievanceDate(entry.timestamp)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm">{entry.note}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
