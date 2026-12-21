"use client";

import * as React from "react";
import {
  CheckCircle2,
  FileText,
  LocateFixed,
  Pill,
  Search,
  Send,
  ShieldAlert,
  Stethoscope,
  Upload,
} from "lucide-react";
import {
  HEALTHCARE_PROVIDER_TYPE_LABELS,
  HEALTHCARE_PROVIDER_TYPES,
  HEALTHCARE_REQUEST_KIND_LABELS,
  HEALTHCARE_REQUEST_KINDS,
  HEALTHCARE_REQUEST_STATUS_LABELS,
  IDENTITY_DOCUMENT_MAX_BYTES,
  MEDICINE_DELIVERY_DISCLAIMER,
  PROVIDER_VERIFICATION_DISCLAIMER,
  type HealthcareAssistanceRequest,
  type HealthcareProvider,
  type HealthcareProvidersListData,
  type HealthcareProviderType,
  type HealthcareRequestDetailData,
  type HealthcareRequestKind,
  type HealthcareRequestsListData,
} from "@adulthood/shared";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import {
  openProtectedPrescriptionDocument,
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

export function SeniorHealthcareWorkspace() {
  const [providers, setProviders] = React.useState<HealthcareProvider[]>([]);
  const [requests, setRequests] = React.useState<HealthcareAssistanceRequest[]>(
    []
  );
  const [isLoadingProviders, setIsLoadingProviders] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );

  // Provider directory filters
  const [providerTypeFilter, setProviderTypeFilter] = React.useState<
    HealthcareProviderType | "all"
  >("all");
  const [cityFilter, setCityFilter] = React.useState("");
  const [searchFilter, setSearchFilter] = React.useState("");
  const [userCoords, setUserCoords] = React.useState<{
    lat: number;
    lng: number;
  } | null>(null);

  // New Healthcare / Medicine request form
  const [requestKind, setRequestKind] = React.useState<HealthcareRequestKind>(
    "appointment_assistance"
  );
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [preferredDateTime, setPreferredDateTime] = React.useState("");
  const [deliveryAddress, setDeliveryAddress] = React.useState("");
  const [contactPhone, setContactPhone] = React.useState("");
  const [preferredProviderId, setPreferredProviderId] = React.useState("");
  const [medicineNamesText, setMedicineNamesText] = React.useState("");
  const [dosageNotes, setDosageNotes] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Prescription upload
  const [activeRxReqId, setActiveRxReqId] = React.useState<string | null>(null);
  const [rxTitle, setRxTitle] = React.useState("");
  const [rxFile, setRxFile] = React.useState<File | null>(null);
  const [isUploadingRx, setIsUploadingRx] = React.useState(false);

  const buildProviderQuery = React.useCallback(() => {
    const params = new URLSearchParams();
    if (providerTypeFilter !== "all") {
      params.set("providerType", providerTypeFilter);
    }
    if (cityFilter.trim()) params.set("city", cityFilter.trim());
    if (searchFilter.trim()) params.set("search", searchFilter.trim());
    if (userCoords) {
      params.set("lat", String(userCoords.lat));
      params.set("lng", String(userCoords.lng));
    }
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  }, [providerTypeFilter, cityFilter, searchFilter, userCoords]);

  const reloadRequests = React.useCallback(async () => {
    try {
      const res = await apiFetch<HealthcareRequestsListData>(
        "/api/healthcare/requests",
        { method: "GET" }
      );
      setRequests(res.requests);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Failed to load healthcare requests"
      );
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    apiFetch<HealthcareProvidersListData>(
      `/api/healthcare/providers${buildProviderQuery()}`,
      { method: "GET" }
    )
      .then((res) => {
        if (active) setProviders(res.providers);
      })
      .catch((err) => {
        if (active) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Failed to load healthcare provider directory"
          );
        }
      })
      .finally(() => {
        if (active) setIsLoadingProviders(false);
      });
    return () => {
      active = false;
    };
  }, [buildProviderQuery]);

  React.useEffect(() => {
    let active = true;
    apiFetch<HealthcareRequestsListData>("/api/healthcare/requests", {
      method: "GET",
    })
      .then((res) => {
        if (active) setRequests(res.requests);
      })
      .catch(() => {
        // Ignored if separate error exists
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUseLocation = () => {
    if (!("geolocation" in navigator)) {
      setErrorMessage("Geolocation is unavailable in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setSuccessMessage("Sorted approved providers by distance.");
      },
      () => {
        setErrorMessage(
          "Location access denied. You can filter by city or name instead."
        );
      }
    );
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    const parsedMeds = medicineNamesText
      .split(/[\n,]/)
      .map((m) => m.trim())
      .filter(Boolean);

    try {
      const res = await apiFetch<HealthcareRequestDetailData>(
        "/api/healthcare/requests",
        {
          method: "POST",
          body: JSON.stringify({
            requestKind,
            title: title.trim(),
            description: description.trim(),
            preferredDateTime: preferredDateTime.trim(),
            deliveryOrVisitAddress: deliveryAddress.trim(),
            contactPhone: contactPhone.trim(),
            preferredProviderId: preferredProviderId || undefined,
            ...(requestKind === "medicine_delivery"
              ? {
                  medicineDetails: {
                    medicineNames: parsedMeds,
                    dosageNotes: dosageNotes.trim(),
                    requiresPrescription: true,
                  },
                }
              : {}),
          }),
        }
      );
      setSuccessMessage(`Submitted request ${res.request.requestCode}.`);
      setTitle("");
      setDescription("");
      setPreferredDateTime("");
      setMedicineNamesText("");
      setDosageNotes("");
      await reloadRequests();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to submit healthcare request"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUploadPrescription = async (
    e: React.FormEvent,
    requestId: string
  ) => {
    e.preventDefault();
    if (!rxFile) {
      setErrorMessage("Please choose a prescription file (PDF/JPG/PNG/WebP).");
      return;
    }
    if (rxFile.size > IDENTITY_DOCUMENT_MAX_BYTES) {
      setErrorMessage(
        `Prescription file must be under ${Math.round(IDENTITY_DOCUMENT_MAX_BYTES / 1000)} KB.`
      );
      return;
    }

    setErrorMessage(null);
    setSuccessMessage(null);
    setIsUploadingRx(true);
    try {
      const contentBase64 = await readFileAsDataUrl(rxFile);
      await apiFetch<HealthcareRequestDetailData>(
        `/api/healthcare/requests/${requestId}/prescriptions`,
        {
          method: "POST",
          body: JSON.stringify({
            title: rxTitle.trim() || rxFile.name,
            fileName: rxFile.name,
            mimeType: rxFile.type || "application/pdf",
            contentBase64,
          }),
        }
      );
      setSuccessMessage("Prescription uploaded with strict access protection.");
      setRxTitle("");
      setRxFile(null);
      setActiveRxReqId(null);
      await reloadRequests();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to upload prescription"
      );
    } finally {
      setIsUploadingRx(false);
    }
  };

  const handleCancelRequest = async (requestId: string) => {
    setErrorMessage(null);
    try {
      await apiFetch<HealthcareRequestDetailData>(
        `/api/healthcare/requests/${requestId}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: "cancelled",
            note: "Cancelled by senior citizen",
          }),
        }
      );
      await reloadRequests();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Unable to cancel request"
      );
    }
  };

  return (
    <section className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Stethoscope className="h-6 w-6 text-primary" />
          Healthcare &amp; Medicine Delivery Assistance
        </h2>
        <p className="text-base text-muted-foreground">
          Browse approved doctors, hospitals, clinics, and pharmacies, request
          appointment or home healthcare support, or coordinate prescription
          handoff to authorized pharmacy partners.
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

      {/* Nearby Healthcare Provider Directory */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-xl">
                Doctor, Hospital &amp; Pharmacy Directory
              </CardTitle>
              <CardDescription>
                {PROVIDER_VERIFICATION_DISCLAIMER}
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleUseLocation}
            >
              <LocateFixed className="h-4 w-4" />
              Sort by Distance
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="h-11 pl-9"
                placeholder="Search doctor, hospital, specialty..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
              />
            </div>
            <select
              aria-label="Filter provider type"
              className={SELECT_CLASS}
              value={providerTypeFilter}
              onChange={(e) =>
                setProviderTypeFilter(
                  e.target.value as HealthcareProviderType | "all"
                )
              }
            >
              <option value="all">All Provider Types</option>
              {HEALTHCARE_PROVIDER_TYPES.map((t) => (
                <option key={t} value={t}>
                  {HEALTHCARE_PROVIDER_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
            <Input
              className="h-11"
              placeholder="Filter by city (e.g., Jaipur)"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
            />
          </div>

          {isLoadingProviders ? (
            <p className="text-sm text-muted-foreground">
              Loading approved healthcare providers...
            </p>
          ) : providers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No approved healthcare providers match your filter yet.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {providers.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-border p-4 text-sm"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{p.name}</span>
                      <Badge variant="outline">
                        {HEALTHCARE_PROVIDER_TYPE_LABELS[p.providerType]}
                      </Badge>
                      <Badge
                        variant={
                          p.verificationStatus === "verified"
                            ? "default"
                            : "secondary"
                        }
                      >
                        {p.verificationStatus === "verified"
                          ? "Verified Provider"
                          : "Unverified Credentials"}
                      </Badge>
                      {p.distanceKm !== null && (
                        <Badge variant="secondary">{p.distanceKm} km</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {p.specialty} &middot; {p.address.line1}, {p.address.city}
                      , {p.address.state} &middot; {p.phone}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Services: {p.servicesOffered.join(", ")} &middot; Hours:{" "}
                      {p.operatingHours}
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPreferredProviderId(p.id)}
                  >
                    Select for Request
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Request Creation Form */}
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">
              Request Healthcare or Medicine Assistance
            </CardTitle>
            <CardDescription>
              Schedule appointment support, home visits, or authorized pharmacy
              delivery coordination.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateRequest} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="hc-kind">Assistance type</Label>
                <select
                  id="hc-kind"
                  className={SELECT_CLASS}
                  value={requestKind}
                  onChange={(e) =>
                    setRequestKind(e.target.value as HealthcareRequestKind)
                  }
                >
                  {HEALTHCARE_REQUEST_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {HEALTHCARE_REQUEST_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              {requestKind === "medicine_delivery" && (
                <Alert>
                  <ShieldAlert className="h-4 w-4" />
                  <AlertDescription className="text-xs">
                    {MEDICINE_DELIVERY_DISCLAIMER}
                  </AlertDescription>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="hc-title">Request summary</Label>
                <Input
                  id="hc-title"
                  className="h-11"
                  placeholder={
                    requestKind === "medicine_delivery"
                      ? "Monthly blood pressure medicines refill"
                      : "Cardiology OPD appointment assistance"
                  }
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="hc-desc">Details</Label>
                <Textarea
                  id="hc-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </div>

              {requestKind === "medicine_delivery" && (
                <div className="space-y-3 rounded-lg border border-border bg-secondary/20 p-3">
                  <p className="flex items-center gap-1.5 text-sm font-semibold">
                    <Pill className="h-4 w-4 text-primary" />
                    Medicine Details (attach prescription after submitting)
                  </p>
                  <Textarea
                    rows={2}
                    placeholder="Medicine names (comma or newline separated)"
                    value={medicineNamesText}
                    onChange={(e) => setMedicineNamesText(e.target.value)}
                    required
                  />
                  <Input
                    placeholder="Dosage / pharmacist coordination note (optional)"
                    value={dosageNotes}
                    onChange={(e) => setDosageNotes(e.target.value)}
                  />
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="hc-address">Visit / delivery address</Label>
                  <Input
                    id="hc-address"
                    className="h-11"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="hc-phone">Contact phone</Label>
                  <Input
                    id="hc-phone"
                    className="h-11"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="hc-time">Preferred date / time</Label>
                  <Input
                    id="hc-time"
                    className="h-11"
                    placeholder="Tomorrow morning 10 AM"
                    value={preferredDateTime}
                    onChange={(e) => setPreferredDateTime(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="hc-prov">Preferred provider (optional)</Label>
                  <select
                    id="hc-prov"
                    className={SELECT_CLASS}
                    value={preferredProviderId}
                    onChange={(e) => setPreferredProviderId(e.target.value)}
                  >
                    <option value="">No preference (Admin assigns)</option>
                    {providers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.address.city})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={isSubmitting}
              >
                <Send className="h-4 w-4" />
                {isSubmitting ? "Submitting..." : "Submit Healthcare Request"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Track Healthcare & Medicine Requests */}
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">
              My Healthcare &amp; Medicine Requests ({requests.length})
            </CardTitle>
            <CardDescription>
              Track coordinator/provider assignment and upload restricted
              prescription documents.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {requests.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No healthcare or medicine requests submitted yet.
              </p>
            ) : (
              <div className="space-y-3">
                {requests.map((req) => (
                  <div
                    key={req.id}
                    className="space-y-2.5 rounded-lg border border-border p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-primary">
                            {req.requestCode}
                          </span>
                          <span className="font-semibold">{req.title}</span>
                          <Badge variant="outline">
                            {HEALTHCARE_REQUEST_STATUS_LABELS[req.status]}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {HEALTHCARE_REQUEST_KIND_LABELS[req.requestKind]}
                          {req.assignedProvider
                            ? ` · Provider: ${req.assignedProvider.name}`
                            : ""}
                          {req.assignedCoordinator
                            ? ` · Coordinator: ${req.assignedCoordinator.name}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setActiveRxReqId((prev) =>
                              prev === req.id ? null : req.id
                            )
                          }
                        >
                          <Upload className="h-3.5 w-3.5" />
                          Upload Rx
                        </Button>
                        {req.status !== "completed" &&
                          req.status !== "cancelled" &&
                          req.status !== "rejected" && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => void handleCancelRequest(req.id)}
                            >
                              Cancel
                            </Button>
                          )}
                      </div>
                    </div>

                    {req.medicineDetails && (
                      <p className="text-xs text-muted-foreground">
                        Medicines: {req.medicineDetails.medicineNames.join(", ")}{" "}
                        &middot; Review: {req.medicineDetails.prescriptionState}
                      </p>
                    )}

                    {req.prescriptions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {req.prescriptions.map((rx) => (
                          <Button
                            key={rx.id}
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              void openProtectedPrescriptionDocument(
                                req.id,
                                rx.id,
                                rx.fileName
                              )
                            }
                          >
                            <FileText className="h-3.5 w-3.5" />
                            {rx.title}
                          </Button>
                        ))}
                      </div>
                    )}

                    {activeRxReqId === req.id && (
                      <form
                        onSubmit={(e) => void handleUploadPrescription(e, req.id)}
                        className="space-y-2 rounded border border-border bg-secondary/20 p-2.5"
                      >
                        <Input
                          placeholder="Prescription label (e.g., Dr. Mehta Rx)"
                          value={rxTitle}
                          onChange={(e) => setRxTitle(e.target.value)}
                        />
                        <Input
                          type="file"
                          accept=".pdf,image/jpeg,image/png,image/webp"
                          onChange={(e) =>
                            setRxFile(e.target.files?.[0] ?? null)
                          }
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={isUploadingRx}
                        >
                          {isUploadingRx ? "Uploading..." : "Attach Prescription"}
                        </Button>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
