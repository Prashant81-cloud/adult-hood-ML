"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, BadgeCheck } from "lucide-react";
import {
  IDENTITY_GENDER_LABELS,
  IDENTITY_GENDER_OPTIONS,
  type IdentityGenderOption,
  type SeniorIdentityRecord,
  type SeniorIdentityResponseData,
} from "@adulthood/shared";
import { ApiClientError, apiFetch } from "@/lib/api-client";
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

const SELECT_CLASS =
  "flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function SeniorIdentityProfileForm({
  showBackLink = true,
  externalIdentity,
  onIdentityUpdated,
}: {
  showBackLink?: boolean;
  externalIdentity?: SeniorIdentityRecord | null;
  onIdentityUpdated?: (identity: SeniorIdentityRecord) => void;
} = {}) {
  const isControlled = externalIdentity !== undefined;
  const [internalIdentity, setInternalIdentity] =
    React.useState<SeniorIdentityRecord | null>(null);
  const [internalIsLoading, setInternalIsLoading] = React.useState(!isControlled);
  const isLoading = isControlled ? false : internalIsLoading;
  const identity = isControlled ? externalIdentity : internalIdentity;
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );

  const [fullName, setFullName] = React.useState(
    () => externalIdentity?.fullName ?? ""
  );
  const [dateOfBirth, setDateOfBirth] = React.useState(
    () => externalIdentity?.dateOfBirth ?? ""
  );
  const [gender, setGender] = React.useState<IdentityGenderOption | "">(
    () => externalIdentity?.gender ?? ""
  );
  const [addressLine1, setAddressLine1] = React.useState(
    () => externalIdentity?.address?.line1 ?? ""
  );
  const [addressLine2, setAddressLine2] = React.useState(
    () => externalIdentity?.address?.line2 ?? ""
  );
  const [city, setCity] = React.useState(
    () => externalIdentity?.address?.city ?? ""
  );
  const [stateName, setStateName] = React.useState(
    () => externalIdentity?.address?.state ?? ""
  );
  const [postalCode, setPostalCode] = React.useState(
    () => externalIdentity?.address?.postalCode ?? ""
  );
  const [phone, setPhone] = React.useState(
    () => externalIdentity?.contactInfo.phone ?? ""
  );
  const [alternatePhone, setAlternatePhone] = React.useState(
    () => externalIdentity?.contactInfo.alternatePhone ?? ""
  );
  const [contactEmail, setContactEmail] = React.useState(
    () => externalIdentity?.contactInfo.email ?? ""
  );
  const [emergencyName, setEmergencyName] = React.useState(
    () => externalIdentity?.emergencyContact?.name ?? ""
  );
  const [emergencyRelation, setEmergencyRelation] = React.useState(
    () => externalIdentity?.emergencyContact?.relationship ?? ""
  );
  const [emergencyPhone, setEmergencyPhone] = React.useState(
    () => externalIdentity?.emergencyContact?.phone ?? ""
  );
  const [isSavingProfile, setIsSavingProfile] = React.useState(false);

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
        syncFormFields(res.identity);
        setErrorMessage(null);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Failed to load identity profile details"
        );
      })
      .finally(() => {
        if (active) setInternalIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isControlled, syncFormFields]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSavingProfile(true);

    try {
      const hasAddress =
        addressLine1.trim() ||
        city.trim() ||
        stateName.trim() ||
        postalCode.trim();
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
      if (isControlled) {
        onIdentityUpdated?.(res.identity);
      } else {
        setInternalIdentity(res.identity);
      }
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

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Identity Profile Details</CardTitle>
          <CardDescription>Loading your profile details...</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <section className="space-y-6">
      {showBackLink ? (
        <div>
          <Link
            href="/senior"
            className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-border bg-card px-3 text-sm font-medium text-foreground shadow-xs transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Senior Portal
          </Link>
        </div>
      ) : null}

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

      {!identity ? null : (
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
                  <Label htmlFor="id-line2">
                    Landmark / Apartment (optional)
                  </Label>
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
                  <Label htmlFor="id-alt-phone">
                    Alternate phone (optional)
                  </Label>
                  <Input
                    id="id-alt-phone"
                    className="h-11 text-base"
                    value={alternatePhone}
                    onChange={(e) => setAlternatePhone(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="id-contact-email">
                    Contact email (optional)
                  </Label>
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
      )}
    </section>
  );
}
