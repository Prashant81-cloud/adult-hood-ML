"use client";

import * as React from "react";
import { Lock, Users, Wrench } from "lucide-react";
import {
  COMMUNITY_SOCKET_EVENTS,
  ROLE_LABELS,
  SAFETY_REPORT_CATEGORY_LABELS,
  SERVICE_TYPE_LABELS,
  type AssistanceServiceRequest,
  type GrievanceUserSummary,
  type PersonnelListData,
  type SafetyReport,
  type VolunteerProfile,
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
import {
  SafetyReportStatusBadge,
  ServiceStatusBadge,
  VolunteerApprovalBadge,
  VolunteerAvailabilityBadge,
} from "./community-badges";

export function AdminCommunityWorkspace() {
  const [volunteers, setVolunteers] = React.useState<VolunteerProfile[]>([]);
  const [personnel, setPersonnel] = React.useState<GrievanceUserSummary[]>([]);
  const [services, setServices] = React.useState<AssistanceServiceRequest[]>([]);
  const [selectedService, setSelectedService] =
    React.useState<AssistanceServiceRequest | null>(null);
  const [reports, setReports] = React.useState<SafetyReport[]>([]);
  const [selectedReport, setSelectedReport] =
    React.useState<SafetyReport | null>(null);

  const [reviewNote, setReviewNote] = React.useState("");
  const [assigneeId, setAssigneeId] = React.useState("");
  const [assignNote, setAssignNote] = React.useState("");

  const [investigateStatus, setInvestigateStatus] = React.useState<
    "under_investigation" | "action_taken" | "resolved" | "closed"
  >("under_investigation");
  const [investigatorId, setInvestigatorId] = React.useState("");
  const [investigationNotes, setInvestigationNotes] = React.useState("");
  const [resolutionSummary, setResolutionSummary] = React.useState("");
  const [auditNote, setAuditNote] = React.useState("");

  const [error, setError] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [isBusy, setIsBusy] = React.useState(false);

  const approvedVolunteers = React.useMemo(
    () => volunteers.filter((v) => v.approvalStatus === "approved"),
    [volunteers]
  );

  React.useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ volunteers: VolunteerProfile[] }>("/api/volunteers", {
        method: "GET",
      }),
      apiFetch<PersonnelListData>("/api/grievances/personnel", {
        method: "GET",
      }),
      apiFetch<{ services: AssistanceServiceRequest[] }>("/api/services", {
        method: "GET",
      }),
      apiFetch<{ reports: SafetyReport[] }>("/api/reports", { method: "GET" }),
    ])
      .then(([volRes, persRes, srvRes, rptRes]) => {
        if (!active) return;
        setVolunteers(volRes.volunteers);
        setPersonnel(persRes.personnel);
        setServices(srvRes.services);
        setSelectedService(srvRes.services[0] ?? null);
        setReports(rptRes.reports);
        setSelectedReport(rptRes.reports[0] ?? null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load community management data"
        );
      });

    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    const socket = createAppSocket();

    const syncService = (updated: AssistanceServiceRequest) => {
      setServices((prev) => {
        const exists = prev.some((s) => s.id === updated.id);
        return exists
          ? prev.map((s) => (s.id === updated.id ? updated : s))
          : [updated, ...prev];
      });
      setSelectedService((prev) =>
        !prev || prev.id === updated.id ? updated : prev
      );
    };

    const syncReport = (updated: SafetyReport) => {
      setReports((prev) => {
        const exists = prev.some((r) => r.id === updated.id);
        return exists
          ? prev.map((r) => (r.id === updated.id ? updated : r))
          : [updated, ...prev];
      });
      setSelectedReport((prev) =>
        !prev || prev.id === updated.id ? updated : prev
      );
    };

    socket.on(COMMUNITY_SOCKET_EVENTS.SERVICE_CREATED, syncService);
    socket.on(COMMUNITY_SOCKET_EVENTS.SERVICE_ASSIGNED, syncService);
    socket.on(COMMUNITY_SOCKET_EVENTS.SERVICE_UPDATED, syncService);
    socket.on(COMMUNITY_SOCKET_EVENTS.SAFETY_REPORT_CREATED, syncReport);
    socket.on(COMMUNITY_SOCKET_EVENTS.SAFETY_REPORT_UPDATED, syncReport);

    return () => {
      socket.disconnect();
    };
  }, []);

  const handleVolunteerApproval = async (
    volunteerUserId: string,
    approvalStatus: "approved" | "rejected" | "suspended"
  ) => {
    setError(null);
    setSuccessMsg(null);
    setIsBusy(true);
    try {
      const data = await apiFetch<{ profile: VolunteerProfile }>(
        `/api/volunteers/${volunteerUserId}/approval`,
        {
          method: "PATCH",
          body: JSON.stringify({
            approvalStatus,
            reviewNote: reviewNote.trim() || undefined,
          }),
        }
      );
      setVolunteers((prev) =>
        prev.map((v) =>
          v.user.id === data.profile.user.id ? data.profile : v
        )
      );
      setReviewNote("");
      setSuccessMsg(
        `${data.profile.user.name} marked as ${data.profile.approvalStatus}.`
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update volunteer approval"
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleAssignService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService || !assigneeId) return;
    setError(null);
    setSuccessMsg(null);
    setIsBusy(true);
    try {
      const data = await apiFetch<{ service: AssistanceServiceRequest }>(
        `/api/services/${selectedService.id}/assign`,
        {
          method: "PATCH",
          body: JSON.stringify({
            assigneeId,
            note: assignNote.trim() || undefined,
          }),
        }
      );
      setServices((prev) =>
        prev.map((s) => (s.id === data.service.id ? data.service : s))
      );
      setSelectedService(data.service);
      setAssignNote("");
      setSuccessMsg(
        `Assigned ${data.service.requestCode} to ${data.service.assignedTo?.name ?? "assignee"}.`
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to assign service request"
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleInvestigateReport = async (e: React.FormEvent) => {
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
            status: investigateStatus,
            note: auditNote.trim(),
            assignedInvestigatorId: investigatorId || null,
            investigationNotes: investigationNotes.trim() || undefined,
            resolutionSummary: resolutionSummary.trim() || undefined,
          }),
        }
      );
      setReports((prev) =>
        prev.map((r) => (r.id === data.report.id ? data.report : r))
      );
      setSelectedReport(data.report);
      setAuditNote("");
      setSuccessMsg(
        `Updated confidential report ${data.report.reportCode} to ${data.report.status}.`
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update safety report"
      );
    } finally {
      setIsBusy(false);
    }
  };

  const assignablePool = [
    ...approvedVolunteers.map((v) => ({
      id: v.user.id,
      label: `${v.user.name} (Approved Volunteer • ${v.locality || "No locality"})`,
    })),
    ...personnel.map((p) => ({
      id: p.id,
      label: `${p.name} (Support Personnel)`,
    })),
  ];

  return (
    <div className="space-y-8">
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

      {/* Volunteer Management */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            <CardTitle className="text-xl">Volunteer Management</CardTitle>
          </div>
          <CardDescription>
            Approve volunteers before they can receive service assignments
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-w-md space-y-1.5">
            <Label htmlFor="admin-vol-note">
              Review Note (applied on next approval action)
            </Label>
            <Input
              id="admin-vol-note"
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Optional verification note"
            />
          </div>

          {volunteers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No volunteer accounts registered yet.
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {volunteers.map((v) => (
                <div
                  key={v.id}
                  className="space-y-3 rounded-xl border border-border p-4 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">{v.user.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {v.user.email} &middot; {v.locality || "No locality"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <VolunteerApprovalBadge status={v.approvalStatus} />
                      <VolunteerAvailabilityBadge
                        status={v.availabilityStatus}
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Skills:{" "}
                    {v.skills.map((s) => SERVICE_TYPE_LABELS[s]).join(", ")}
                    {" • "}Completed: {v.completedTasksCount}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={isBusy || v.approvalStatus === "approved"}
                      onClick={() =>
                        void handleVolunteerApproval(v.user.id, "approved")
                      }
                    >
                      Approve
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy || v.approvalStatus === "rejected"}
                      onClick={() =>
                        void handleVolunteerApproval(v.user.id, "rejected")
                      }
                    >
                      Reject
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={isBusy || v.approvalStatus === "suspended"}
                      onClick={() =>
                        void handleVolunteerApproval(v.user.id, "suspended")
                      }
                    >
                      Suspend
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Assistance Services */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Wrench className="h-5 w-5 text-primary" />
              <CardTitle className="text-xl">
                Assistance Service Requests
              </CardTitle>
            </div>
            <CardDescription>
              Assign senior support requests to approved volunteers or personnel
            </CardDescription>
          </CardHeader>
          <CardContent>
            {services.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No assistance service requests submitted yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {services.map((item) => {
                  const isSelected = selectedService?.id === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedService(item)}
                        className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "border-primary bg-primary/5"
                            : "border-border bg-card hover:bg-secondary/50"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-muted-foreground">
                            {item.requestCode}
                          </span>
                          <ServiceStatusBadge status={item.status} />
                        </div>
                        <p className="mt-1.5 font-medium">{item.title}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {item.senior.name} &middot;{" "}
                          {SERVICE_TYPE_LABELS[item.serviceType]}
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
          {selectedService ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-muted-foreground">
                    {selectedService.requestCode}
                  </span>
                  <ServiceStatusBadge status={selectedService.status} />
                </div>
                <CardTitle className="text-xl">
                  {selectedService.title}
                </CardTitle>
                <CardDescription>
                  {SERVICE_TYPE_LABELS[selectedService.serviceType]} &middot;{" "}
                  {selectedService.senior.name} ({selectedService.location})
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <p className="rounded-lg border border-border bg-secondary/30 p-3">
                  {selectedService.description}
                </p>

                {selectedService.status === "requested" ||
                selectedService.status === "assigned" ? (
                  <form
                    onSubmit={handleAssignService}
                    className="space-y-3 border-t border-border pt-4"
                  >
                    <h4 className="font-semibold">
                      Assign Approved Volunteer / Personnel
                    </h4>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="srv-assignee">Assignee</Label>
                        <select
                          id="srv-assignee"
                          value={assigneeId}
                          onChange={(e) => setAssigneeId(e.target.value)}
                          className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
                        >
                          <option value="">Select assignee...</option>
                          {assignablePool.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="srv-assign-note">Note (optional)</Label>
                        <Input
                          id="srv-assign-note"
                          value={assignNote}
                          onChange={(e) => setAssignNote(e.target.value)}
                          placeholder="Instructions for assignee"
                        />
                      </div>
                    </div>
                    <Button type="submit" disabled={!assigneeId || isBusy}>
                      Assign Service Request
                    </Button>
                  </form>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      {/* Confidential Abuse & Fraud Reports */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="border-amber-200/80 lg:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-amber-700" />
              <CardTitle className="text-xl">
                Confidential Safety &amp; Fraud Reports
              </CardTitle>
            </div>
            <CardDescription>
              Restricted to authorized administrators and assigned investigators
            </CardDescription>
          </CardHeader>
          <CardContent>
            {reports.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No abuse or fraud reports submitted.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {reports.map((r) => {
                  const isSelected = selectedReport?.id === r.id;
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedReport(r)}
                        className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "border-amber-600 bg-amber-50/50"
                            : "border-border bg-card hover:bg-secondary/50"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-muted-foreground">
                            {r.reportCode}
                          </span>
                          <SafetyReportStatusBadge status={r.status} />
                        </div>
                        <p className="mt-1.5 font-medium">{r.subject}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {SAFETY_REPORT_CATEGORY_LABELS[r.category]} &middot;{" "}
                          {r.senior.name}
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
          {selectedReport ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-muted-foreground">
                    {selectedReport.reportCode}
                  </span>
                  <SafetyReportStatusBadge status={selectedReport.status} />
                </div>
                <CardTitle className="text-xl">
                  {selectedReport.subject}
                </CardTitle>
                <CardDescription>
                  {SAFETY_REPORT_CATEGORY_LABELS[selectedReport.category]}{" "}
                  &middot; Reported by {selectedReport.senior.name}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <p className="rounded-lg border border-border bg-secondary/30 p-3">
                  {selectedReport.description}
                </p>
                {selectedReport.suspectedParty ||
                selectedReport.incidentLocation ? (
                  <p className="text-xs text-muted-foreground">
                    Location: {selectedReport.incidentLocation || "N/A"} &middot;
                    Suspected party: {selectedReport.suspectedParty || "N/A"}
                  </p>
                ) : null}

                {selectedReport.status !== "closed" ? (
                  <form
                    onSubmit={handleInvestigateReport}
                    className="space-y-3 border-t border-border pt-4"
                  >
                    <h4 className="font-semibold">Investigation &amp; Audit</h4>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="rpt-inv-status">Status</Label>
                        <select
                          id="rpt-inv-status"
                          value={investigateStatus}
                          onChange={(e) =>
                            setInvestigateStatus(
                              e.target.value as
                                | "under_investigation"
                                | "action_taken"
                                | "resolved"
                                | "closed"
                            )
                          }
                          className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
                        >
                          <option value="under_investigation">
                            Under Investigation
                          </option>
                          <option value="action_taken">Action Taken</option>
                          <option value="resolved">Resolved</option>
                          <option value="closed">Closed</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="rpt-investigator">
                          Assign Personnel Investigator (optional)
                        </Label>
                        <select
                          id="rpt-investigator"
                          value={investigatorId}
                          onChange={(e) => setInvestigatorId(e.target.value)}
                          className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
                        >
                          <option value="">Admin only (unassigned)</option>
                          {personnel.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.email})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="rpt-audit-note">
                        Audit Log Entry (required)
                      </Label>
                      <Input
                        id="rpt-audit-note"
                        value={auditNote}
                        onChange={(e) => setAuditNote(e.target.value)}
                        placeholder="Investigation step taken"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="rpt-priv-notes">
                          Restricted Investigation Notes
                        </Label>
                        <Textarea
                          id="rpt-priv-notes"
                          value={investigationNotes}
                          onChange={(e) =>
                            setInvestigationNotes(e.target.value)
                          }
                          placeholder="Internal notes (hidden from senior)"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="rpt-res-summary">
                          Senior-Visible Outcome Summary
                        </Label>
                        <Textarea
                          id="rpt-res-summary"
                          value={resolutionSummary}
                          onChange={(e) => setResolutionSummary(e.target.value)}
                          placeholder="Outcome summary shared with senior"
                        />
                      </div>
                    </div>

                    <Button type="submit" disabled={isBusy}>
                      Save Investigation Update
                    </Button>
                  </form>
                ) : null}

                <div className="border-t border-border pt-3">
                  <h4 className="mb-2 font-semibold">Restricted Audit Trail</h4>
                  <ol className="space-y-2 text-xs">
                    {selectedReport.auditHistory.map((entry, idx) => (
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
                        <p className="mt-0.5 text-muted-foreground">
                          {entry.actor.name} ({ROLE_LABELS[entry.actor.role]})
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
