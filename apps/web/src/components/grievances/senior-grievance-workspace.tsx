"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PlusCircle, Search } from "lucide-react";
import {
  GRIEVANCE_CATEGORIES,
  GRIEVANCE_CATEGORY_LABELS,
  GRIEVANCE_PRIORITIES,
  GRIEVANCE_PRIORITY_LABELS,
  createGrievanceFormSchema,
  type CreateGrievanceFormInput,
  type Grievance,
  type GrievanceDetailData,
  type GrievanceListData,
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
import { ASSISTANT_GRIEVANCE_CREATED_EVENT } from "@/components/assistant/floating-voice-assistant";

export function SeniorGrievanceWorkspace() {
  const [grievances, setGrievances] = React.useState<Grievance[]>([]);
  const [selectedGrievance, setSelectedGrievance] =
    React.useState<Grievance | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [listError, setListError] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = React.useState<string | null>(null);

  const [trackingQuery, setTrackingQuery] = React.useState("");
  const [trackingError, setTrackingError] = React.useState<string | null>(null);
  const [isTracking, setIsTracking] = React.useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateGrievanceFormInput>({
    resolver: zodResolver(createGrievanceFormSchema),
    defaultValues: {
      title: "",
      description: "",
      category: "healthcare",
      priority: "medium",
      location: "",
    },
  });

  const loadGrievances = React.useCallback(async () => {
    try {
      const data = await apiFetch<GrievanceListData>("/api/grievances", {
        method: "GET",
      });
      setGrievances(data.grievances);
      setListError(null);
      setSelectedGrievance((prev) => {
        if (data.grievances.length === 0) return null;
        if (!prev) return data.grievances[0];
        return (
          data.grievances.find((g) => g.id === prev.id) ?? data.grievances[0]
        );
      });
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Failed to load your grievances"
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    apiFetch<GrievanceListData>("/api/grievances", { method: "GET" })
      .then((data) => {
        if (!active) return;
        setGrievances(data.grievances);
        setSelectedGrievance(data.grievances[0] ?? null);
        setListError(null);
      })
      .catch((err) => {
        if (!active) return;
        setListError(
          err instanceof Error ? err.message : "Failed to load your grievances"
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    const handleAssistantCreated = (event: Event) => {
      const created = (event as CustomEvent<Grievance>).detail;
      if (!created?.id) return;
      setGrievances((prev) => [
        created,
        ...prev.filter((item) => item.id !== created.id),
      ]);
      setSelectedGrievance(created);
    };
    window.addEventListener(
      ASSISTANT_GRIEVANCE_CREATED_EVENT,
      handleAssistantCreated
    );
    return () => {
      window.removeEventListener(
        ASSISTANT_GRIEVANCE_CREATED_EVENT,
        handleAssistantCreated
      );
    };
  }, []);

  const onCreateSubmit = async (values: CreateGrievanceFormInput) => {
    setSubmitError(null);
    setSubmitSuccess(null);
    try {
      const data = await apiFetch<GrievanceDetailData>("/api/grievances", {
        method: "POST",
        body: JSON.stringify(values),
      });
      reset();
      setGrievances((prev) => [data.grievance, ...prev]);
      setSelectedGrievance(data.grievance);
      setSubmitSuccess(
        `Grievance submitted. Tracking ID: ${data.grievance.trackingId}`
      );
    } catch (err) {
      setSubmitError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to submit grievance. Please try again."
      );
    }
  };

  const handleTrackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = trackingQuery.trim().toUpperCase();
    if (!cleaned) {
      setTrackingError("Enter a tracking ID (e.g. GRV-20261218-A1B2C3)");
      return;
    }

    setTrackingError(null);
    setIsTracking(true);
    try {
      const data = await apiFetch<GrievanceDetailData>(
        `/api/grievances/track/${encodeURIComponent(cleaned)}`,
        { method: "GET" }
      );
      setSelectedGrievance(data.grievance);
    } catch (err) {
      setTrackingError(
        err instanceof ApiClientError
          ? err.message
          : "Could not find a grievance with that tracking ID"
      );
    } finally {
      setIsTracking(false);
    }
  };

  const handleSelectGrievance = async (grievanceId: string) => {
    try {
      const data = await apiFetch<GrievanceDetailData>(
        `/api/grievances/${grievanceId}`,
        { method: "GET" }
      );
      setSelectedGrievance(data.grievance);
    } catch {
      const localMatch = grievances.find((g) => g.id === grievanceId) ?? null;
      setSelectedGrievance(localMatch);
    }
  };

  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <PlusCircle className="h-5 w-5 text-primary" />
              <CardTitle className="text-xl">Register a Grievance</CardTitle>
            </div>
            <CardDescription>
              Submit an assistance request or issue to receive a unique tracking
              ID.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit(onCreateSubmit)}
              className="space-y-4"
              noValidate
            >
              {submitError ? (
                <Alert variant="destructive">
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              ) : null}
              {submitSuccess ? (
                <Alert>
                  <AlertDescription>{submitSuccess}</AlertDescription>
                </Alert>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="grievance-title">Title</Label>
                <Input
                  id="grievance-title"
                  placeholder="Short summary of your issue"
                  {...register("title")}
                />
                {errors.title ? (
                  <p className="text-sm text-destructive">
                    {errors.title.message}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="grievance-category">Category</Label>
                  <select
                    id="grievance-category"
                    className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...register("category")}
                  >
                    {GRIEVANCE_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {GRIEVANCE_CATEGORY_LABELS[category]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="grievance-priority">Priority</Label>
                  <select
                    id="grievance-priority"
                    className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    {...register("priority")}
                  >
                    {GRIEVANCE_PRIORITIES.map((priority) => (
                      <option key={priority} value={priority}>
                        {GRIEVANCE_PRIORITY_LABELS[priority]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="grievance-location">
                  Locality / Address (optional)
                </Label>
                <Input
                  id="grievance-location"
                  placeholder="Neighborhood or ward"
                  {...register("location")}
                />
                {errors.location ? (
                  <p className="text-sm text-destructive">
                    {errors.location.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="grievance-description">Description</Label>
                <Textarea
                  id="grievance-description"
                  placeholder="Describe what assistance you need..."
                  {...register("description")}
                />
                {errors.description ? (
                  <p className="text-sm text-destructive">
                    {errors.description.message}
                  </p>
                ) : null}
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Submitting..." : "Submit Grievance"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Track by Tracking ID</CardTitle>
              <CardDescription>
                Look up the latest status and timeline of any of your grievances
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleTrackSubmit}
                className="flex flex-col gap-3 sm:flex-row"
              >
                <Input
                  value={trackingQuery}
                  onChange={(e) => setTrackingQuery(e.target.value)}
                  placeholder="GRV-YYYYMMDD-XXXXXX"
                  aria-label="Tracking ID"
                  className="font-mono"
                />
                <Button type="submit" disabled={isTracking}>
                  <Search className="h-4 w-4" />
                  {isTracking ? "Searching..." : "Track"}
                </Button>
              </form>
              {trackingError ? (
                <p className="mt-2 text-sm text-destructive">{trackingError}</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4">
              <div>
                <CardTitle className="text-xl">My Grievances</CardTitle>
                <CardDescription>
                  Select a grievance to inspect details and tracking timeline
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void loadGrievances()}
              >
                Refresh
              </Button>
            </CardHeader>
            <CardContent>
              {listError ? (
                <Alert variant="destructive">
                  <AlertDescription>{listError}</AlertDescription>
                </Alert>
              ) : isLoading ? (
                <p className="text-sm text-muted-foreground">
                  Loading your grievances...
                </p>
              ) : grievances.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  You have not registered any grievances yet.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {grievances.map((item) => {
                    const isSelected = selectedGrievance?.id === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => void handleSelectGrievance(item.id)}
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
                            <div className="flex items-center gap-2">
                              <GrievancePriorityBadge priority={item.priority} />
                              <GrievanceStatusBadge status={item.status} />
                            </div>
                          </div>
                          <p className="mt-1.5 font-medium text-foreground">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {GRIEVANCE_CATEGORY_LABELS[item.category]} &middot;{" "}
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
        </div>
      </div>

      {selectedGrievance ? (
        <GrievanceDetailCard grievance={selectedGrievance} />
      ) : null}
    </div>
  );
}
