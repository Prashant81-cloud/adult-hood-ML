"use client";

import * as React from "react";
import {
  BadgeCheck,
  CheckCircle2,
  FileText,
  Plus,
  RefreshCw,
  Stethoscope,
} from "lucide-react";
import {
  HEALTHCARE_PROVIDER_TYPE_LABELS,
  HEALTHCARE_PROVIDER_TYPES,
  HEALTHCARE_REQUEST_KIND_LABELS,
  HEALTHCARE_REQUEST_STATUS_LABELS,
  HEALTHCARE_REQUEST_STATUSES,
  type AdminUsersListData,
  type HealthcareAssistanceRequest,
  type HealthcareProvider,
  type HealthcareProviderDetailData,
  type HealthcareProvidersListData,
  type HealthcareProviderType,
  type HealthcareRequestDetailData,
  type HealthcareRequestsListData,
  type HealthcareRequestStatus,
  type PublicUser,
} from "@adulthood/shared";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import { openProtectedPrescriptionDocument } from "@/lib/identity-client";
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

const SELECT_CLASS =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function AdminHealthcareWorkspace() {
  const [providers, setProviders] = React.useState<HealthcareProvider[]>([]);
  const [requests, setRequests] = React.useState<HealthcareAssistanceRequest[]>(
    []
  );
  const [personnelList, setPersonnelList] = React.useState<PublicUser[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );

  // Add provider form
  const [showAddForm, setShowAddForm] = React.useState(false);
  const [pName, setPName] = React.useState("");
  const [pType, setPType] = React.useState<HealthcareProviderType>("clinic");
  const [pSpecialty, setPSpecialty] = React.useState("");
  const [pServices, setPServices] = React.useState("");
  const [pLine1, setPLine1] = React.useState("");
  const [pCity, setPCity] = React.useState("");
  const [pState, setPState] = React.useState("");
  const [pPostal, setPPostal] = React.useState("");
  const [pPhone, setPPhone] = React.useState("");
  const [pHours, setPHours] = React.useState("09:00 - 18:00");
  const [isCreating, setIsCreating] = React.useState(false);

  // Assignment & status edits
  const [assignProviders, setAssignProviders] = React.useState<
    Record<string, string>
  >({});
  const [assignStaff, setAssignStaff] = React.useState<Record<string, string>>(
    {}
  );
  const [statusSelections, setStatusSelections] = React.useState<
    Record<string, HealthcareRequestStatus>
  >({});
  const [requestFilter, setRequestFilter] = React.useState<
    "active" | "completed" | "cancelled" | "rejected" | "all"
  >("active");

  const closedStatuses = React.useMemo(
    () => new Set<HealthcareRequestStatus>(["completed", "cancelled", "rejected"]),
    []
  );
  const activeRequestsCount = requests.filter(
    (r) => !closedStatuses.has(r.status)
  ).length;
  const completedRequestsCount = requests.filter(
    (r) => r.status === "completed"
  ).length;
  const cancelledRequestsCount = requests.filter(
    (r) => r.status === "cancelled"
  ).length;
  const rejectedRequestsCount = requests.filter(
    (r) => r.status === "rejected"
  ).length;
  const filteredRequests = requests.filter((r) => {
    if (requestFilter === "all") return true;
    if (requestFilter === "active") return !closedStatuses.has(r.status);
    return r.status === requestFilter;
  });

  const reload = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const [provRes, reqRes, staffRes] = await Promise.all([
        apiFetch<HealthcareProvidersListData>(
          "/api/healthcare/providers?includeAll=true",
          { method: "GET" }
        ),
        apiFetch<HealthcareRequestsListData>("/api/healthcare/requests", {
          method: "GET",
        }),
        apiFetch<AdminUsersListData>("/api/admin/users?role=personnel&status=active", {
          method: "GET",
        }),
      ]);
      setProviders(provRes.providers);
      setRequests(reqRes.requests);
      setPersonnelList(staffRes.users);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Failed to load healthcare admin workspace"
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<HealthcareProvidersListData>(
        "/api/healthcare/providers?includeAll=true",
        { method: "GET" }
      ),
      apiFetch<HealthcareRequestsListData>("/api/healthcare/requests", {
        method: "GET",
      }),
      apiFetch<AdminUsersListData>(
        "/api/admin/users?role=personnel&status=active",
        { method: "GET" }
      ),
    ])
      .then(([provRes, reqRes, staffRes]) => {
        if (!active) return;
        setProviders(provRes.providers);
        setRequests(reqRes.requests);
        setPersonnelList(staffRes.users);
      })
      .catch((err) => {
        if (active) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Failed to load healthcare workspace"
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreateProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsCreating(true);
    try {
      await apiFetch<HealthcareProviderDetailData>(
        "/api/healthcare/providers",
        {
          method: "POST",
          body: JSON.stringify({
            name: pName.trim(),
            providerType: pType,
            specialty: pSpecialty.trim(),
            servicesOffered: pServices
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            address: {
              line1: pLine1.trim(),
              city: pCity.trim(),
              state: pState.trim(),
              postalCode: pPostal.trim(),
            },
            phone: pPhone.trim(),
            operatingHours: pHours.trim(),
          }),
        }
      );
      setSuccessMessage("Added provider (pending approval & credential check).");
      setShowAddForm(false);
      setPName("");
      setPSpecialty("");
      setPServices("");
      await reload();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Failed to add provider"
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleProviderUpdate = async (
    id: string,
    patch: Record<string, unknown>,
    message: string
  ) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await apiFetch<HealthcareProviderDetailData>(
        `/api/healthcare/providers/${id}`,
        { method: "PATCH", body: JSON.stringify(patch) }
      );
      setSuccessMessage(message);
      await reload();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update provider"
      );
    }
  };

  const handleAssignRequest = async (req: HealthcareAssistanceRequest) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await apiFetch<HealthcareRequestDetailData>(
        `/api/healthcare/requests/${req.id}/assign`,
        {
          method: "PATCH",
          body: JSON.stringify({
            providerId: assignProviders[req.id] || undefined,
            coordinatorId: assignStaff[req.id] || undefined,
          }),
        }
      );
      setSuccessMessage(`Assigned ${req.requestCode}.`);
      await reload();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Failed to assign request"
      );
    }
  };

  const handleStatusChange = async (req: HealthcareAssistanceRequest) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await apiFetch<HealthcareRequestDetailData>(
        `/api/healthcare/requests/${req.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: statusSelections[req.id] ?? req.status,
          }),
        }
      );
      setSuccessMessage(`Updated ${req.requestCode}.`);
      await reload();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : "Failed to update status"
      );
    }
  };

  const approvedProviders = providers.filter(
    (p) => p.approvalStatus === "approved" && p.isActive
  );

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <Stethoscope className="h-5 w-5 text-primary" />
            Healthcare Providers &amp; Medicine Coordination
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage doctor/hospital/pharmacy profiles, approve or suspend
            providers, verify credentials explicitly, and review requests.
          </p>
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void reload()}
            disabled={isLoading}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => setShowAddForm((prev) => !prev)}
          >
            <Plus className="h-4 w-4" />
            Add Provider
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
          <CheckCircle2 className="h-4 w-4" />
          <AlertDescription>{successMessage}</AlertDescription>
        </Alert>
      )}

      {showAddForm && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="text-lg">Add Healthcare Provider</CardTitle>
            <CardDescription>
              New providers start as pending/unverified until explicitly
              approved and verified by an administrator.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateProvider} className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <Label>Provider name</Label>
                  <Input
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Provider type</Label>
                  <select
                    className={SELECT_CLASS}
                    value={pType}
                    onChange={(e) =>
                      setPType(e.target.value as HealthcareProviderType)
                    }
                  >
                    {HEALTHCARE_PROVIDER_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {HEALTHCARE_PROVIDER_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Specialty</Label>
                  <Input
                    placeholder="Geriatric Care / Cardiology / Pharmacy"
                    value={pSpecialty}
                    onChange={(e) => setPSpecialty(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Services offered (comma-separated)</Label>
                  <Input
                    placeholder="OPD Appointment, Home Visit, Lab Pickup"
                    value={pServices}
                    onChange={(e) => setPServices(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Street address</Label>
                  <Input
                    value={pLine1}
                    onChange={(e) => setPLine1(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>City</Label>
                  <Input
                    value={pCity}
                    onChange={(e) => setPCity(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>State</Label>
                  <Input
                    value={pState}
                    onChange={(e) => setPState(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Postal code</Label>
                  <Input
                    value={pPostal}
                    onChange={(e) => setPPostal(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Phone</Label>
                  <Input
                    value={pPhone}
                    onChange={(e) => setPPhone(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Operating hours</Label>
                  <Input
                    value={pHours}
                    onChange={(e) => setPHours(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddForm(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isCreating}>
                  {isCreating ? "Creating..." : "Create Provider"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Providers Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            Healthcare Provider Profiles ({providers.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {providers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No healthcare providers registered yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {providers.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-border p-3 text-sm sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-primary">
                        {p.providerCode}
                      </span>
                      <span className="font-semibold">{p.name}</span>
                      <Badge variant="outline">
                        {HEALTHCARE_PROVIDER_TYPE_LABELS[p.providerType]}
                      </Badge>
                      <Badge
                        variant={
                          p.approvalStatus === "approved"
                            ? "default"
                            : p.approvalStatus === "suspended"
                              ? "destructive"
                              : "secondary"
                        }
                      >
                        {p.approvalStatus}
                      </Badge>
                      <Badge
                        variant={
                          p.verificationStatus === "verified"
                            ? "default"
                            : "outline"
                        }
                      >
                        {p.verificationStatus}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {p.specialty} &middot; {p.address.city}, {p.address.state}{" "}
                      &middot; {p.servicesOffered.join(", ")}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {p.approvalStatus !== "approved" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          void handleProviderUpdate(
                            p.id,
                            { approvalStatus: "approved", isActive: true },
                            `Approved ${p.name}.`
                          )
                        }
                      >
                        Approve
                      </Button>
                    )}
                    {p.approvalStatus !== "suspended" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          void handleProviderUpdate(
                            p.id,
                            { approvalStatus: "suspended" },
                            `Suspended ${p.name}.`
                          )
                        }
                      >
                        Suspend
                      </Button>
                    )}
                    {p.verificationStatus !== "verified" && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          void handleProviderUpdate(
                            p.id,
                            {
                              verificationStatus: "verified",
                              verificationNote:
                                "Credentials checked by administrator",
                            },
                            `Marked ${p.name} credentials verified.`
                          )
                        }
                      >
                        <BadgeCheck className="h-3.5 w-3.5" />
                        Verify Credentials
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Requests Management */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-lg">
              Healthcare &amp; Medicine Requests ({filteredRequests.length})
            </CardTitle>
            <select
              aria-label="Filter healthcare requests by status"
              className={`${SELECT_CLASS} w-52`}
              value={requestFilter}
              onChange={(e) =>
                setRequestFilter(
                  e.target.value as
                    | "active"
                    | "completed"
                    | "cancelled"
                    | "rejected"
                    | "all"
                )
              }
            >
              <option value="active">Active ({activeRequestsCount})</option>
              <option value="completed">
                Completed ({completedRequestsCount})
              </option>
              <option value="cancelled">
                Cancelled ({cancelledRequestsCount})
              </option>
              <option value="rejected">
                Rejected ({rejectedRequestsCount})
              </option>
              <option value="all">All Requests ({requests.length})</option>
            </select>
          </div>
        </CardHeader>
        <CardContent>
          {filteredRequests.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {requests.length === 0
                ? "No healthcare or medicine assistance requests yet."
                : `No ${requestFilter === "all" ? "" : `${requestFilter} `}healthcare or medicine assistance requests.`}
            </p>
          ) : (
            <div className="space-y-3">
              {filteredRequests.map((req) => {
                const isClosed = closedStatuses.has(req.status);
                return (
                <div
                  key={req.id}
                  className="space-y-3 rounded-lg border border-border p-3 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-primary">
                      {req.requestCode}
                    </span>
                    <span className="font-semibold">{req.title}</span>
                    <Badge variant="outline">
                      {HEALTHCARE_REQUEST_KIND_LABELS[req.requestKind]}
                    </Badge>
                    <Badge variant="secondary">
                      {HEALTHCARE_REQUEST_STATUS_LABELS[req.status]}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Senior: {req.senior.name} &middot; {req.deliveryOrVisitAddress}{" "}
                    &middot; {req.contactPhone}
                  </p>

                  {req.prescriptions.length > 0 && (
                    <div className="flex flex-wrap gap-2">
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
                          Inspect Rx: {rx.title}
                        </Button>
                      ))}
                    </div>
                  )}

                  {isClosed ? (
                    <p className="text-xs text-muted-foreground">
                      This request is {HEALTHCARE_REQUEST_STATUS_LABELS[req.status].toLowerCase()}. No further assignment or status updates are available.
                    </p>
                  ) : (
                    <>
                  <div className="grid gap-2 md:grid-cols-3">
                    <select
                      className={SELECT_CLASS}
                      value={
                        assignProviders[req.id] ??
                        req.assignedProvider?.id ??
                        ""
                      }
                      onChange={(e) =>
                        setAssignProviders((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }))
                      }
                    >
                      <option value="">Select approved provider...</option>
                      {approvedProviders.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.providerType})
                        </option>
                      ))}
                    </select>
                    <select
                      className={SELECT_CLASS}
                      value={
                        assignStaff[req.id] ??
                        req.assignedCoordinator?.id ??
                        ""
                      }
                      onChange={(e) =>
                        setAssignStaff((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }))
                      }
                    >
                      <option value="">Select personnel coordinator...</option>
                      {personnelList.map((staff) => (
                        <option key={staff.id} value={staff.id}>
                          {staff.name}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleAssignRequest(req)}
                    >
                      Assign
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      className={`${SELECT_CLASS} w-64`}
                      value={statusSelections[req.id] ?? req.status}
                      onChange={(e) =>
                        setStatusSelections((prev) => ({
                          ...prev,
                          [req.id]: e.target.value as HealthcareRequestStatus,
                        }))
                      }
                    >
                      {HEALTHCARE_REQUEST_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {HEALTHCARE_REQUEST_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleStatusChange(req)}
                    >
                      Update Status
                    </Button>
                  </div>
                    </>
                  )}
                </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
