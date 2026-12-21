"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  BadgeCheck,
  Download,
  ExternalLink,
  IdCard,
  Printer,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldOff,
} from "lucide-react";
import {
  IDENTITY_PHOTO_MAX_BYTES,
  IDENTITY_VERIFICATION_DISCLAIMER,
  IDENTITY_VERIFICATION_LABELS,
  type IdentityVerificationStatus,
  type SeniorIdentityRecord,
  type SeniorIdentityResponseData,
} from "@adulthood/shared";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import {
  downloadDigitalIdentityCardPng,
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

const STATUS_BADGE_STYLE: Record<
  IdentityVerificationStatus,
  {
    variant: "default" | "secondary" | "destructive" | "outline";
    className?: string;
  }
> = {
  verified: { variant: "default", className: "bg-emerald-700 text-white" },
  pending: { variant: "secondary", className: "bg-amber-100 text-amber-900" },
  unverified: { variant: "outline" },
  rejected: { variant: "destructive" },
};

export function SeniorIdentityWorkspace({
  externalIdentity,
  onIdentityUpdated,
}: {
  externalIdentity?: SeniorIdentityRecord | null;
  onIdentityUpdated?: (identity: SeniorIdentityRecord) => void;
} = {}) {
  const isControlled = externalIdentity !== undefined;
  const [internalIdentity, setInternalIdentity] =
    React.useState<SeniorIdentityRecord | null>(null);
  const [internalIsLoading, setInternalIsLoading] = React.useState(!isControlled);
  const isLoading = isControlled ? false : internalIsLoading;
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );
  const [isBusyQr, setIsBusyQr] = React.useState(false);

  const identity = isControlled ? externalIdentity : internalIdentity;
  const applyIdentity = React.useCallback(
    (next: SeniorIdentityRecord) => {
      if (isControlled) {
        onIdentityUpdated?.(next);
      } else {
        setInternalIdentity(next);
      }
    },
    [isControlled, onIdentityUpdated]
  );

  React.useEffect(() => {
    if (isControlled) {
      return;
    }
    let active = true;
    apiFetch<SeniorIdentityResponseData>("/api/identity/me", {
      method: "GET",
    })
      .then((res) => {
        if (!active) return;
        setInternalIdentity(res.identity);
        setErrorMessage(null);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Failed to load digital identity"
        );
      })
      .finally(() => {
        if (active) setInternalIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isControlled]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setErrorMessage(null);
    setSuccessMessage(null);

    if (file.size > IDENTITY_PHOTO_MAX_BYTES) {
      setErrorMessage(
        `Photograph must be smaller than ${Math.round(IDENTITY_PHOTO_MAX_BYTES / 1000)} KB.`
      );
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await apiFetch<SeniorIdentityResponseData>(
        "/api/identity/me/photo",
        {
          method: "PUT",
          body: JSON.stringify({ photoDataUrl: dataUrl }),
        }
      );
      applyIdentity(res.identity);
      setSuccessMessage("Profile photograph updated.");
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Failed to upload photo"
      );
    }
  };

  const handleRemovePhoto = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await apiFetch<SeniorIdentityResponseData>(
        "/api/identity/me/photo",
        {
          method: "PUT",
          body: JSON.stringify({ photoDataUrl: null }),
        }
      );
      applyIdentity(res.identity);
      setSuccessMessage("Profile photograph removed.");
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Failed to remove photo"
      );
    }
  };

  const handleRotateQr = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsBusyQr(true);
    try {
      const res = await apiFetch<SeniorIdentityResponseData>(
        "/api/identity/me/qr/rotate",
        { method: "POST" }
      );
      applyIdentity(res.identity);
      setSuccessMessage(
        "Issued a fresh QR verification token. Any previously printed QR code is now invalid."
      );
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Failed to rotate QR code"
      );
    } finally {
      setIsBusyQr(false);
    }
  };

  const handleRevokeQr = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsBusyQr(true);
    try {
      const res = await apiFetch<SeniorIdentityResponseData>(
        "/api/identity/me/qr/revoke",
        { method: "POST" }
      );
      applyIdentity(res.identity);
      setSuccessMessage("QR verification code revoked.");
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Failed to revoke QR code"
      );
    } finally {
      setIsBusyQr(false);
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Digital Senior Citizen Identity</CardTitle>
          <CardDescription>
            Loading your adultHOOD identity card...
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!identity) {
    return (
      <Alert variant="destructive">
        <AlertDescription>
          {errorMessage ?? "Unable to initialize Digital Senior Identity."}
        </AlertDescription>
      </Alert>
    );
  }

  const badgeStyle = STATUS_BADGE_STYLE[identity.verificationStatus];

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <IdCard className="h-6 w-6 text-primary" />
            Digital Senior Citizen Identity
          </h2>
          <p className="text-base text-muted-foreground">
            Your unique adultHOOD digital identification card, verification
            status, and scannable QR verification pass.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4" />
            Print Card
          </Button>
          <Button
            type="button"
            size="lg"
            onClick={() => void downloadDigitalIdentityCardPng(identity)}
          >
            <Download className="h-4 w-4" />
            Download ID Card
          </Button>
        </div>
      </div>

      {errorMessage && (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      {successMessage && (
        <Alert>
          <BadgeCheck className="h-4 w-4" />
          <AlertDescription>{successMessage}</AlertDescription>
        </Alert>
      )}

      {identity.verificationStatus === "rejected" &&
        identity.rejectionReason && (
          <Alert variant="destructive">
            <ShieldAlert className="h-4 w-4" />
            <AlertDescription>
              <span className="font-semibold">Verification rejected:</span>{" "}
              {identity.rejectionReason}
            </AlertDescription>
          </Alert>
        )}

      {/* Printable Senior Digital Identity Card */}
      <Card className="adulthood-id-card-print-area overflow-hidden border-2 border-primary/30 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-primary px-6 py-4 text-primary-foreground">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest opacity-90">
              adultHOOD Digital Senior Citizen ID
            </p>
            <p className="text-xl font-bold tracking-tight">
              {identity.identityNumber}
            </p>
          </div>
          <Badge
            variant={badgeStyle.variant}
            className={`px-3 py-1 text-sm font-semibold ${badgeStyle.className ?? ""}`}
          >
            {IDENTITY_VERIFICATION_LABELS[identity.verificationStatus]}
          </Badge>
        </div>

        <CardContent className="grid gap-6 p-6 md:grid-cols-[140px_1fr_190px] md:items-center">
          <div className="flex flex-col items-center gap-2">
            <div className="flex h-36 w-32 items-center justify-center overflow-hidden rounded-lg border-2 border-border bg-secondary">
              {identity.photoDataUrl ? (
                <Image
                  src={identity.photoDataUrl}
                  alt={identity.fullName}
                  width={128}
                  height={144}
                  unoptimized
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-3xl font-bold text-muted-foreground">
                  {identity.fullName.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <div className="flex gap-1 print:hidden">
              <label className="cursor-pointer rounded-md border border-input bg-background px-2.5 py-1 text-xs font-medium hover:bg-accent">
                Upload Photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handlePhotoChange(e)}
                />
              </label>
              {identity.photoDataUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => void handleRemovePhoto()}
                >
                  Remove
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Senior Citizen Name
              </p>
              <p className="text-2xl font-bold text-foreground">
                {identity.fullName}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Identity Number
                </p>
                <p className="font-mono text-base font-semibold text-primary">
                  {identity.identityNumber}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Platform Verification
                </p>
                <p className="text-sm font-medium">
                  {IDENTITY_VERIFICATION_LABELS[identity.verificationStatus]}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Emergency Contact
              </p>
              {identity.emergencyContact ? (
                <p className="text-base font-medium">
                  {identity.emergencyContact.name} (
                  {identity.emergencyContact.relationship}) &middot;{" "}
                  {identity.emergencyContact.phone}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Add your emergency contact details in Identity Profile Details
                  below.
                </p>
              )}
            </div>

            <p className="rounded-md bg-secondary/70 px-3 py-2 text-xs text-muted-foreground">
              {IDENTITY_VERIFICATION_DISCLAIMER}
            </p>
          </div>

          <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-white p-3 text-center">
            {identity.qrTokenActive && identity.qrCodeDataUrl ? (
              <>
                <Image
                  src={identity.qrCodeDataUrl}
                  alt="adultHOOD identity verification QR code"
                  width={160}
                  height={160}
                  unoptimized
                  className="h-40 w-40"
                />
                <p className="text-xs font-medium text-muted-foreground">
                  Scan to verify status
                </p>
                {identity.qrVerificationPath && (
                  <Link
                    href={identity.qrVerificationPath}
                    target="_blank"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline print:hidden"
                  >
                    Preview verification page
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
              </>
            ) : (
              <div className="flex h-40 w-40 flex-col items-center justify-center gap-2 text-muted-foreground">
                <ShieldOff className="h-8 w-8" />
                <p className="text-xs font-medium">QR token revoked</p>
              </div>
            )}

            <div className="flex w-full gap-1.5 print:hidden">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1 text-xs"
                disabled={isBusyQr}
                onClick={() => void handleRotateQr()}
              >
                <RefreshCw className="h-3 w-3" />
                {identity.qrTokenActive ? "New QR" : "Issue QR"}
              </Button>
              {identity.qrTokenActive && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1 text-xs text-destructive"
                  disabled={isBusyQr}
                  onClick={() => void handleRevokeQr()}
                >
                  <QrCode className="h-3 w-3" />
                  Revoke
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
