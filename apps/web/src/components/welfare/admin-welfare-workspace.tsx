"use client";

import * as React from "react";
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Landmark,
  Pencil,
  Plus,
  RefreshCw,
} from "lucide-react";
import {
  WELFARE_APPLICATION_STATUS_LABELS,
  WELFARE_APPLICATION_STATUSES,
  WELFARE_DOCUMENT_TYPE_LABELS,
  WELFARE_SCHEME_CATEGORIES,
  WELFARE_SCHEME_CATEGORY_LABELS,
  type WelfareApplicationStatus,
  type WelfareAssistanceRequest,
  type WelfareHelperOption,
  type WelfareHelpersListData,
  type WelfareRequestDetailData,
  type WelfareRequestsListData,
  type WelfareScheme,
  type WelfareSchemeCategory,
  type WelfareSchemeDetailData,
  type WelfareSchemesListData,
} from "@adulthood/shared";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import { openProtectedWelfareDocument } from "@/lib/identity-client";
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

const SELECT_CLASS =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function splitLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export function AdminWelfareWorkspace() {
  const [schemesData, setSchemesData] =
    React.useState<WelfareSchemesListData | null>(null);
  const [requestsData, setRequestsData] =
    React.useState<WelfareRequestsListData | null>(null);
  const [helpers, setHelpers] = React.useState<WelfareHelperOption[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );

  // Filters
  const [reqStatusFilter, setReqStatusFilter] = React.useState<
    WelfareApplicationStatus | "all"
  >("all");
  const [pendingDocsOnly, setPendingDocsOnly] = React.useState(false);

  // Create / Edit Scheme form state
  const [showSchemeForm, setShowSchemeForm] = React.useState(false);
  const [editingSchemeId, setEditingSchemeId] = React.useState<string | null>(
    null
  );
  const [sName, setSName] = React.useState("");
  const [sCategory, setSCategory] =
    React.useState<WelfareSchemeCategory>("old_age_pension");
  const [sDepartment, setSDepartment] = React.useState("");
  const [sDescription, setSDescription] = React.useState("");
  const [sEligibility, setSEligibility] = React.useState("");
  const [sMinAge, setSMinAge] = React.useState("");
  const [sBenefits, setSBenefits] = React.useState("");
  const [sDocs, setSDocs] = React.useState("");
  const [sProcedure, setSProcedure] = React.useState("");
  const [sOfficialUrl, setSOfficialUrl] = React.useState("https://");
  const [sPortalName, setSPortalName] = React.useState("");
  const [sLevel, setSLevel] = React.useState<"central" | "state">("state");
  const [sState, setSState] = React.useState("Rajasthan");
  const [sDistricts, setSDistricts] = React.useState("");
  const [sLastVerified, setSLastVerified] = React.useState(
    new Date().toISOString().slice(0, 10)
  );
  const [sActive, setSActive] = React.useState(true);
  const [isSavingScheme, setIsSavingScheme] = React.useState(false);

  // Request review edits
  const [assignSelections, setAssignSelections] = React.useState<
    Record<string, string>
  >({});
  const [statusSelections, setStatusSelections] = React.useState<
    Record<string, WelfareApplicationStatus>
  >({});
  const [publicNotes, setPublicNotes] = React.useState<Record<string, string>>(
    {}
  );
  const [internalNotes, setInternalNotes] = React.useState<
    Record<string, string>
  >({});

  const buildReqQuery = React.useCallback(() => {
    const params = new URLSearchParams();
    if (pendingDocsOnly) {
      params.set("pendingDocuments", "true");
    } else if (reqStatusFilter !== "all") {
      params.set("status", reqStatusFilter);
    }
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  }, [reqStatusFilter, pendingDocsOnly]);

  const reloadAll = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const [schemesRes, requestsRes, helpersRes] = await Promise.all([
        apiFetch<WelfareSchemesListData>(
          "/api/welfare/schemes?includeInactive=true",
          { method: "GET" }
        ),
        apiFetch<WelfareRequestsListData>(
          `/api/welfare/requests${buildReqQuery()}`,
          { method: "GET" }
        ),
        apiFetch<WelfareHelpersListData>("/api/welfare/helpers", {
          method: "GET",
        }),
      ]);
      setSchemesData(schemesRes);
      setRequestsData(requestsRes);
      setHelpers(helpersRes.helpers);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load welfare workspace"
      );
    } finally {
      setIsLoading(false);
    }
  }, [buildReqQuery]);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<WelfareSchemesListData>(
        "/api/welfare/schemes?includeInactive=true",
        { method: "GET" }
      ),
      apiFetch<WelfareRequestsListData>(
        `/api/welfare/requests${buildReqQuery()}`,
        { method: "GET" }
      ),
      apiFetch<WelfareHelpersListData>("/api/welfare/helpers", {
        method: "GET",
      }),
    ])
      .then(([schemesRes, requestsRes, helpersRes]) => {
        if (!active) return;
        setSchemesData(schemesRes);
        setRequestsData(requestsRes);
        setHelpers(helpersRes.helpers);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load welfare workspace"
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [buildReqQuery]);

  const openCreateScheme = () => {
    setEditingSchemeId(null);
    setSName("");
    setSCategory("old_age_pension");
    setSDepartment("");
    setSDescription("");
    setSEligibility("");
    setSMinAge("");
    setSBenefits("");
    setSDocs("");
    setSProcedure("");
    setSOfficialUrl("https://");
    setSPortalName("");
    setSLevel("state");
    setSState("Rajasthan");
    setSDistricts("");
    setSLastVerified(new Date().toISOString().slice(0, 10));
    setSActive(true);
    setShowSchemeForm(true);
  };

  const openEditScheme = (scheme: WelfareScheme) => {
    setEditingSchemeId(scheme.id);
    setSName(scheme.name);
    setSCategory(scheme.category);
    setSDepartment(scheme.governmentDepartment);
    setSDescription(scheme.description);
    setSEligibility(scheme.eligibilityCriteria.join("\n"));
    setSMinAge(scheme.minimumAge !== null ? String(scheme.minimumAge) : "");
    setSBenefits(scheme.benefits.join("\n"));
    setSDocs(scheme.requiredDocuments.join("\n"));
    setSProcedure(scheme.applicationProcedure.join("\n"));
    setSOfficialUrl(scheme.officialUrl);
    setSPortalName(scheme.sourcePortalName);
    setSLevel(scheme.geographicAvailability.level);
    setSState(scheme.geographicAvailability.state);
    setSDistricts(scheme.geographicAvailability.districts.join(", "));
    setSLastVerified(scheme.lastVerifiedDate);
    setSActive(scheme.isActive);
    setShowSchemeForm(true);
  };

  const handleSaveScheme = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSavingScheme(true);

    const payload = {
      name: sName.trim(),
      category: sCategory,
      description: sDescription.trim(),
      governmentDepartment: sDepartment.trim(),
      eligibilityCriteria: splitLines(sEligibility),
      minimumAge: sMinAge.trim() ? Number(sMinAge.trim()) : null,
      benefits: splitLines(sBenefits),
      requiredDocuments: splitLines(sDocs),
      applicationProcedure: splitLines(sProcedure),
      officialUrl: sOfficialUrl.trim(),
      sourcePortalName: sPortalName.trim(),
      geographicAvailability: {
        level: sLevel,
        state: sState.trim(),
        districts: sDistricts
          .split(",")
          .map((d) => d.trim())
          .filter(Boolean),
      },
      lastVerifiedDate: sLastVerified.trim(),
      isActive: sActive,
    };

    try {
      if (editingSchemeId) {
        await apiFetch<WelfareSchemeDetailData>(
          `/api/welfare/schemes/${editingSchemeId}`,
          { method: "PATCH", body: JSON.stringify(payload) }
        );
        setSuccessMessage(`Updated scheme "${payload.name}".`);
      } else {
        await apiFetch<WelfareSchemeDetailData>("/api/welfare/schemes", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSuccessMessage(`Created scheme "${payload.name}".`);
      }
      setShowSchemeForm(false);
      await reloadAll();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Failed to save scheme"
      );
    } finally {
      setIsSavingScheme(false);
    }
  };

  const handleToggleSchemeActive = async (scheme: WelfareScheme) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await apiFetch<WelfareSchemeDetailData>(
        `/api/welfare/schemes/${scheme.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ isActive: !scheme.isActive }),
        }
      );
      setSuccessMessage(
        `${scheme.name} marked ${!scheme.isActive ? "active" : "inactive"}.`
      );
      await reloadAll();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to toggle scheme status"
      );
    }
  };

  const handleAssignHelper = async (req: WelfareAssistanceRequest) => {
    const helperId = assignSelections[req.id];
    if (!helperId) {
      setErrorMessage("Please choose an authorized helper first.");
      return;
    }
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await apiFetch<WelfareRequestDetailData>(
        `/api/welfare/requests/${req.id}/assign`,
        {
          method: "PATCH",
          body: JSON.stringify({ helperId }),
        }
      );
      setSuccessMessage(`Assigned helper to ${req.requestCode}.`);
      await reloadAll();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Failed to assign helper"
      );
    }
  };

  const handleUpdateRequestStatus = async (req: WelfareAssistanceRequest) => {
    const nextStatus = statusSelections[req.id] ?? req.status;
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await apiFetch<WelfareRequestDetailData>(
        `/api/welfare/requests/${req.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: nextStatus,
            note: publicNotes[req.id]?.trim() || undefined,
            internalNote: internalNotes[req.id]?.trim() || undefined,
          }),
        }
      );
      setSuccessMessage(`Updated ${req.requestCode} status.`);
      setPublicNotes((prev) => ({ ...prev, [req.id]: "" }));
      setInternalNotes((prev) => ({ ...prev, [req.id]: "" }));
      await reloadAll();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update request status"
      );
    }
  };

  const stats = requestsData?.statistics;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <Landmark className="h-5 w-5 text-primary" />
            Pension &amp; Government Welfare Management
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage official scheme listings, review application assistance
            requests, track pending documents, and assign authorized helpers.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void reloadAll()}
            disabled={isLoading}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button size="sm" onClick={openCreateScheme}>
            <Plus className="h-4 w-4" />
            Add Scheme
          </Button>
        </div>
      </div>

      {stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Assistance Requests</CardDescription>
              <CardTitle className="text-2xl">{stats.totalRequests}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Pending Documents</CardDescription>
              <CardTitle className="text-2xl text-amber-700">
                {stats.pendingDocumentRequests}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Unassigned Requests</CardDescription>
              <CardTitle className="text-2xl">
                {stats.unassignedRequests}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Submitted / Completed</CardDescription>
              <CardTitle className="text-2xl text-emerald-700">
                {stats.submittedByUserCount + stats.completedCount}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Active Schemes</CardDescription>
              <CardTitle className="text-2xl">
                {stats.activeSchemes} / {stats.totalSchemes}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>
      )}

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

      {showSchemeForm && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="text-lg">
              {editingSchemeId
                ? "Edit Government Welfare Scheme"
                : "Create Government Welfare Scheme"}
            </CardTitle>
            <CardDescription>
              Enter factual details strictly from official government sources
              and record the official URL and verification date.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveScheme} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1">
                  <Label>Scheme name</Label>
                  <Input
                    value={sName}
                    onChange={(e) => setSName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Category</Label>
                  <select
                    className={SELECT_CLASS}
                    value={sCategory}
                    onChange={(e) =>
                      setSCategory(e.target.value as WelfareSchemeCategory)
                    }
                  >
                    {WELFARE_SCHEME_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {WELFARE_SCHEME_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Government department</Label>
                  <Input
                    value={sDepartment}
                    onChange={(e) => setSDepartment(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Official source portal name</Label>
                  <Input
                    value={sPortalName}
                    onChange={(e) => setSPortalName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Official application URL</Label>
                  <Input
                    type="url"
                    value={sOfficialUrl}
                    onChange={(e) => setSOfficialUrl(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Last verified date</Label>
                  <Input
                    type="date"
                    value={sLastVerified}
                    onChange={(e) => setSLastVerified(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Scope level</Label>
                  <select
                    className={SELECT_CLASS}
                    value={sLevel}
                    onChange={(e) =>
                      setSLevel(e.target.value as "central" | "state")
                    }
                  >
                    <option value="central">Central (All India)</option>
                    <option value="state">State-level</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>State / region</Label>
                  <Input
                    value={sState}
                    onChange={(e) => setSState(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Districts (comma-separated, optional)</Label>
                  <Input
                    placeholder="Jaipur, Jodhpur, Udaipur"
                    value={sDistricts}
                    onChange={(e) => setSDistricts(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Minimum age (optional)</Label>
                  <Input
                    type="number"
                    placeholder="60"
                    value={sMinAge}
                    onChange={(e) => setSMinAge(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label>Description</Label>
                <Textarea
                  rows={2}
                  value={sDescription}
                  onChange={(e) => setSDescription(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1">
                  <Label>Eligibility criteria (one per line)</Label>
                  <Textarea
                    rows={3}
                    value={sEligibility}
                    onChange={(e) => setSEligibility(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Benefits (one per line)</Label>
                  <Textarea
                    rows={3}
                    value={sBenefits}
                    onChange={(e) => setSBenefits(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Required documents (one per line)</Label>
                  <Textarea
                    rows={3}
                    value={sDocs}
                    onChange={(e) => setSDocs(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Application procedure (one per line)</Label>
                  <Textarea
                    rows={3}
                    value={sProcedure}
                    onChange={(e) => setSProcedure(e.target.value)}
                    required
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={sActive}
                  onChange={(e) => setSActive(e.target.checked)}
                />
                Active in public senior directory
              </label>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowSchemeForm(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSavingScheme}>
                  {isSavingScheme ? "Saving..." : "Save Scheme"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Scheme Directory Admin List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            Official Scheme Directory ({schemesData?.schemes.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2.5">
            {(schemesData?.schemes ?? []).map((scheme) => (
              <div
                key={scheme.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-border p-3 text-sm sm:flex-row sm:items-center"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-primary">
                      {scheme.schemeCode}
                    </span>
                    <span className="font-semibold">{scheme.name}</span>
                    <Badge variant={scheme.isActive ? "default" : "secondary"}>
                      {scheme.isActive ? "Active" : "Inactive"}
                    </Badge>
                    <Badge variant="outline">
                      {scheme.geographicAvailability.state}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {scheme.governmentDepartment} &middot; Verified{" "}
                    {scheme.lastVerifiedDate} &middot;{" "}
                    <a
                      href={scheme.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-primary hover:underline"
                    >
                      Portal <ExternalLink className="h-3 w-3" />
                    </a>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openEditScheme(scheme)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleToggleSchemeActive(scheme)}
                  >
                    {scheme.isActive ? "Deactivate" : "Activate"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Application Assistance Queue */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg">
                Application Assistance Requests
              </CardTitle>
              <CardDescription>
                Assign authorized personnel or approved volunteers, inspect
                uploaded documents, and update status.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={pendingDocsOnly}
                  onChange={(e) => setPendingDocsOnly(e.target.checked)}
                />
                Documents Pending Only
              </label>
              <select
                aria-label="Filter requests by status"
                className={`${SELECT_CLASS} w-48`}
                value={reqStatusFilter}
                disabled={pendingDocsOnly}
                onChange={(e) =>
                  setReqStatusFilter(
                    e.target.value as WelfareApplicationStatus | "all"
                  )
                }
              >
                <option value="all">All Statuses</option>
                {WELFARE_APPLICATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {WELFARE_APPLICATION_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {!requestsData || requestsData.requests.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No welfare application assistance requests match the filter.
            </p>
          ) : (
            <div className="space-y-4">
              {requestsData.requests.map((req) => (
                <div
                  key={req.id}
                  className="space-y-3 rounded-lg border border-border p-4 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-primary">
                          {req.requestCode}
                        </span>
                        <span className="font-semibold">{req.scheme.name}</span>
                        <Badge variant="outline">
                          {WELFARE_APPLICATION_STATUS_LABELS[req.status]}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Senior: {req.senior.name} ({req.senior.email})
                        {req.seniorIdentityNumber
                          ? ` · ID: ${req.seniorIdentityNumber}`
                          : ""}
                        {req.assignedHelper
                          ? ` · Helper: ${req.assignedHelper.name} (${req.assignedHelper.role})`
                          : " · Unassigned"}
                      </p>
                    </div>
                  </div>

                  {req.documents.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {req.documents.map((doc) => (
                        <Button
                          key={doc.id}
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            void openProtectedWelfareDocument(
                              req.id,
                              doc.id,
                              doc.fileName
                            )
                          }
                        >
                          <FileText className="h-3.5 w-3.5" />
                          {doc.title} ({WELFARE_DOCUMENT_TYPE_LABELS[doc.documentType]})
                        </Button>
                      ))}
                    </div>
                  )}

                  <div className="grid gap-3 md:grid-cols-[1fr_auto]">
                    <select
                      aria-label={`Select helper for ${req.requestCode}`}
                      className={SELECT_CLASS}
                      value={
                        assignSelections[req.id] ??
                        req.assignedHelper?.id ??
                        ""
                      }
                      onChange={(e) =>
                        setAssignSelections((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }))
                      }
                    >
                      <option value="">Select authorized helper...</option>
                      {helpers.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name} ({h.role})
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleAssignHelper(req)}
                    >
                      Assign Helper
                    </Button>
                  </div>

                  <div className="grid gap-3 md:grid-cols-3">
                    <select
                      aria-label={`Status for ${req.requestCode}`}
                      className={SELECT_CLASS}
                      value={statusSelections[req.id] ?? req.status}
                      onChange={(e) =>
                        setStatusSelections((prev) => ({
                          ...prev,
                          [req.id]: e.target.value as WelfareApplicationStatus,
                        }))
                      }
                    >
                      {WELFARE_APPLICATION_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {WELFARE_APPLICATION_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                    <Input
                      placeholder="Applicant-visible note..."
                      value={publicNotes[req.id] ?? ""}
                      onChange={(e) =>
                        setPublicNotes((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }))
                      }
                    />
                    <Input
                      placeholder="Internal note (hidden from senior)..."
                      value={internalNotes[req.id] ?? ""}
                      onChange={(e) =>
                        setInternalNotes((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleUpdateRequestStatus(req)}
                  >
                    Update Request Status
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
