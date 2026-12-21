"use client";

import * as React from "react";
import {
  CheckCircle2,
  Download,
  History,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  CONSENT_CATEGORIES,
  CONSENT_CATEGORY_METADATA,
  CONSENT_VERSION,
  DATA_SUBJECT_REQUEST_TYPES,
  type ConsentCapacityType,
  type ConsentCategory,
  type DataSubjectRequestDto,
  type DataSubjectRequestType,
  type PrivacyOverviewData,
  type UserConsentState,
} from "@adulthood/shared";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import { useAuth } from "@/components/auth/auth-provider";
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

export function SeniorPrivacyWorkspace() {
  const { logout } = useAuth();
  const [overview, setOverview] = React.useState<PrivacyOverviewData | null>(
    null
  );
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );

  // Editable consent decisions
  const [decisions, setDecisions] = React.useState<
    Record<ConsentCategory, boolean>
  >(() =>
    Object.fromEntries(CONSENT_CATEGORIES.map((c) => [c, false])) as Record<
      ConsentCategory,
      boolean
    >
  );
  const [capacity, setCapacity] = React.useState<ConsentCapacityType>("self");
  const [repName, setRepName] = React.useState("");
  const [repRel, setRepRel] = React.useState("");
  const [repBasis, setRepBasis] = React.useState("");
  const [isSavingConsents, setIsSavingConsents] = React.useState(false);

  // DSAR form
  const [reqType, setReqType] =
    React.useState<DataSubjectRequestType>("correction");
  const [reqTarget, setReqTarget] = React.useState("");
  const [reqDetails, setReqDetails] = React.useState("");
  const [isSubmittingReq, setIsSubmittingReq] = React.useState(false);
  const [confirmDeletionGate, setConfirmDeletionGate] = React.useState(false);

  const syncFromOverview = React.useCallback((data: PrivacyOverviewData) => {
    setOverview(data);
    const map = Object.fromEntries(
      data.consents.preferences.map((p) => [p.category, p.granted])
    ) as Record<ConsentCategory, boolean>;
    setDecisions(map);
    setCapacity(data.consents.capacity);
    setRepName(data.consents.representativeName ?? "");
    setRepRel(data.consents.representativeRelationship ?? "");
    setRepBasis(data.consents.representativeAuthorityBasis ?? "");
  }, []);

  const reload = React.useCallback(async () => {
    try {
      const data = await apiFetch<PrivacyOverviewData>("/api/privacy/overview", {
        method: "GET",
      });
      syncFromOverview(data);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load privacy overview"
      );
    } finally {
      setIsLoading(false);
    }
  }, [syncFromOverview]);

  React.useEffect(() => {
    let active = true;
    apiFetch<PrivacyOverviewData>("/api/privacy/overview", { method: "GET" })
      .then((data) => {
        if (active) syncFromOverview(data);
      })
      .catch((err) => {
        if (active) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Failed to load privacy overview"
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [syncFromOverview]);

  const handleSaveConsents = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSavingConsents(true);

    try {
      await apiFetch<{ consents: UserConsentState }>("/api/privacy/consents", {
        method: "PUT",
        body: JSON.stringify({
          version: CONSENT_VERSION,
          capacity,
          ...(capacity === "legal_representative"
            ? {
                representativeName: repName.trim(),
                representativeRelationship: repRel.trim(),
                representativeAuthorityBasis: repBasis.trim(),
              }
            : {}),
          decisions: CONSENT_CATEGORIES.map((category) => ({
            category,
            granted: Boolean(decisions[category]),
          })),
        }),
      });
      setSuccessMessage("Privacy & consent preferences saved.");
      await reload();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to save consent preferences"
      );
    } finally {
      setIsSavingConsents(false);
    }
  };

  const handleExportMyData = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const exportData = await apiFetch<Record<string, unknown>>(
        "/api/privacy/export",
        { method: "GET" }
      );
      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `adulthood-personal-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setSuccessMessage("Downloaded personal data access export.");
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Data export failed"
      );
    }
  };

  const handleSubmitDsar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmittingReq(true);
    try {
      const res = await apiFetch<{ request: DataSubjectRequestDto }>(
        "/api/privacy/requests",
        {
          method: "POST",
          body: JSON.stringify({
            requestType: reqType,
            targetArea: reqTarget.trim(),
            details: reqDetails.trim(),
          }),
        }
      );
      setSuccessMessage(`Submitted request ${res.request.requestCode}.`);
      setReqTarget("");
      setReqDetails("");
      await reload();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to submit privacy request"
      );
    } finally {
      setIsSubmittingReq(false);
    }
  };

  const handleAccountDeletionEvaluation = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await apiFetch<{
        outcome: string;
        holdReasons: string[];
      }>("/api/privacy/delete-account", { method: "POST" });

      if (res.outcome === "retained_under_legal_hold") {
        setErrorMessage(
          `Deletion paused for legal/safety retention: ${res.holdReasons.join("; ")}`
        );
        setConfirmDeletionGate(false);
        await reload();
      } else {
        await logout();
      }
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Could not process deletion request"
      );
    }
  };

  if (isLoading && !overview) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Privacy, Consent &amp; Data Rights</CardTitle>
          <CardDescription>Loading privacy settings...</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <ShieldCheck className="h-6 w-6 text-primary" />
            Privacy, Consent &amp; Data Rights
          </h2>
          <p className="text-base text-muted-foreground">
            Manage purpose-specific data consents (version {CONSENT_VERSION}),
            download your data export, or submit correction and deletion
            requests.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={() => void handleExportMyData()}
        >
          <Download className="h-4 w-4" />
          Download My Data (JSON)
        </Button>
      </div>

      {overview?.consents.complianceNote && (
        <Alert>
          <Lock className="h-4 w-4" />
          <AlertDescription className="text-xs">
            {overview.consents.complianceNote}
          </AlertDescription>
        </Alert>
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

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Granular Consent Form */}
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">
              Granular Consent Preferences
            </CardTitle>
            <CardDescription>
              Each data-processing purpose is independent. Accepting Terms
              &amp; Privacy Policy never automatically grants optional purposes.
              You can withdraw optional consents anytime.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveConsents} className="space-y-4">
              <div className="space-y-2 rounded-lg border border-border bg-secondary/20 p-3">
                <Label htmlFor="consent-capacity">Consent capacity</Label>
                <select
                  id="consent-capacity"
                  className={SELECT_CLASS}
                  value={capacity}
                  onChange={(e) =>
                    setCapacity(e.target.value as ConsentCapacityType)
                  }
                >
                  <option value="self">Self (account holder)</option>
                  <option value="legal_representative">
                    Lawful Guardian / Legal Representative
                  </option>
                </select>

                {capacity === "legal_representative" && (
                  <div className="grid gap-2 pt-2 sm:grid-cols-3">
                    <Input
                      placeholder="Representative Name"
                      value={repName}
                      onChange={(e) => setRepName(e.target.value)}
                      required
                    />
                    <Input
                      placeholder="Relationship"
                      value={repRel}
                      onChange={(e) => setRepRel(e.target.value)}
                      required
                    />
                    <Input
                      placeholder="Legal Authority Basis"
                      value={repBasis}
                      onChange={(e) => setRepBasis(e.target.value)}
                      required
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                {CONSENT_CATEGORIES.map((cat) => {
                  const meta = CONSENT_CATEGORY_METADATA[cat];
                  return (
                    <label
                      key={cat}
                      className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 text-sm hover:bg-secondary/20"
                    >
                      <input
                        type="checkbox"
                        className="mt-1 h-4 w-4 rounded border-input"
                        checked={Boolean(decisions[cat])}
                        onChange={(e) =>
                          setDecisions((prev) => ({
                            ...prev,
                            [cat]: e.target.checked,
                          }))
                        }
                      />
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{meta.label}</span>
                          <Badge
                            variant={
                              meta.requiredForService ? "default" : "outline"
                            }
                          >
                            {meta.requiredForService ? "Core" : "Optional"}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {meta.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={isSavingConsents}
              >
                {isSavingConsents
                  ? "Saving consents..."
                  : "Save Privacy & Consent Preferences"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Data Subject Requests & Erasure */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">
                Data Correction &amp; Deletion Requests
              </CardTitle>
              <CardDescription>
                Request correction of inaccurate records or formal deletion
                review. Statutory audit logs and open safety investigations are
                preserved where legally required.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleSubmitDsar} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Request type</Label>
                    <select
                      className={SELECT_CLASS}
                      value={reqType}
                      onChange={(e) =>
                        setReqType(e.target.value as DataSubjectRequestType)
                      }
                    >
                      {DATA_SUBJECT_REQUEST_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t === "correction"
                            ? "Data Correction"
                            : "Data Deletion"}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Target record / profile field</Label>
                    <Input
                      className="h-11"
                      placeholder="e.g., Identity DOB / Wellness record"
                      value={reqTarget}
                      onChange={(e) => setReqTarget(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <Textarea
                  rows={2}
                  placeholder="Explain what should be corrected or reviewed for deletion..."
                  value={reqDetails}
                  onChange={(e) => setReqDetails(e.target.value)}
                  required
                />
                <Button
                  type="submit"
                  variant="outline"
                  disabled={isSubmittingReq}
                >
                  {isSubmittingReq ? "Submitting..." : "Submit Privacy Request"}
                </Button>
              </form>

              {overview && overview.requests.length > 0 && (
                <div className="space-y-2 border-t border-border pt-3 text-xs">
                  <p className="font-semibold">Recent Privacy Requests</p>
                  {overview.requests.map((r) => (
                    <div
                      key={r.id}
                      className="rounded border border-border p-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-primary">
                          {r.requestCode}
                        </span>
                        <Badge variant="outline">{r.requestType}</Badge>
                        <Badge variant="secondary">{r.status}</Badge>
                      </div>
                      <p className="mt-1 text-muted-foreground">
                        {r.targetArea}: {r.details}
                      </p>
                      {r.legalHoldReason && (
                        <p className="mt-1 text-destructive">
                          Hold reason: {r.legalHoldReason}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
                <p className="flex items-center gap-1.5 font-semibold text-destructive">
                  <ShieldAlert className="h-4 w-4" />
                  Account Deactivation &amp; Erasure
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  If no open SOS alert, active abuse/fraud report, or unresolved
                  case exists, deactivating your account revokes all sessions
                  and QR codes and erases optional personal fields while
                  retaining mandatory audit logs.
                </p>
                {!confirmDeletionGate ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-2 text-destructive"
                    onClick={() => setConfirmDeletionGate(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Request Account Deactivation &amp; Erasure
                  </Button>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => void handleAccountDeletionEvaluation()}
                    >
                      Confirm Deactivation Check
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmDeletionGate(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {overview && overview.consents.history.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <History className="h-4 w-4 text-primary" />
                  Consent History
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                {overview.consents.history
                  .slice()
                  .reverse()
                  .slice(0, 8)
                  .map((h, idx) => (
                    <div
                      key={`${h.timestamp}-${idx}`}
                      className="flex justify-between gap-2 border-b border-border pb-1"
                    >
                      <span>
                        <span className="font-semibold">{h.category}</span>:{" "}
                        {h.action} (v{h.version})
                      </span>
                      <span className="text-muted-foreground">
                        {new Date(h.timestamp).toLocaleString()}
                      </span>
                    </div>
                  ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </section>
  );
}
