"use client";

import * as React from "react";
import Image from "next/image";
import {
  BadgeCheck,
  CheckCircle2,
  FileText,
  History,
  IdCard,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  IDENTITY_DOCUMENT_REVIEW_STATUSES,
  IDENTITY_DOCUMENT_TYPE_LABELS,
  IDENTITY_VERIFICATION_DISCLAIMER,
  IDENTITY_VERIFICATION_LABELS,
  IDENTITY_VERIFICATION_STATUSES,
  type AdminIdentitiesListData,
  type IdentityDocumentReviewStatus,
  type IdentityVerificationStatus,
  type SeniorIdentityRecord,
  type SeniorIdentityResponseData,
} from "@adulthood/shared";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import { openProtectedIdentityDocument } from "@/lib/identity-client";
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

const STATUS_BADGE_VARIANT: Record<
  IdentityVerificationStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  verified: "default",
  pending: "secondary",
  unverified: "outline",
  rejected: "destructive",
};

export function AdminIdentityWorkspace() {
  const [listData, setListData] = React.useState<AdminIdentitiesListData | null>(
    null
  );
  const [isLoading, setIsLoading] = React.useState(true);
  const [statusFilter, setStatusFilter] = React.useState<
    IdentityVerificationStatus | "all"
  >("pending");
  const [searchFilter, setSearchFilter] = React.useState("");

  const [selectedIdentity, setSelectedIdentity] =
    React.useState<SeniorIdentityRecord | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = React.useState(false);

  const [reviewStatus, setReviewStatus] =
    React.useState<IdentityVerificationStatus>("verified");
  const [rejectionReason, setRejectionReason] = React.useState("");
  const [adminNote, setAdminNote] = React.useState("");
  const [docDecisions, setDocDecisions] = React.useState<
    Record<string, IdentityDocumentReviewStatus>
  >({});

  const [isSubmittingReview, setIsSubmittingReview] = React.useState(false);
  const [isBusyQr, setIsBusyQr] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );

  const buildQueryString = React.useCallback(() => {
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (searchFilter.trim()) params.set("search", searchFilter.trim());
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  }, [statusFilter, searchFilter]);

  const loadIdentities = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await apiFetch<AdminIdentitiesListData>(
        `/api/identity/admin/list${buildQueryString()}`,
        { method: "GET" }
      );
      setListData(res);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load senior identities"
      );
    } finally {
      setIsLoading(false);
    }
  }, [buildQueryString]);

  React.useEffect(() => {
    let active = true;
    apiFetch<AdminIdentitiesListData>(
      `/api/identity/admin/list${buildQueryString()}`,
      { method: "GET" }
    )
      .then((res) => {
        if (!active) return;
        setListData(res);
        setErrorMessage(null);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load senior identities"
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [buildQueryString]);

  const syncReviewControls = (record: SeniorIdentityRecord) => {
    setSelectedIdentity(record);
    setReviewStatus(
      record.verificationStatus === "pending"
        ? "verified"
        : record.verificationStatus
    );
    setRejectionReason(record.rejectionReason ?? "");
    setAdminNote(record.reviewNotes ?? "");
    const nextDocs: Record<string, IdentityDocumentReviewStatus> = {};
    for (const d of record.documents) {
      nextDocs[d.id] = d.reviewStatus;
    }
    setDocDecisions(nextDocs);
  };

  const openIdentityDetail = async (id: string) => {
    setIsLoadingDetail(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await apiFetch<SeniorIdentityResponseData>(
        `/api/identity/admin/${id}`,
        { method: "GET" }
      );
      syncReviewControls(res.identity);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to load identity details"
      );
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIdentity) return;

    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmittingReview(true);

    try {
      const documentReviews = selectedIdentity.documents.map((doc) => ({
        documentId: doc.id,
        reviewStatus: docDecisions[doc.id] ?? doc.reviewStatus,
      }));

      const res = await apiFetch<SeniorIdentityResponseData>(
        `/api/identity/admin/${selectedIdentity.id}/verify`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: reviewStatus,
            reason:
              reviewStatus === "rejected" ? rejectionReason.trim() : undefined,
            note: adminNote.trim() || undefined,
            documentReviews,
          }),
        }
      );
      syncReviewControls(res.identity);
      setSuccessMessage(
        `Updated verification status for ${res.identity.identityNumber} to ${IDENTITY_VERIFICATION_LABELS[res.identity.verificationStatus]}.`
      );
      await loadIdentities();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to submit identity review"
      );
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleAdminQrAction = async (mode: "rotate" | "revoke") => {
    if (!selectedIdentity) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsBusyQr(true);
    try {
      const res = await apiFetch<SeniorIdentityResponseData>(
        `/api/identity/admin/${selectedIdentity.id}/qr/${mode}`,
        { method: "POST" }
      );
      syncReviewControls(res.identity);
      setSuccessMessage(
        mode === "revoke"
          ? `Revoked QR verification token for ${res.identity.identityNumber}.`
          : `Issued fresh QR verification token for ${res.identity.identityNumber}.`
      );
      await loadIdentities();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Failed to update QR token"
      );
    } finally {
      setIsBusyQr(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <IdCard className="h-5 w-5 text-primary" />
            Senior Digital Identity Verification
          </h2>
          <p className="text-sm text-muted-foreground">
            Review submitted senior citizen identities, inspect supporting
            documents, record verification decisions, and manage QR tokens.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadIdentities()}
          disabled={isLoading}
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {listData && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Identities</CardDescription>
              <CardTitle className="text-2xl">{listData.summary.total}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Pending Review</CardDescription>
              <CardTitle className="text-2xl text-amber-700">
                {listData.summary.pending}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>adultHOOD Verified</CardDescription>
              <CardTitle className="text-2xl text-emerald-700">
                {listData.summary.verified}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Unverified</CardDescription>
              <CardTitle className="text-2xl">
                {listData.summary.unverified}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Rejected</CardDescription>
              <CardTitle className="text-2xl text-destructive">
                {listData.summary.rejected}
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

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle className="text-lg">Identity Verification Queue</CardTitle>
              <CardDescription>
                Select an identity record to inspect documents and approve or
                reject platform verification.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Input
                placeholder="Search AHID, name, phone..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                className="w-56"
              />
              <select
                aria-label="Filter identities by verification status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as IdentityVerificationStatus | "all"
                  )
                }
                className={`${SELECT_CLASS} w-44`}
              >
                <option value="all">All Statuses</option>
                {IDENTITY_VERIFICATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {IDENTITY_VERIFICATION_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading && !listData ? (
            <p className="text-sm text-muted-foreground">
              Loading identity queue...
            </p>
          ) : !listData || listData.identities.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No senior identities match the selected filters.
            </p>
          ) : (
            <div className="space-y-2.5">
              {listData.identities.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-primary">
                        {item.identityNumber}
                      </span>
                      <span className="font-semibold">{item.fullName}</span>
                      <Badge variant={STATUS_BADGE_VARIANT[item.verificationStatus]}>
                        {IDENTITY_VERIFICATION_LABELS[item.verificationStatus]}
                      </Badge>
                      {!item.qrTokenActive && (
                        <Badge variant="outline">QR Revoked</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {item.senior.email} &middot; Phone:{" "}
                      {item.contactInfo.phone || "None"} &middot; Documents:{" "}
                      {item.documents.length}
                    </p>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void openIdentityDetail(item.id)}
                    disabled={isLoadingDetail}
                  >
                    Review Identity
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {selectedIdentity && (
        <Card className="border-primary/40">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  Reviewing: {selectedIdentity.fullName} (
                  {selectedIdentity.identityNumber})
                </CardTitle>
                <CardDescription>
                  {IDENTITY_VERIFICATION_DISCLAIMER}
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedIdentity(null)}
              >
                Close
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-6">
            <div className="grid gap-6 md:grid-cols-[120px_1fr]">
              <div className="flex h-32 w-28 items-center justify-center overflow-hidden rounded-lg border border-border bg-secondary">
                {selectedIdentity.photoDataUrl ? (
                  <Image
                    src={selectedIdentity.photoDataUrl}
                    alt={selectedIdentity.fullName}
                    width={112}
                    height={128}
                    unoptimized
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-2xl font-bold text-muted-foreground">
                    {selectedIdentity.fullName.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>

              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <span className="font-medium">Account Email:</span>{" "}
                  {selectedIdentity.senior.email}
                </div>
                <div>
                  <span className="font-medium">Date of Birth:</span>{" "}
                  {selectedIdentity.dateOfBirth ?? "Not provided"}
                </div>
                <div>
                  <span className="font-medium">Gender:</span>{" "}
                  {selectedIdentity.gender ?? "Not provided"}
                </div>
                <div>
                  <span className="font-medium">Primary Phone:</span>{" "}
                  {selectedIdentity.contactInfo.phone || "Not provided"}
                </div>
                <div className="sm:col-span-2">
                  <span className="font-medium">Address:</span>{" "}
                  {selectedIdentity.address
                    ? `${selectedIdentity.address.line1}${
                        selectedIdentity.address.line2
                          ? `, ${selectedIdentity.address.line2}`
                          : ""
                      }, ${selectedIdentity.address.city}, ${selectedIdentity.address.state} ${selectedIdentity.address.postalCode}`
                    : "Not provided"}
                </div>
                <div className="sm:col-span-2">
                  <span className="font-medium">Emergency Contact:</span>{" "}
                  {selectedIdentity.emergencyContact
                    ? `${selectedIdentity.emergencyContact.name} (${selectedIdentity.emergencyContact.relationship}) · ${selectedIdentity.emergencyContact.phone}`
                    : "Not provided"}
                </div>
              </div>
            </div>

            {/* Supporting Documents Review */}
            <div className="space-y-2">
              <p className="text-sm font-semibold">
                Supporting Documents ({selectedIdentity.documents.length})
              </p>
              {selectedIdentity.documents.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No supporting documents attached.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedIdentity.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3 text-sm"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-primary" />
                          <span className="font-medium">{doc.title}</span>
                          <span className="text-xs text-muted-foreground">
                            ({IDENTITY_DOCUMENT_TYPE_LABELS[doc.documentType]})
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {doc.fileName} &middot;{" "}
                          {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void openProtectedIdentityDocument(
                              selectedIdentity.id,
                              doc.id,
                              doc.fileName
                            )
                          }
                        >
                          Open Document
                        </Button>
                        <select
                          aria-label={`Review status for ${doc.title}`}
                          value={docDecisions[doc.id] ?? doc.reviewStatus}
                          onChange={(e) =>
                            setDocDecisions((prev) => ({
                              ...prev,
                              [doc.id]: e.target
                                .value as IdentityDocumentReviewStatus,
                            }))
                          }
                          className={`${SELECT_CLASS} w-32`}
                        >
                          {IDENTITY_DOCUMENT_REVIEW_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Verification Decision Form */}
            <form
              onSubmit={handleSubmitReview}
              className="space-y-4 rounded-lg border border-border bg-secondary/20 p-4"
            >
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="admin-verify-status">
                    Verification Decision
                  </Label>
                  <select
                    id="admin-verify-status"
                    className={SELECT_CLASS}
                    value={reviewStatus}
                    onChange={(e) =>
                      setReviewStatus(
                        e.target.value as IdentityVerificationStatus
                      )
                    }
                  >
                    {IDENTITY_VERIFICATION_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {IDENTITY_VERIFICATION_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBusyQr}
                    onClick={() => void handleAdminQrAction("rotate")}
                  >
                    <QrCode className="h-4 w-4" />
                    Rotate QR Token
                  </Button>
                  {selectedIdentity.qrTokenActive && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-destructive"
                      disabled={isBusyQr}
                      onClick={() => void handleAdminQrAction("revoke")}
                    >
                      <ShieldAlert className="h-4 w-4" />
                      Revoke QR Token
                    </Button>
                  )}
                </div>
              </div>

              {reviewStatus === "rejected" && (
                <div className="space-y-1.5">
                  <Label htmlFor="admin-reject-reason">
                    Rejection Reason (shown to senior citizen)
                  </Label>
                  <Textarea
                    id="admin-reject-reason"
                    rows={2}
                    placeholder="Specify which information or document needs correction..."
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="admin-verify-note">
                  Administrator Review Note
                </Label>
                <Textarea
                  id="admin-verify-note"
                  rows={2}
                  placeholder="Internal verification note..."
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={isSubmittingReview}>
                  {reviewStatus === "verified" ? (
                    <BadgeCheck className="h-4 w-4" />
                  ) : reviewStatus === "rejected" ? (
                    <XCircle className="h-4 w-4" />
                  ) : null}
                  {isSubmittingReview
                    ? "Saving decision..."
                    : "Save Verification Decision"}
                </Button>
              </div>
            </form>

            {/* Verification History */}
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <History className="h-4 w-4 text-primary" />
                Verification History
              </p>
              <div className="space-y-1.5">
                {selectedIdentity.verificationHistory
                  .slice()
                  .reverse()
                  .map((entry, idx) => (
                    <div
                      key={`${entry.timestamp}-${idx}`}
                      className="flex flex-col justify-between gap-1 rounded border border-border px-3 py-2 text-xs sm:flex-row sm:items-center"
                    >
                      <div>
                        <span className="font-semibold">
                          {IDENTITY_VERIFICATION_LABELS[entry.status]}
                        </span>{" "}
                        by {entry.changedBy?.name ?? entry.changedByRole}
                        {entry.reason ? ` · Reason: ${entry.reason}` : ""}
                        {entry.note ? ` · ${entry.note}` : ""}
                      </div>
                      <span className="text-muted-foreground">
                        {new Date(entry.timestamp).toLocaleString()}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
