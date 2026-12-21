"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { HandHelping } from "lucide-react";
import {
  COMMUNITY_SOCKET_EVENTS,
  ROLE_LABELS,
  SERVICE_TYPE_LABELS,
  SERVICE_TYPES,
  createServiceRequestFormSchema,
  type AssistanceServiceRequest,
  type CreateServiceRequestFormInput,
} from "@adulthood/shared";
import { createAppSocket } from "@/lib/socket-client";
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
import { formatGrievanceDate } from "@/components/grievances/grievance-badges";
import { ServiceStatusBadge } from "./community-badges";

export function SeniorServicesWorkspace() {
  const [services, setServices] = React.useState<AssistanceServiceRequest[]>([]);
  const [selected, setSelected] =
    React.useState<AssistanceServiceRequest | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [isCancelling, setIsCancelling] = React.useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateServiceRequestFormInput>({
    resolver: zodResolver(createServiceRequestFormSchema),
    defaultValues: {
      serviceType: "medicine_delivery",
      title: "",
      description: "",
      location: "",
      preferredSchedule: "",
    },
  });

  React.useEffect(() => {
    let active = true;
    apiFetch<{ services: AssistanceServiceRequest[] }>("/api/services", {
      method: "GET",
    })
      .then((data) => {
        if (!active) return;
        setServices(data.services);
        setSelected(data.services[0] ?? null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load service requests"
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
    const socket = createAppSocket();

    const sync = (updated: AssistanceServiceRequest) => {
      setServices((prev) => {
        const exists = prev.some((s) => s.id === updated.id);
        return exists
          ? prev.map((s) => (s.id === updated.id ? updated : s))
          : [updated, ...prev];
      });
      setSelected((prev) =>
        !prev || prev.id === updated.id ? updated : prev
      );
    };

    socket.on(COMMUNITY_SOCKET_EVENTS.SERVICE_CREATED, sync);
    socket.on(COMMUNITY_SOCKET_EVENTS.SERVICE_ASSIGNED, sync);
    socket.on(COMMUNITY_SOCKET_EVENTS.SERVICE_UPDATED, sync);

    return () => {
      socket.disconnect();
    };
  }, []);

  const onSubmit = async (values: CreateServiceRequestFormInput) => {
    setError(null);
    setSuccessMsg(null);
    try {
      const data = await apiFetch<{ service: AssistanceServiceRequest }>(
        "/api/services",
        {
          method: "POST",
          body: JSON.stringify(values),
        }
      );
      reset();
      setServices((prev) => [data.service, ...prev]);
      setSelected(data.service);
      setSuccessMsg(
        `Assistance request created (${data.service.requestCode}).`
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to create service request"
      );
    }
  };

  const handleCancel = async (id: string) => {
    setIsCancelling(true);
    setError(null);
    try {
      const data = await apiFetch<{ service: AssistanceServiceRequest }>(
        `/api/services/${id}/cancel`,
        { method: "PATCH" }
      );
      setServices((prev) =>
        prev.map((s) => (s.id === data.service.id ? data.service : s))
      );
      setSelected(data.service);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Unable to cancel request"
      );
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <HandHelping className="h-5 w-5 text-primary" />
              <CardTitle className="text-xl">
                Request Assistance Service
              </CardTitle>
            </div>
            <CardDescription>
              Request healthcare help, medicine delivery, home assistance,
              companionship, or general support.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit(onSubmit)}
              className="space-y-4"
              noValidate
            >
              {error ? (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              ) : null}
              {successMsg ? (
                <Alert>
                  <AlertDescription>{successMsg}</AlertDescription>
                </Alert>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="srv-type">Service Type</Label>
                <select
                  id="srv-type"
                  className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                  {...register("serviceType")}
                >
                  {SERVICE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {SERVICE_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="srv-title">Request Title</Label>
                <Input
                  id="srv-title"
                  placeholder="e.g. Monthly prescription pickup"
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
                  <Label htmlFor="srv-location">Location / Address</Label>
                  <Input
                    id="srv-location"
                    placeholder="Sector 14, Block B"
                    {...register("location")}
                  />
                  {errors.location ? (
                    <p className="text-sm text-destructive">
                      {errors.location.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="srv-schedule">Preferred Time</Label>
                  <Input
                    id="srv-schedule"
                    placeholder="Tomorrow 10 AM - 12 PM"
                    {...register("preferredSchedule")}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="srv-desc">Details</Label>
                <Textarea
                  id="srv-desc"
                  placeholder="Share any helpful details for the volunteer or coordinator..."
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
                {isSubmitting ? "Submitting..." : "Submit Assistance Request"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">My Assistance Requests</CardTitle>
              <CardDescription>
                Track volunteer assignment and progress in real time
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <p className="text-sm text-muted-foreground">
                  Loading service requests...
                </p>
              ) : services.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No assistance service requests submitted yet.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {services.map((item) => {
                    const isSelected = selected?.id === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => setSelected(item)}
                          className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                            isSelected
                              ? "border-primary bg-primary/5"
                              : "border-border bg-card hover:bg-secondary/50"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-muted-foreground">
                              {item.requestCode}
                            </span>
                            <ServiceStatusBadge status={item.status} />
                          </div>
                          <p className="mt-1.5 font-medium text-foreground">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {SERVICE_TYPE_LABELS[item.serviceType]} &middot;{" "}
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

          {selected ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-muted-foreground">
                    {selected.requestCode}
                  </span>
                  <ServiceStatusBadge status={selected.status} />
                </div>
                <CardTitle className="text-xl">{selected.title}</CardTitle>
                <CardDescription>
                  {SERVICE_TYPE_LABELS[selected.serviceType]} &middot;{" "}
                  {selected.location}
                  {selected.preferredSchedule
                    ? ` • Preferred: ${selected.preferredSchedule}`
                    : ""}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <p className="rounded-lg border border-border bg-secondary/30 p-3">
                  {selected.description}
                </p>
                <p>
                  <span className="text-muted-foreground">Assigned To: </span>
                  <span className="font-medium">
                    {selected.assignedTo
                      ? `${selected.assignedTo.name} (${ROLE_LABELS[selected.assignedTo.role]})`
                      : "Pending coordinator assignment"}
                  </span>
                </p>
                {selected.completionNote ? (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-emerald-950">
                    <span className="font-semibold">Completion Note: </span>
                    {selected.completionNote}
                  </div>
                ) : null}

                {selected.status !== "completed" &&
                selected.status !== "cancelled" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isCancelling}
                    onClick={() => void handleCancel(selected.id)}
                  >
                    {isCancelling ? "Cancelling..." : "Cancel Request"}
                  </Button>
                ) : null}

                <div className="border-t border-border pt-4">
                  <h4 className="mb-3 font-semibold">Status History</h4>
                  <ol className="space-y-2.5 text-xs">
                    {selected.statusHistory.map((h, i) => (
                      <li
                        key={`${h.status}-${h.changedAt}-${i}`}
                        className="flex flex-col gap-0.5 rounded-lg border border-border p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <ServiceStatusBadge status={h.status} />
                          <span className="text-muted-foreground">
                            {formatGrievanceDate(h.changedAt)}
                          </span>
                        </div>
                        <p className="mt-1 text-sm">{h.note}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
