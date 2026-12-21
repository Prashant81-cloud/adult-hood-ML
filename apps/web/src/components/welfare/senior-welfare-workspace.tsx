"use client";

import * as React from "react";
import {
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileText,
  Landmark,
  Search,
  Send,
  ShieldCheck,
  Upload,
} from "lucide-react";
import {
  IDENTITY_DOCUMENT_MAX_BYTES,
  WELFARE_APPLICATION_STATUS_LABELS,
  WELFARE_DOCUMENT_TYPE_LABELS,
  WELFARE_DOCUMENT_TYPES,
  WELFARE_ELIGIBILITY_DISCLAIMER,
  WELFARE_SCHEME_CATEGORIES,
  WELFARE_SCHEME_CATEGORY_LABELS,
  WELFARE_SUBMISSION_DISCLAIMER,
  type WelfareApplicationStatus,
  type WelfareAssistanceRequest,
  type WelfareDocumentType,
  type WelfareRequestDetailData,
  type WelfareRequestsListData,
  type WelfareScheme,
  type WelfareSchemeCategory,
  type WelfareSchemesListData,
} from "@adulthood/shared";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import {
  openProtectedWelfareDocument,
  readFileAsDataUrl,
} from "@/lib/identity-client";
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
  "flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const REQUEST_STATUS_VARIANT: Record<
  WelfareApplicationStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  requested: "secondary",
  under_review: "secondary",
  documents_pending: "destructive",
  assistance_assigned: "default",
  application_in_progress: "default",
  submitted_by_user: "default",
  completed: "default",
  rejected: "destructive",
};

