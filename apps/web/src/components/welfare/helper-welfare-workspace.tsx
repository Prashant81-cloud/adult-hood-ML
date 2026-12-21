"use client";

import * as React from "react";
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Landmark,
  RefreshCw,
} from "lucide-react";
import {
  WELFARE_APPLICATION_STATUS_LABELS,
  WELFARE_APPLICATION_STATUSES,
  WELFARE_DOCUMENT_TYPE_LABELS,
  type WelfareApplicationStatus,
  type WelfareAssistanceRequest,
  type WelfareRequestDetailData,
  type WelfareRequestsListData,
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const SELECT_CLASS =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const HELPER_STATUSES: WelfareApplicationStatus[] = [
  "under_review",
  "documents_pending",
  "application_in_progress",
  "submitted_by_user",
  "completed",
];

export function HelperWelfareWorkspace() {
  const [requests, setRequests] = React.useState<WelfareAssistanceRequest[]>(
    []
  );
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );
  const [statusEdits, setStatusEdits] = React.useState<
    Record<string, WelfareApplicationStatus>
  >({});
  const [noteEdits, setNoteEdits] = React.useState<Record<string, string>>({});
  const [internalNoteEdits, setInternalNoteEdits] = React.useState<
    Record<string, string>
  >({});
  const [savingId, setSavingId] = React.useState<string | null>(null);

  const loadAssigned = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await apiFetch<WelfareRequestsListData>(
        "/api/welfare/requests",
        { method: "GET" }
      );
      setRequests(res.requests);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Failed to load welfare assignments"
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    apiFetch<WelfareRequestsListData>("/api/welfare/requests", {
      method: "GET",
    })
      .then((res) => {
        if (!active) return;
        setRequests(res.requests);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Failed to load welfare assignments"
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUpdate = async (req: WelfareAssistanceRequest) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setSavingId(req.id);
    try {
      const nextStatus = statusEdits[req.id] ?? req.status;
      await apiFetch<WelfareRequestDetailData>(
        `/api/welfare/requests/${req.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: nextStatus,
            note: noteEdits[req.id]?.trim() || undefined,
            internalNote: internalNoteEdits[req.id]?.trim() || undefined,
          }),
        }
      );
      setSuccessMessage(`Updated ${req.requestCode}.`);
      setNoteEdits((prev) => ({ ...prev, [req.id]: "" }));
      setInternalNoteEdits((prev) => ({ ...prev, [req.id]: "" }));
      await loadAssigned();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update welfare assistance request"
      );
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <Landmark className="h-5 w-5 text-primary" />
            Assigned Welfare Application Assistance
          </h2>
          <p className="text-sm text-muted-foreground">
            Guide assigned seniors through document preparation and official
            government welfare portals.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadAssigned()}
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
            Assigned Cases ({requests.length})
          </CardTitle>
          <CardDescription>
            Only requests assigned to you by an administrator appear here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">
              Loading assigned welfare requests...
            </p>
          ) : requests.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No welfare application assistance requests are currently assigned
              to you.
            </p>
          ) : (
            <div className="space-y-4">
              {requests.map((req) => (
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
                        Senior: {req.senior.name}
                        {req.seniorIdentityNumber
                          ? ` (${req.seniorIdentityNumber})`
                          : ""}
                        {req.consentSnapshot.profileSharedWithConsent
                          ? ` · Consented location: ${req.consentSnapshot.district ?? ""} ${req.consentSnapshot.state ?? ""}${req.consentSnapshot.ageYears !== null ? ` · Age ${req.consentSnapshot.ageYears}` : ""}`
                          : ""}
                      </p>
                    </div>

                    <a
                      href={req.scheme.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      Official Portal
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  {req.applicantNotes && (
                    <p className="rounded bg-secondary/40 px-3 py-2 text-xs">
                      <span className="font-medium">Applicant note:</span>{" "}
                      {req.applicantNotes}
                    </p>
                  )}

                  {req.documents.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {req.documents.map((doc) => (
                        <Button
                          key={doc.id}
                          type="button"
                          variant="outline"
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

                  {req.internalNotes.length > 0 && (
                    <div className="space-y-1 rounded bg-secondary/30 p-2.5 text-xs">
                      <p className="font-semibold">Internal Notes</p>
                      {req.internalNotes.map((n) => (
                        <p key={n.id}>
                          <span className="font-medium">{n.author.name}:</span>{" "}
                          {n.note}
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="grid gap-3 md:grid-cols-3">
                    <div className="space-y-1">
                      <Label>Update Status</Label>
                      <select
                        className={SELECT_CLASS}
                        value={statusEdits[req.id] ?? req.status}
                        onChange={(e) =>
                          setStatusEdits((prev) => ({
                            ...prev,
                            [req.id]: e.target
                              .value as WelfareApplicationStatus,
                          }))
                        }
                      >
                        {WELFARE_APPLICATION_STATUSES.filter((s) =>
                          HELPER_STATUSES.includes(s) || s === req.status
                        ).map((st) => (
                          <option key={st} value={st}>
                            {WELFARE_APPLICATION_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>Applicant-visible Note</Label>
                      <Textarea
                        rows={1}
                        placeholder="Progress update for senior..."
                        value={noteEdits[req.id] ?? ""}
                        onChange={(e) =>
                          setNoteEdits((prev) => ({
                            ...prev,
                            [req.id]: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Internal Coordination Note</Label>
                      <Textarea
                        rows={1}
                        placeholder="Admin/helper internal note..."
                        value={internalNoteEdits[req.id] ?? ""}
                        onChange={(e) =>
                          setInternalNoteEdits((prev) => ({
                            ...prev,
                            [req.id]: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    disabled={savingId === req.id}
                    onClick={() => void handleUpdate(req)}
                  >
                    {savingId === req.id ? "Saving..." : "Save Progress"}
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
