"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Radio,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import {
  EMERGENCY_ACTIVE_STATUSES,
  EMERGENCY_TYPE_LABELS,
  EMERGENCY_TYPES,
  type Emergency,
  type EmergencyDetailData,
  type EmergencyListData,
  type EmergencyLocation,
  type EmergencySocketNotification,
  type EmergencyType,
} from "@adulthood/shared";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useEmergencySocket } from "@/lib/use-emergency-socket";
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
import { formatGrievanceDate } from "@/components/grievances/grievance-badges";
import { EmergencyStatusBadge } from "./emergency-badges";
import { EmergencyDetailCard } from "./emergency-detail-card";

const INITIAL_LOCATION: EmergencyLocation = {
  latitude: null,
  longitude: null,
  accuracyMeters: null,
  addressLabel: "",
  locationSource: "unavailable",
  permissionState: "unavailable",
};

export function SeniorEmergencyWorkspace() {
  const [emergencies, setEmergencies] = React.useState<Emergency[]>([]);
  const [selectedEmergency, setSelectedEmergency] =
    React.useState<Emergency | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [liveBanner, setLiveBanner] =
    React.useState<EmergencySocketNotification | null>(null);

  // SOS confirmation state (requires explicit 2-step confirmation)
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false);
  const [emergencyType, setEmergencyType] =
    React.useState<EmergencyType>("urgent_help");
  const [description, setDescription] = React.useState("");
  const [addressLabel, setAddressLabel] = React.useState("");
  const [locationState, setLocationState] =
    React.useState<EmergencyLocation>(INITIAL_LOCATION);
  const [isLocating, setIsLocating] = React.useState(false);
  const [locationMessage, setLocationMessage] = React.useState<string | null>(
    null
  );
  const [isTriggering, setIsTriggering] = React.useState(false);
  const [isCancelling, setIsCancelling] = React.useState(false);

  const upsertEmergency = React.useCallback((updated: Emergency) => {
    setEmergencies((prev) => {
      const exists = prev.some((item) => item.id === updated.id);
      return exists
        ? prev.map((item) => (item.id === updated.id ? updated : item))
        : [updated, ...prev];
    });
    setSelectedEmergency((prev) =>
      !prev || prev.id === updated.id ? updated : prev
    );
  }, []);

  const { connectionStatus } = useEmergencySocket({
    onCreated: upsertEmergency,
    onAssigned: upsertEmergency,
    onUpdated: upsertEmergency,
    onNotification: setLiveBanner,
  });

  React.useEffect(() => {
    let active = true;
    apiFetch<EmergencyListData>("/api/emergencies", { method: "GET" })
      .then((data) => {
        if (!active) return;
        setEmergencies(data.emergencies);
        setSelectedEmergency(data.emergencies[0] ?? null);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load emergency history"
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const requestBrowserLocation = React.useCallback(() => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setLocationState((prev) => ({
        ...prev,
        latitude: null,
        longitude: null,
        accuracyMeters: null,
        locationSource: addressLabel.trim() ? "manual" : "unavailable",
        permissionState: "unsupported",
      }));
      setLocationMessage(
        "Browser geolocation is not supported on this device. You can enter your address or landmark manually below."
      );
      return;
    }

    setIsLocating(true);
    setLocationMessage("Requesting your current location...");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocating(false);
        setLocationState((prev) => ({
          ...prev,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyMeters: position.coords.accuracy ?? null,
          locationSource: "gps",
          permissionState: "granted",
        }));
        setLocationMessage(
          `GPS location captured (${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)}).`
        );
      },
      (geoError) => {
        setIsLocating(false);
        const denied = geoError.code === geoError.PERMISSION_DENIED;
        setLocationState((prev) => ({
          ...prev,
          latitude: null,
          longitude: null,
          accuracyMeters: null,
          locationSource: addressLabel.trim() ? "manual" : "unavailable",
          permissionState: denied ? "denied" : "unavailable",
        }));
        setLocationMessage(
          denied
            ? "Location permission was denied. You can still enter your address manually and send the SOS alert."
            : "Could not determine GPS coordinates right now. You can enter your address manually and send the SOS alert."
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 30000,
      }
    );
  }, [addressLabel]);

  const handleOpenConfirm = () => {
    setError(null);
    setIsConfirmOpen(true);
    requestBrowserLocation();
  };

  const handleConfirmSos = async () => {
    setError(null);
    setIsTriggering(true);
    try {
      const trimmedAddress = addressLabel.trim();
      const payloadLocation: EmergencyLocation = {
        ...locationState,
        addressLabel: trimmedAddress,
        locationSource:
          locationState.latitude !== null && locationState.longitude !== null
            ? "gps"
            : trimmedAddress
              ? "manual"
              : "unavailable",
      };

      const data = await apiFetch<EmergencyDetailData>("/api/emergencies", {
        method: "POST",
        body: JSON.stringify({
          emergencyType,
          description: description.trim(),
          location: payloadLocation,
          confirmed: true,
        }),
      });

      upsertEmergency(data.emergency);
      setIsConfirmOpen(false);
      setDescription("");
      setAddressLabel("");
      setLocationState(INITIAL_LOCATION);
      setLocationMessage(null);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not send SOS alert. Please try again."
      );
    } finally {
      setIsTriggering(false);
    }
  };

  const handleCancelActiveSos = async (emergencyId: string) => {
    setError(null);
    setIsCancelling(true);
    try {
      const data = await apiFetch<EmergencyDetailData>(
        `/api/emergencies/${emergencyId}/cancel`,
        {
          method: "PATCH",
          body: JSON.stringify({
            note: "Cancelled by senior citizen",
          }),
        }
      );
      upsertEmergency(data.emergency);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to cancel emergency alert"
      );
    } finally {
      setIsCancelling(false);
    }
  };

  const canCancelSelected =
    selectedEmergency !== null &&
    (EMERGENCY_ACTIVE_STATUSES as readonly string[]).includes(
      selectedEmergency.status
    ) &&
    selectedEmergency.status !== "assistance_provided";

  return (
    <div className="space-y-6">
      <Card className="border-red-300 bg-red-50/40 shadow-sm">
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="h-6 w-6 text-destructive" />
              <div>
                <CardTitle className="text-2xl text-red-950">
                  Emergency SOS Assistance
                </CardTitle>
                <CardDescription className="text-sm text-red-900/80">
                  Demo community assistance workflow &mdash; for life-threatening
                  emergencies, call local emergency services (112 / 108)
                  directly.
                </CardDescription>
              </div>
            </div>

            <Badge
              variant={
                connectionStatus === "connected" ? "default" : "secondary"
              }
              className="gap-1.5"
            >
              <Radio className="h-3.5 w-3.5" />
              {connectionStatus === "connected"
                ? "Live Updates Connected"
                : "Connecting Live Updates..."}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {liveBanner ? (
            <Alert>
              <AlertDescription>
                <span className="font-semibold">{liveBanner.title}:</span>{" "}
                {liveBanner.message}
              </AlertDescription>
            </Alert>
          ) : null}

          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          {!isConfirmOpen ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-card p-6 text-center">
              <Button
                type="button"
                variant="destructive"
                size="lg"
                onClick={handleOpenConfirm}
                className="h-16 min-w-[260px] rounded-full px-8 text-lg font-bold shadow-md"
              >
                <AlertTriangle className="h-6 w-6" />
                Trigger Emergency SOS
              </Button>
              <p className="max-w-md text-sm text-muted-foreground">
                Pressing this button opens a confirmation screen so an alert is
                never sent by mistake.
              </p>
            </div>
          ) : (
            <div className="space-y-4 rounded-2xl border-2 border-destructive bg-card p-5">
              <div>
                <h3 className="text-lg font-semibold text-destructive">
                  Confirm Emergency SOS Alert
                </h3>
                <p className="text-sm text-muted-foreground">
                  Review your location and assistance details, then confirm to
                  notify adultHOOD coordinators immediately.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="sos-type">Type of Urgent Help</Label>
                  <select
                    id="sos-type"
                    value={emergencyType}
                    onChange={(e) =>
                      setEmergencyType(e.target.value as EmergencyType)
                    }
                    className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                  >
                    {EMERGENCY_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {EMERGENCY_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sos-address">
                    Address / Landmark (recommended if GPS is off)
                  </Label>
                  <Input
                    id="sos-address"
                    value={addressLabel}
                    onChange={(e) => setAddressLabel(e.target.value)}
                    placeholder="Flat 4B, Sector 14, near City Park"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sos-note">Short Note (optional)</Label>
                <Textarea
                  id="sos-note"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share any immediate details for the responder..."
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-secondary/40 px-3.5 py-2.5 text-sm">
                <span className="text-muted-foreground">
                  {locationMessage ?? "Location status pending."}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isLocating}
                  onClick={requestBrowserLocation}
                >
                  <MapPin className="h-4 w-4" />
                  {isLocating ? "Locating..." : "Retry GPS"}
                </Button>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="destructive"
                  size="lg"
                  disabled={isTriggering}
                  onClick={() => void handleConfirmSos()}
                >
                  <CheckCircle2 className="h-5 w-5" />
                  {isTriggering
                    ? "Sending SOS Alert..."
                    : "Confirm & Send SOS Alert"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  disabled={isTriggering}
                  onClick={() => {
                    setIsConfirmOpen(false);
                    setLocationMessage(null);
                  }}
                >
                  <XCircle className="h-5 w-5" />
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-xl">My SOS Alerts</CardTitle>
            <CardDescription>
              Live status updates appear automatically
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-sm text-muted-foreground">
                Loading SOS history...
              </p>
            ) : emergencies.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No SOS alerts have been triggered from your account.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {emergencies.map((item) => {
                  const isSelected = selectedEmergency?.id === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedEmergency(item)}
                        className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "border-destructive bg-red-50/50"
                            : "border-border bg-card hover:bg-secondary/50"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-muted-foreground">
                            {item.alertCode}
                          </span>
                          <EmergencyStatusBadge status={item.status} />
                        </div>
                        <p className="mt-1.5 font-medium text-foreground">
                          {EMERGENCY_TYPE_LABELS[item.emergencyType]}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {formatGrievanceDate(item.createdAt)}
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
          {selectedEmergency ? (
            <EmergencyDetailCard
              emergency={selectedEmergency}
              actions={
                canCancelSelected ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isCancelling}
                    onClick={() =>
                      void handleCancelActiveSos(selectedEmergency.id)
                    }
                  >
                    {isCancelling ? "Cancelling..." : "Cancel Active SOS Alert"}
                  </Button>
                ) : null
              }
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">SOS Status Details</CardTitle>
                <CardDescription>
                  Select an SOS alert to inspect its live status, map location,
                  and responder updates.
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