export function SeniorWelfareWorkspace() {
  const [schemesData, setSchemesData] =
    React.useState<WelfareSchemesListData | null>(null);
  const [requests, setRequests] = React.useState<WelfareAssistanceRequest[]>(
    []
  );
  const [isLoadingSchemes, setIsLoadingSchemes] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );

  // Discovery filters & consent
  const [searchTerm, setSearchTerm] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState<
    WelfareSchemeCategory | "all"
  >("all");
  const [stateFilter, setStateFilter] = React.useState("all");
  const [districtFilter, setDistrictFilter] = React.useState("");
  const [useProfileConsent, setUseProfileConsent] = React.useState(false);
  const [selectedScheme, setSelectedScheme] =
    React.useState<WelfareScheme | null>(null);

  // Application assistance request creation
  const [applicantNotes, setApplicantNotes] = React.useState("");
  const [shareProfileConsent, setShareProfileConsent] = React.useState(false);
  const [isCreatingRequest, setIsCreatingRequest] = React.useState(false);

  // Document upload per selected request
  const [activeUploadReqId, setActiveUploadReqId] = React.useState<
    string | null
  >(null);
  const [docType, setDocType] =
    React.useState<WelfareDocumentType>("identity_document");
  const [docTitle, setDocTitle] = React.useState("");
  const [docFile, setDocFile] = React.useState<File | null>(null);
  const [isUploadingDoc, setIsUploadingDoc] = React.useState(false);

  const buildSchemesQuery = React.useCallback(() => {
    const params = new URLSearchParams();
    if (searchTerm.trim()) params.set("search", searchTerm.trim());
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    if (stateFilter !== "all") params.set("state", stateFilter);
    if (districtFilter.trim()) params.set("district", districtFilter.trim());
    if (useProfileConsent) params.set("useProfileConsent", "true");
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  }, [
    searchTerm,
    categoryFilter,
    stateFilter,
    districtFilter,
    useProfileConsent,
  ]);

  const reloadRequests = React.useCallback(async () => {
    try {
      const res = await apiFetch<WelfareRequestsListData>(
        "/api/welfare/requests",
        { method: "GET" }
      );
      setRequests(res.requests);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load welfare requests"
      );
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    apiFetch<WelfareSchemesListData>(
      `/api/welfare/schemes${buildSchemesQuery()}`,
      { method: "GET" }
    )
      .then((res) => {
        if (!active) return;
        setSchemesData(res);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Failed to load government scheme directory"
        );
      })
      .finally(() => {
        if (active) setIsLoadingSchemes(false);
      });

    return () => {
      active = false;
    };
  }, [buildSchemesQuery]);

  React.useEffect(() => {
    let active = true;
    apiFetch<WelfareRequestsListData>("/api/welfare/requests", {
      method: "GET",
    })
      .then((res) => {
        if (active) setRequests(res.requests);
      })
      .catch(() => {
        // Surfaced via error alert if schemes fail too
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRequestAssistance = async (scheme: WelfareScheme) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsCreatingRequest(true);
    try {
      const res = await apiFetch<WelfareRequestDetailData>(
        "/api/welfare/requests",
        {
          method: "POST",
          body: JSON.stringify({
            schemeId: scheme.id,
            applicantNotes: applicantNotes.trim(),
            consentProfileGuidance: shareProfileConsent,
          }),
        }
      );
      setSuccessMessage(
        `Created assistance request ${res.request.requestCode} for ${scheme.name}.`
      );
      setApplicantNotes("");
      setSelectedScheme(null);
      await reloadRequests();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Unable to create assistance request"
      );
    } finally {
      setIsCreatingRequest(false);
    }
  };

  const handleUploadDoc = async (e: React.FormEvent, requestId: string) => {
    e.preventDefault();
    if (!docFile) {
      setErrorMessage("Choose a file (PDF, JPG, PNG, or WebP) to upload.");
      return;
    }
    if (docFile.size > IDENTITY_DOCUMENT_MAX_BYTES) {
      setErrorMessage(
        `Document must be under ${Math.round(IDENTITY_DOCUMENT_MAX_BYTES / 1000)} KB.`
      );
      return;
    }

    setErrorMessage(null);
    setSuccessMessage(null);
    setIsUploadingDoc(true);
    try {
      const contentBase64 = await readFileAsDataUrl(docFile);
      await apiFetch<WelfareRequestDetailData>(
        `/api/welfare/requests/${requestId}/documents`,
        {
          method: "POST",
          body: JSON.stringify({
            documentType: docType,
            title: docTitle.trim() || docFile.name,
            fileName: docFile.name,
            mimeType: docFile.type || "application/pdf",
            contentBase64,
          }),
        }
      );
      setSuccessMessage("Document uploaded securely to your assistance request.");
      setDocTitle("");
      setDocFile(null);
      setActiveUploadReqId(null);
      await reloadRequests();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to upload supporting document"
      );
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const handleMarkSubmittedByUser = async (requestId: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await apiFetch<WelfareRequestDetailData>(
        `/api/welfare/requests/${requestId}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: "submitted_by_user",
            note: "Applicant confirmed submission on the official government portal",
          }),
        }
      );
      setSuccessMessage(
        "Recorded that you submitted your application on the official government portal."
      );
      await reloadRequests();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update request status"
      );
    }
  };

  return (
    <section className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Landmark className="h-6 w-6 text-primary" />
          Government Pension &amp; Welfare Schemes
        </h2>
        <p className="text-base text-muted-foreground">
          Discover official Indian Central &amp; Rajasthan pension and welfare
          programs, check document requirements, and request guided application
          support.
        </p>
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

      {/* Scheme Discovery Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Scheme Directory &amp; Eligibility Guidance</CardTitle>
          <CardDescription>{WELFARE_ELIGIBILITY_DISCLAIMER}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="h-11 pl-9 text-base"
                placeholder="Search pension, Ayushman, ration, housing..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <select
              aria-label="Filter schemes by category"
              className={SELECT_CLASS}
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(
                  e.target.value as WelfareSchemeCategory | "all"
                )
              }
            >
              <option value="all">All Categories</option>
              {WELFARE_SCHEME_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {WELFARE_SCHEME_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter schemes by state"
              className={SELECT_CLASS}
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
            >
              <option value="all">All States (incl. Central)</option>
              {(schemesData?.states ?? []).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-secondary/30 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-input"
                checked={useProfileConsent}
                onChange={(e) => setUseProfileConsent(e.target.checked)}
              />
              Use my Digital Senior Identity age &amp; state (with consent) for
              indicative eligibility guidance
            </label>

            <Input
              className="h-10 w-52 text-sm"
              placeholder="Optional district filter (e.g., Jaipur)"
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
            />
          </div>

          {isLoadingSchemes && !schemesData ? (
            <p className="text-sm text-muted-foreground">
              Loading official scheme directory...
            </p>
          ) : !schemesData || schemesData.schemes.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No schemes match the current search and location filters.
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {schemesData.schemes.map((scheme) => (
                <Card key={scheme.id} className="flex flex-col justify-between">
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">
                        {WELFARE_SCHEME_CATEGORY_LABELS[scheme.category]}
                      </Badge>
                      <Badge variant="secondary">
                        {scheme.geographicAvailability.level === "central"
                          ? "All India (Central)"
                          : scheme.geographicAvailability.state}
                      </Badge>
                    </div>
                    <CardTitle className="text-lg">{scheme.name}</CardTitle>
                    <CardDescription>
                      {scheme.governmentDepartment}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-3 text-sm">
                    <p className="text-muted-foreground">{scheme.description}</p>

                    {scheme.eligibilityGuidance &&
                      scheme.eligibilityGuidance.consentUsed && (
                        <div className="rounded-md border border-primary/30 bg-primary/5 p-2.5 text-xs">
                          <p className="font-semibold text-primary">
                            Indicative Profile Check (with your consent)
                          </p>
                          <p className="mt-0.5">
                            {scheme.eligibilityGuidance.summary}
                          </p>
                        </div>
                      )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>Verified: {scheme.lastVerifiedDate}</span>
                      <a
                        href={scheme.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        {scheme.sourcePortalName}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedScheme(scheme)}
                      >
                        <ClipboardList className="h-4 w-4" />
                        Details &amp; Request Assistance
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Selected Scheme Details & Request Form */}
      {selectedScheme && (
        <Card className="border-2 border-primary/40">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-xl">{selectedScheme.name}</CardTitle>
                <CardDescription>
                  {selectedScheme.governmentDepartment} &middot; Code:{" "}
                  {selectedScheme.schemeCode}
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedScheme(null)}
              >
                Close
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-5 text-sm">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="font-semibold">Eligibility Criteria</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
                  {selectedScheme.eligibilityCriteria.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold">Benefits</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
                  {selectedScheme.benefits.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold">Required Documents Checklist</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
                  {selectedScheme.requiredDocuments.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold">Application Procedure</p>
                <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted-foreground">
                  {selectedScheme.applicationProcedure.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ol>
              </div>
            </div>

            {selectedScheme.eligibilityGuidance &&
              selectedScheme.eligibilityGuidance.consentUsed && (
                <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                  <p className="font-semibold">
                    Indicative Guidance Breakdown
                  </p>
                  <ul className="mt-1 space-y-1 text-xs">
                    {selectedScheme.eligibilityGuidance.checks.map((c, idx) => (
                      <li key={idx}>
                        <span className="font-medium">{c.label}:</span>{" "}
                        {c.detail}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {selectedScheme.eligibilityGuidance.disclaimer}
                  </p>
                </div>
              )}

            <div className="space-y-3 rounded-lg border border-border bg-secondary/30 p-4">
              <p className="font-semibold">
                Request Guided Application Assistance
              </p>
              <p className="text-xs text-muted-foreground">
                {WELFARE_SUBMISSION_DISCLAIMER}
              </p>
              <Textarea
                rows={2}
                placeholder="Optional details for our coordinator/helper (e.g., which documents you already have or preferred help time)..."
                value={applicantNotes}
                onChange={(e) => setApplicantNotes(e.target.value)}
              />
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-input"
                  checked={shareProfileConsent}
                  onChange={(e) => setShareProfileConsent(e.target.checked)}
                />
                Share my Digital Identity state, district, and age (with consent)
                with the assigned helper
              </label>

              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  size="lg"
                  disabled={isCreatingRequest}
                  onClick={() => void handleRequestAssistance(selectedScheme)}
                >
                  <Send className="h-4 w-4" />
                  {isCreatingRequest
                    ? "Submitting request..."
                    : "Request Application Assistance"}
                </Button>
                <a
                  href={selectedScheme.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button type="button" variant="outline" size="lg">
                    Open Official Portal
                    <ExternalLink className="h-4 w-4" />
                  </Button>
                </a>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* My Welfare Assistance Requests */}
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">
            My Welfare Assistance Requests ({requests.length})
          </CardTitle>
          <CardDescription>{WELFARE_SUBMISSION_DISCLAIMER}</CardDescription>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              You have not requested welfare application assistance yet. Select
              any scheme above to get started.
            </p>
          ) : (
            <div className="space-y-4">
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="space-y-3 rounded-lg border border-border p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-primary">
                          {req.requestCode}
                        </span>
                        <span className="font-semibold">{req.scheme.name}</span>
                        <Badge variant={REQUEST_STATUS_VARIANT[req.status]}>
                          {WELFARE_APPLICATION_STATUS_LABELS[req.status]}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Assigned helper:{" "}
                        {req.assignedHelper
                          ? `${req.assignedHelper.name} (${req.assignedHelper.role})`
                          : "Awaiting assignment"}
                        {req.seniorIdentityNumber
                          ? ` · Identity: ${req.seniorIdentityNumber}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setActiveUploadReqId((prev) =>
                            prev === req.id ? null : req.id
                          )
                        }
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Attach Document
                      </Button>
                      {req.status !== "submitted_by_user" &&
                        req.status !== "completed" &&
                        req.status !== "rejected" && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void handleMarkSubmittedByUser(req.id)}
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Mark Submitted by Me
                          </Button>
                        )}
                    </div>
                  </div>

                  {req.documents.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {req.documents.map((d) => (
                        <Button
                          key={d.id}
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            void openProtectedWelfareDocument(
                              req.id,
                              d.id,
                              d.fileName
                            )
                          }
                        >
                          <FileText className="h-3.5 w-3.5" />
                          {d.title} ({WELFARE_DOCUMENT_TYPE_LABELS[d.documentType]})
                        </Button>
                      ))}
                    </div>
                  )}

                  {activeUploadReqId === req.id && (
                    <form
                      onSubmit={(e) => void handleUploadDoc(e, req.id)}
                      className="space-y-3 rounded-md border border-border bg-secondary/20 p-3"
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor={`wf-doc-type-${req.id}`}>
                            Document category
                          </Label>
                          <select
                            id={`wf-doc-type-${req.id}`}
                            className={SELECT_CLASS}
                            value={docType}
                            onChange={(e) =>
                              setDocType(e.target.value as WelfareDocumentType)
                            }
                          >
                            {WELFARE_DOCUMENT_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {WELFARE_DOCUMENT_TYPE_LABELS[t]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`wf-doc-title-${req.id}`}>
                            Document title
                          </Label>
                          <Input
                            id={`wf-doc-title-${req.id}`}
                            className="h-11"
                            placeholder="e.g., Pension Passbook / Income Cert"
                            value={docTitle}
                            onChange={(e) => setDocTitle(e.target.value)}
                          />
                        </div>
                      </div>
                      <Input
                        type="file"
                        accept=".pdf,image/jpeg,image/png,image/webp"
                        onChange={(e) =>
                          setDocFile(e.target.files?.[0] ?? null)
                        }
                      />
                      <Button type="submit" size="sm" disabled={isUploadingDoc}>
                        {isUploadingDoc ? "Uploading..." : "Upload Document"}
                      </Button>
                    </form>
                  )}

                  <div className="space-y-1 border-t border-border pt-2 text-xs text-muted-foreground">
                    {req.history
                      .slice()
                      .reverse()
                      .slice(0, 3)
                      .map((h, idx) => (
                        <p key={`${h.changedAt}-${idx}`}>
                          <span className="font-medium text-foreground">
                            {WELFARE_APPLICATION_STATUS_LABELS[h.status]}
                          </span>{" "}
                          &middot; {h.note} (
                          {new Date(h.changedAt).toLocaleString()})
                        </p>
                      ))}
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
