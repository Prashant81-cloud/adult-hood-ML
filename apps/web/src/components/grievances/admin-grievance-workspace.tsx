"use client";

import * as React from "react";
import { Search, UserPlus } from "lucide-react";
import {
  GRIEVANCE_CATEGORIES,
  GRIEVANCE_CATEGORY_LABELS,
  GRIEVANCE_PRIORITIES,
  GRIEVANCE_PRIORITY_LABELS,
  GRIEVANCE_STATUSES,
  GRIEVANCE_STATUS_LABELS,
  type Grievance,
  type GrievanceCategory,
  type GrievanceDetailData,
  type GrievanceListData,
  type GrievancePriority,
  type GrievanceStatus,
  type GrievanceUserSummary,
  type PersonnelListData,
} from "@adulthood/shared";
import { apiFetch, ApiClientError } from "@/lib/api-client";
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
import { Textarea } from "@/components/ui/textarea";
import {
  formatGrievanceDate,
  GrievancePriorityBadge,
  GrievanceStatusBadge,
} from "./grievance-badges";
import { GrievanceDetailCard } from "./grievance-detail-card";

export function AdminGrievanceWorkspace() {
  const [grievances, setGrievances] = React.useState<Grievance[]>([]);
  const [personnel, setPersonnel] = React.useState<GrievanceUserSummary[]>([]);
  const [selectedGrievance, setSelectedGrievance] =
    React.useState<Grievance | null>(null);

  const [statusFilter, setStatusFilter] = React.useState<GrievanceStatus | "">(
    ""
  );
  const [categoryFilter, setCategoryFilter] = React.useState<
    GrievanceCategory | ""
  >("");
  const [priorityFilter, setPriorityFilter] = React.useState<
    GrievancePriority | ""
  >("");
  const [searchInput, setSearchInput] = React.useState("");
  const [appliedSearch, setAppliedSearch] = React.useState("");

  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);
  const [isSubmittingAction, setIsSubmittingAction] = React.useState(false);

  const [selectedPersonnelId, setSelectedPersonnelId] = React.useState("");
  const [assignNote, setAssignNote] = React.useState("");

  const [adminStatusTarget, setAdminStatusTarget] = React.useState<
    "under_review" | "resolved" | "closed" | "rejected"
  >("resolved");
  const [adminStatusNote, setAdminStatusNote] = React.useState("");
  const [adminResolutionSummary, setAdminResolutionSummary] =
    React.useState("");

  const fetchGrievances = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (categoryFilter) params.set("category", categoryFilter);
      if (priorityFilter) params.set("priority", priorityFilter);
      if (appliedSearch) params.set("search", appliedSearch);

      const qs = params.toString();
      const data = await apiFetch<GrievanceListData>(
        `/api/grievances${qs ? `?${qs}` : ""}`,
        { method: "GET" }
      );
      setGrievances(data.grievances);
      setError(null);
      setSelectedGrievance((prev) => {
        if (data.grievances.length === 0) return null;
        if (!prev) return data.grievances[0];
        return (
          data.grievances.find((g) => g.id === prev.id) ?? data.grievances[0]
        );
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load grievances"
      );
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, categoryFilter, priorityFilter, appliedSearch]);

  React.useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    if (categoryFilter) params.set("category", categoryFilter);
    if (priorityFilter) params.set("priority", priorityFilter);
    if (appliedSearch) params.set("search", appliedSearch);
    const qs = params.toString();

    apiFetch<GrievanceListData>(`/api/grievances${qs ? `?${qs}` : ""}`, {
      method: "GET",
    })
      .then((data) => {
        if (!active) return;
        setGrievances(data.grievances);
        setError(null);
        setSelectedGrievance((prev) => {
          if (data.grievances.length === 0) return null;
          if (!prev) return data.grievances[0];
          return (
            data.grievances.find((g) => g.id === prev.id) ?? data.grievances[0]
          );
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load grievances"
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [statusFilter, categoryFilter, priorityFilter, appliedSearch]);

  React.useEffect(() => {
    let active = true;
    apiFetch<PersonnelListData>("/api/grievances/personnel", { method: "GET" })
      .then((data) => {
        if (!active) return;
        setPersonnel(data.personnel);
        if (data.personnel.length > 0) {
          setSelectedPersonnelId((prev) => prev || data.personnel[0].id);
        }
      })
      .catch(() => {
        // Non-fatal: handled when assigning if empty
      });

    return () => {
      active = false;
    };
  }, []);

  const syncUpdatedGrievance = (updated: Grievance) => {
    setSelectedGrievance(updated);
    setGrievances((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGrievance || !selectedPersonnelId) return;

    setActionError(null);
    setActionSuccess(null);
    setIsSubmittingAction(true);
    try {
      const data = await apiFetch<GrievanceDetailData>(
        `/api/grievances/${selectedGrievance.id}/assign`,
        {
          method: "PATCH",
          body: JSON.stringify({
            personnelId: selectedPersonnelId,
            note: assignNote.trim() || undefined,
          }),
        }
      );
      syncUpdatedGrievance(data.grievance);
      setAssignNote("");
      setActionSuccess(
        `Assigned ${data.grievance.trackingId} to ${data.grievance.assignedPersonnel?.name ?? "personnel"}.`
      );
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to assign grievance"
      );
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGrievance) return;

    setActionError(null);
    setActionSuccess(null);
    setIsSubmittingAction(true);
    try {
      const data = await apiFetch<GrievanceDetailData>(
        `/api/grievances/${selectedGrievance.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: adminStatusTarget,
            note: adminStatusNote.trim() || undefined,
            resolutionSummary: adminResolutionSummary.trim() || undefined,
          }),
        }
      );
      syncUpdatedGrievance(data.grievance);
      setAdminStatusNote("");
      setAdminResolutionSummary("");
      setActionSuccess(
        `Updated ${data.grievance.trackingId} to ${GRIEVANCE_STATUS_LABELS[data.grievance.status]}.`
      );
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update grievance status"
      );
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  const clearFilters = () => {
    setStatusFilter("");
    setCategoryFilter("");
    setPriorityFilter("");
    setSearchInput("");
    setAppliedSearch("");
  };

  const needsAssignmentCount = grievances.filter((g) =>
    ["submitted", "under_review", "rejected"].includes(g.status)
  ).length;
  const activeCount = grievances.filter((g) =>
    ["assigned", "accepted", "in_progress"].includes(g.status)
  ).length;
  const resolvedClosedCount = grievances.filter((g) =>
    ["resolved", "closed"].includes(g.status)
  ).length;

  const canAssignSelected =
    selectedGrievance !== null &&
    ["submitted", "under_review", "assigned", "rejected"].includes(
      selectedGrievance.status
    );

  const isSelectedClosed = selectedGrievance?.status === "closed";

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Matching Grievances</CardDescription>
            <CardTitle className="text-2xl">{grievances.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Awaiting Assignment</CardDescription>
            <CardTitle className="text-2xl">{needsAssignmentCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active with Personnel</CardDescription>
            <CardTitle className="text-2xl">{activeCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Resolved / Closed</CardDescription>
            <CardTitle className="text-2xl">{resolvedClosedCount}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Filter &amp; Search</CardTitle>
          <CardDescription>
            Filter grievances by status, category, priority, or tracking ID /
            keyword
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search tracking ID, title, description, or location..."
              aria-label="Search grievances"
            />
            <Button type="submit">
              <Search className="h-4 w-4" />
              Search
            </Button>
            <Button type="button" variant="outline" onClick={clearFilters}>
              Reset
            </Button>
          </form>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="filter-status">Status</Label>
              <select
                id="filter-status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as GrievanceStatus | "")
                }
                className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
              >
                <option value="">All statuses</option>
                {GRIEVANCE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {GRIEVANCE_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-category">Category</Label>
              <select
                id="filter-category"
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as GrievanceCategory | "")
                }
                className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
              >
                <option value="">All categories</option>
                {GRIEVANCE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {GRIEVANCE_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-priority">Priority</Label>
              <select
                id="filter-priority"
                value={priorityFilter}
                onChange={(e) =>
                  setPriorityFilter(e.target.value as GrievancePriority | "")
                }
                className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
              >
                <option value="">All priorities</option>
                {GRIEVANCE_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {GRIEVANCE_PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle className="text-xl">All Grievances</CardTitle>
              <CardDescription>
                Select an item to assign personnel or update status
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchGrievances()}
            >
              Refresh
            </Button>
          </CardHeader>
          <CardContent>
            {error ? (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : isLoading ? (
              <p className="text-sm text-muted-foreground">
                Loading grievances...
              </p>
            ) : grievances.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No grievances match your current filters.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {grievances.map((item) => {
                  const isSelected = selectedGrievance?.id === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedGrievance(item);
                          setActionError(null);
                          setActionSuccess(null);
                        }}
                        className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "border-primary bg-primary/5"
                            : "border-border bg-card hover:bg-secondary/50"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-muted-foreground">
                            {item.trackingId}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <GrievancePriorityBadge priority={item.priority} />
                            <GrievanceStatusBadge status={item.status} />
                          </div>
                        </div>
                        <p className="mt-1.5 font-medium text-foreground">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Senior: {item.senior.name} &middot;{" "}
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
          {selectedGrievance ? (
            <GrievanceDetailCard
              grievance={selectedGrievance}
              actions={
                <div className="space-y-6">
                  {actionError ? (
                    <Alert variant="destructive">
                      <AlertDescription>{actionError}</AlertDescription>
                    </Alert>
                  ) : null}
                  {actionSuccess ? (
                    <Alert>
                      <AlertDescription>{actionSuccess}</AlertDescription>
                    </Alert>
                  ) : null}

                  <form onSubmit={handleAssign} className="space-y-3">
                    <div className="flex items-center gap-2">
                      <UserPlus className="h-4 w-4 text-primary" />
                      <h3 className="text-sm font-semibold">
                        Personnel Assignment
                      </h3>
                    </div>

                    {personnel.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No active support personnel accounts found. Register a
                        user with the Support Personnel role to assign
                        grievances.
                      </p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="assign-personnel">
                            Select Personnel
                          </Label>
                          <select
                            id="assign-personnel"
                            value={selectedPersonnelId}
                            onChange={(e) =>
                              setSelectedPersonnelId(e.target.value)
                            }
                            disabled={!canAssignSelected || isSubmittingAction}
                            className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                          >
                            {personnel.map((person) => (
                              <option key={person.id} value={person.id}>
                                {person.name} ({person.email})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="assign-note">
                            Assignment Note (optional)
                          </Label>
                          <Input
                            id="assign-note"
                            value={assignNote}
                            onChange={(e) => setAssignNote(e.target.value)}
                            disabled={!canAssignSelected || isSubmittingAction}
                            placeholder="Instructions for personnel"
                          />
                        </div>
                      </div>
                    )}

                    <Button
                      type="submit"
                      disabled={
                        !canAssignSelected ||
                        personnel.length === 0 ||
                        isSubmittingAction
                      }
                    >
                      {selectedGrievance.assignedPersonnel
                        ? "Reassign Personnel"
                        : "Assign to Personnel"}
                    </Button>
                  </form>

                  <form
                    onSubmit={handleStatusUpdate}
                    className="space-y-3 border-t border-border pt-5"
                  >
                    <h3 className="text-sm font-semibold">
                      Administrative Status Control
                    </h3>

                    {isSelectedClosed ? (
                      <p className="text-sm text-muted-foreground">
                        This grievance is closed and can no longer be modified.
                      </p>
                    ) : (
                      <>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label htmlFor="admin-status">New Status</Label>
                            <select
                              id="admin-status"
                              value={adminStatusTarget}
                              onChange={(e) =>
                                setAdminStatusTarget(
                                  e.target.value as
                                    | "under_review"
                                    | "resolved"
                                    | "closed"
                                    | "rejected"
                                )
                              }
                              disabled={isSubmittingAction}
                              className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                            >
                              <option value="under_review">Under Review</option>
                              <option value="resolved">Resolved</option>
                              <option value="closed">Closed</option>
                              <option value="rejected">Rejected</option>
                            </select>
                          </div>

                          <div className="space-y-1.5">
                            <Label htmlFor="admin-note">
                              Status Note{" "}
                              {adminStatusTarget === "rejected"
                                ? "(required)"
                                : "(optional)"}
                            </Label>
                            <Input
                              id="admin-note"
                              value={adminStatusNote}
                              onChange={(e) =>
                                setAdminStatusNote(e.target.value)
                              }
                              disabled={isSubmittingAction}
                              placeholder="Reason or update note"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="admin-resolution">
                            Resolution Summary (optional)
                          </Label>
                          <Textarea
                            id="admin-resolution"
                            value={adminResolutionSummary}
                            onChange={(e) =>
                              setAdminResolutionSummary(e.target.value)
                            }
                            disabled={isSubmittingAction}
                            placeholder="Outcome details for the senior citizen"
                          />
                        </div>

                        <Button
                          type="submit"
                          variant="secondary"
                          disabled={isSubmittingAction}
                        >
                          Update Grievance Status
                        </Button>
                      </>
                    )}
                  </form>
                </div>
              }
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">Grievance Details</CardTitle>
                <CardDescription>
                  Select a grievance from the list to inspect details and manage
                  assignments.
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
