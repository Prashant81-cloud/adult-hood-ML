"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  BadgeCheck,
  Download,
  ExternalLink,
  FileText,
  IdCard,
  Printer,
  QrCode,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldOff,
  Trash2,
  Upload,
} from "lucide-react";
import {
  IDENTITY_DOCUMENT_MAX_BYTES,
  IDENTITY_DOCUMENT_TYPE_LABELS,
  IDENTITY_DOCUMENT_TYPES,
  IDENTITY_GENDER_LABELS,
  IDENTITY_GENDER_OPTIONS,
  IDENTITY_PHOTO_MAX_BYTES,
  IDENTITY_VERIFICATION_DISCLAIMER,
  IDENTITY_VERIFICATION_LABELS,
  type IdentityDocumentType,
  type IdentityGenderOption,
  type IdentityVerificationStatus,
  type SeniorIdentityRecord,
  type SeniorIdentityResponseData,
} from "@adulthood/shared";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import {
  downloadDigitalIdentityCardPng,
  openProtectedIdentityDocument,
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

const STATUS_BADGE_STYLE: Record<
  IdentityVerificationStatus,
  { variant: "default" | "secondary" | "destructive" | "outline"; className?: string }
> = {
  verified: { variant: "default", className: "bg-emerald-700 text-white" },
  pending: { variant: "secondary", className: "bg-amber-100 text-amber-900" },
  unverified: { variant: "outline" },
  rejected: { variant: "destructive" },
};

export function SeniorIdentityWorkspace() {
  const [identity, setIdentity] = React.useState<SeniorIdentityRecord | null>(
    null
  );
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );

  // Profile edit fields
  const [fullName, setFullName] = React.useState("");
  const [dateOfBirth, setDateOfBirth] = React.useState("");
  const [gender, setGender] = React.useState<IdentityGenderOption | "">("");
  const [addressLine1, setAddressLine1] = React.useState("");
  const [addressLine2, setAddressLine2] = React.useState("");
  const [city, setCity] = React.useState("");
  const [stateName, setStateName] = React.useState("");
  const [postalCode, setPostalCode] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [alternatePhone, setAlternatePhone] = React.useState("");
  const [contactEmail, setContactEmail] = React.useState("");
  const [emergencyName, setEmergencyName] = React.useState("");
  const [emergencyRelation, setEmergencyRelation] = React.useState("");
  const [emergencyPhone, setEmergencyPhone] = React.useState("");
  const [isSavingProfile, setIsSavingProfile] = React.useState(false);

  // Supporting document upload state
  const [docType, setDocType] =
    React.useState<IdentityDocumentType>("address_proof");
  const [docTitle, setDocTitle] = React.useState("");
  const [selectedDocFile, setSelectedDocFile] = React.useState<File | null>(
    null
  );
  const [submissionNote, setSubmissionNote] = React.useState("");
  const [isUploadingDoc, setIsUploadingDoc] = React.useState(false);
  const [isSubmittingVerification, setIsSubmittingVerification] =
    React.useState(false);
  const [isBusyQr, setIsBusyQr] = React.useState(false);

  const syncFormFields = React.useCallback((record: SeniorIdentityRecord) => {
    setFullName(record.fullName);
    setDateOfBirth(record.dateOfBirth ?? "");
    setGender(record.gender ?? "");
    setAddressLine1(record.address?.line1 ?? "");
    setAddressLine2(record.address?.line2 ?? "");
    setCity(record.address?.city ?? "");
    setStateName(record.address?.state ?? "");
    setPostalCode(record.address?.postalCode ?? "");
    setPhone(record.contactInfo.phone ?? "");
    setAlternatePhone(record.contactInfo.alternatePhone ?? "");
    setContactEmail(record.contactInfo.email ?? "");
    setEmergencyName(record.emergencyContact?.name ?? "");
    setEmergencyRelation(record.emergencyContact?.relationship ?? "");
    setEmergencyPhone(record.emergencyContact?.phone ?? "");
  }, []);

  React.useEffect(() => {
    let active = true;
    apiFetch<SeniorIdentityResponseData>("/api/identity/me", {
      method: "GET",
    })
      .then((res) => {
        if (!active) return;
        setIdentity(res.identity);
        syncFormFields(res.identity);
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
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [syncFormFields]);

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
      setIdentity(res.identity);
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
      setIdentity(res.identity);
      setSuccessMessage("Profile photograph removed.");
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Failed to remove photo"
      );
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSavingProfile(true);

    try {
      const hasAddress =
        addressLine1.trim() || city.trim() || stateName.trim() || postalCode.trim();
      const hasEmergency =
        emergencyName.trim() ||
        emergencyRelation.trim() ||
        emergencyPhone.trim();

      const res = await apiFetch<SeniorIdentityResponseData>(
        "/api/identity/me/profile",
        {
          method: "PUT",
          body: JSON.stringify({
            fullName: fullName.trim(),
            dateOfBirth: dateOfBirth.trim() ? dateOfBirth.trim() : null,
            gender: gender || null,
            address: hasAddress
              ? {
                  line1: addressLine1.trim(),
                  line2: addressLine2.trim() || null,
                  city: city.trim(),
                  state: stateName.trim(),
                  postalCode: postalCode.trim(),
                }
              : null,
            contactInfo: {
              phone: phone.trim(),
              alternatePhone: alternatePhone.trim() || null,
              email: contactEmail.trim() || null,
            },
            emergencyContact: hasEmergency
              ? {
                  name: emergencyName.trim(),
                  relationship: emergencyRelation.trim(),
                  phone: emergencyPhone.trim(),
                }
              : null,
          }),
        }
      );
      setIdentity(res.identity);
      syncFormFields(res.identity);
      setSuccessMessage("Digital identity details saved.");
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update identity details"
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDocFile) {
      setErrorMessage("Please choose a document file (PDF, JPG, PNG, or WebP).");
      return;
    }
    if (selectedDocFile.size > IDENTITY_DOCUMENT_MAX_BYTES) {
      setErrorMessage(
        `Document must be under ${Math.round(IDENTITY_DOCUMENT_MAX_BYTES / 1000)} KB.`
      );
      return;
    }

    setErrorMessage(null);
    setSuccessMessage(null);
    setIsUploadingDoc(true);

    try {
      const dataUrl = await readFileAsDataUrl(selectedDocFile);
      const res = await apiFetch<SeniorIdentityResponseData>(
        "/api/identity/me/documents",
        {
          method: "POST",
          body: JSON.stringify({
            documentType: docType,
            title: docTitle.trim() || selectedDocFile.name,
            fileName: selectedDocFile.name,
            mimeType: selectedDocFile.type || "application/pdf",
            contentBase64: dataUrl,
          }),
        }
      );
      setIdentity(res.identity);
      setDocTitle("");
      setSelectedDocFile(null);
      setSuccessMessage("Supporting document uploaded securely.");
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

  const handleDeleteDocument = async (docId: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await apiFetch<SeniorIdentityResponseData>(
        `/api/identity/me/documents/${docId}`,
        { method: "DELETE" }
      );
      setIdentity(res.identity);
      setSuccessMessage("Supporting document removed.");
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to remove document"
      );
    }
  };

  const handleSubmitForVerification = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmittingVerification(true);

    try {
      const res = await apiFetch<SeniorIdentityResponseData>(
        "/api/identity/me/submit",
        {
          method: "POST",
          body: JSON.stringify({ note: submissionNote.trim() || undefined }),
        }
      );
      setIdentity(res.identity);
      setSubmissionNote("");
      setSuccessMessage(
        "Submitted for adultHOOD administrator verification review."
      );
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Could not submit for verification"
      );
    } finally {
      setIsSubmittingVerification(false);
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
      setIdentity(res.identity);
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
      setIdentity(res.identity);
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
          <CardDescription>Loading your adultHOOD identity card...</CardDescription>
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
                  Add your emergency contact details below.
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

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Profile Details Form */}
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Identity Profile Details</CardTitle>
            <CardDescription>
              Keep your address, contact details, and emergency contact up to
              date. Changing your name or date of birth after verification
              requires re-verification.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="id-fullname">Full name</Label>
                  <Input
                    id="id-fullname"
                    className="h-11 text-base"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="id-dob">Date of birth (optional)</Label>
                  <Input
                    id="id-dob"
                    type="date"
                    className="h-11 text-base"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="id-gender">Gender (optional)</Label>
                  <select
                    id="id-gender"
                    className={SELECT_CLASS}
                    value={gender}
                    onChange={(e) =>
                      setGender(e.target.value as IdentityGenderOption | "")
                    }
                  >
                    <option value="">Not specified</option>
                    {IDENTITY_GENDER_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {IDENTITY_GENDER_LABELS[opt]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="id-line1">Street address</Label>
                  <Input
                    id="id-line1"
                    className="h-11 text-base"
                    placeholder="House / Flat number, Street, Locality"
                    value={addressLine1}
                    onChange={(e) => setAddressLine1(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="id-line2">Landmark / Apartment (optional)</Label>
                  <Input
                    id="id-line2"
                    className="h-11 text-base"
                    value={addressLine2}
                    onChange={(e) => setAddressLine2(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="id-city">City</Label>
                  <Input
                    id="id-city"
                    className="h-11 text-base"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="id-state">State</Label>
                  <Input
                    id="id-state"
                    className="h-11 text-base"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="id-postal">Postal / PIN code</Label>
                  <Input
                    id="id-postal"
                    className="h-11 text-base"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="id-phone">Primary phone</Label>
                  <Input
                    id="id-phone"
                    className="h-11 text-base"
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="id-alt-phone">Alternate phone (optional)</Label>
                  <Input
                    id="id-alt-phone"
                    className="h-11 text-base"
                    value={alternatePhone}
                    onChange={(e) => setAlternatePhone(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="id-contact-email">Contact email (optional)</Label>
                  <Input
                    id="id-contact-email"
                    type="email"
                    className="h-11 text-base"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-3 rounded-lg border border-border bg-secondary/30 p-4">
                <p className="text-sm font-semibold">Emergency Contact</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor="id-em-name">Name</Label>
                    <Input
                      id="id-em-name"
                      className="h-11 text-base"
                      value={emergencyName}
                      onChange={(e) => setEmergencyName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="id-em-rel">Relationship</Label>
                    <Input
                      id="id-em-rel"
                      className="h-11 text-base"
                      placeholder="Son / Daughter / Caregiver"
                      value={emergencyRelation}
                      onChange={(e) => setEmergencyRelation(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="id-em-phone">Phone</Label>
                    <Input
                      id="id-em-phone"
                      className="h-11 text-base"
                      value={emergencyPhone}
                      onChange={(e) => setEmergencyPhone(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={isSavingProfile}
              >
                {isSavingProfile
                  ? "Saving details..."
                  : "Save Identity Details"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Supporting Documents & Verification Request */}
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">
              Verification &amp; Supporting Documents
            </CardTitle>
            <CardDescription>
              Upload supporting documents (PDF, JPG, PNG, WebP up to 1.5 MB) and
              submit your profile for platform review by an administrator.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <form onSubmit={handleUploadDocument} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="doc-type">Document type</Label>
                  <select
                    id="doc-type"
                    className={SELECT_CLASS}
                    value={docType}
                    onChange={(e) =>
                      setDocType(e.target.value as IdentityDocumentType)
                    }
                  >
                    {IDENTITY_DOCUMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {IDENTITY_DOCUMENT_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="doc-title">Document label</Label>
                  <Input
                    id="doc-title"
                    className="h-11 text-base"
                    placeholder="e.g., Electricity Bill"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="doc-file">Choose file</Label>
                <Input
                  id="doc-file"
                  type="file"
                  accept=".pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) =>
                    setSelectedDocFile(e.target.files?.[0] ?? null)
                  }
                />
              </div>

              <Button
                type="submit"
                variant="outline"
                size="lg"
                className="w-full"
                disabled={isUploadingDoc}
              >
                <Upload className="h-4 w-4" />
                {isUploadingDoc
                  ? "Uploading securely..."
                  : "Upload Supporting Document"}
              </Button>
            </form>

            <div className="space-y-2">
              <p className="text-sm font-semibold">
                Uploaded Documents ({identity.documents.length})
              </p>
              {identity.documents.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No supporting documents uploaded yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {identity.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-sm"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-primary" />
                          <span className="font-medium">{doc.title}</span>
                          <Badge variant="outline">{doc.reviewStatus}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {IDENTITY_DOCUMENT_TYPE_LABELS[doc.documentType]} &middot;{" "}
                          {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB
                          {doc.reviewNote ? ` · Note: ${doc.reviewNote}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void openProtectedIdentityDocument(
                              identity.id,
                              doc.id,
                              doc.fileName
                            )
                          }
                        >
                          View
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleDeleteDocument(doc.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {identity.verificationStatus !== "verified" && (
              <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
                <p className="text-sm font-semibold">
                  Submit for Platform Verification
                </p>
                <Textarea
                  rows={2}
                  placeholder="Optional note for the reviewing administrator..."
                  value={submissionNote}
                  onChange={(e) => setSubmissionNote(e.target.value)}
                />
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  disabled={isSubmittingVerification}
                  onClick={() => void handleSubmitForVerification()}
                >
                  <Send className="h-4 w-4" />
                  {isSubmittingVerification
                    ? "Submitting..."
                    : identity.verificationStatus === "pending"
                      ? "Re-submit Verification Update"
                      : "Submit for adultHOOD Verification"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
