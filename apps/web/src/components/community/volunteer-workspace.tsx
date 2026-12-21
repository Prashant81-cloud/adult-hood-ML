"use client";

import * as React from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, ClipboardCheck, UserCheck, XCircle } from "lucide-react";
import {
  COMMUNITY_SOCKET_EVENTS,
  SERVICE_STATUS_LABELS,
  SERVICE_TYPE_LABELS,
  SERVICE_TYPES,
  VOLUNTEER_AVAILABILITY_LABELS,
  VOLUNTEER_AVAILABILITY_STATUSES,
  updateVolunteerProfileFormSchema,
  type AssistanceServiceRequest,
  type CommunitySocketNotification,
  type ServiceType,
  type UpdateVolunteerProfileFormInput,
  type VolunteerProfile,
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
import {
  ServiceStatusBadge,
  VolunteerApprovalBadge,
  VolunteerAvailabilityBadge,
} from "./community-badges";

export function VolunteerWorkspace() {
  const [profile, setProfile] = React.useState<VolunteerProfile | null>(null);
  const [services, setServices] = React.useState<AssistanceServiceRequest[]>([]);
  const [selectedService, setSelectedService] =
    React.useState<AssistanceServiceRequest | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [profileSavedMsg, setProfileSavedMsg] = React.useState<string | null>(
    null
  );
  const [liveNotif, setLiveNotif] =
    React.useState<CommunitySocketNotification | null>(null);

  const [responseNote, setResponseNote] = React.useState("");
  const [progressStatus, setProgressStatus] = React.useState<
    "in_progress" | "completed"
  >("in_progress");
  const [progressNote, setProgressNote] = React.useState("");
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);
  const [isActing, setIsActing] = React.useState(false);

  const {
    register,
    control,
    setValue,
    reset,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<UpdateVolunteerProfileFormInput>({
    resolver: zodResolver(updateVolunteerProfileFormSchema),
    defaultValues: {
      phone: "",
      locality: "",
      bio: "",
      skills: ["general_support"],
      availabilityStatus: "available",
      availabilitySchedule: "",
    },
  });

  const selectedSkills = useWatch({ control, name: "skills" });

  React.useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ profile: VolunteerProfile }>("/api/volunteers/me", {
        method: "GET",
      }),
      apiFetch<{ services: AssistanceServiceRequest[] }>("/api/services", {
        method: "GET",
      }),
    ])
      .then(([volRes, srvRes]) => {
        if (!active) return;
        setProfile(volRes.profile);
        reset({
          phone: volRes.profile.phone,
          locality: volRes.profile.locality,
          bio: volRes.profile.bio,
          skills:
            volRes.profile.skills.length > 0
              ? volRes.profile.skills
              : ["general_support"],
          availabilityStatus: volRes.profile.availabilityStatus,
          availabilitySchedule: volRes.profile.availabilitySchedule,
        });
        setServices(srvRes.services);
        setSelectedService(srvRes.services[0] ?? null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load volunteer workspace"
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reset]);

  React.useEffect(() => {
    const socket = createAppSocket();

    socket.on(
      COMMUNITY_SOCKET_EVENTS.VOLUNTEER_APPROVAL_UPDATED,
      (updated: VolunteerProfile) => {
        setProfile(updated);
      }
    );

    const handleService = (updated: AssistanceServiceRequest) => {
      setServices((prev) => {
        if (!updated.assignedTo) {
          return prev.filter((s) => s.id !== updated.id);
        }
        const exists = prev.some((s) => s.id === updated.id);
        return exists
          ? prev.map((s) => (s.id === updated.id ? updated : s))
          : [updated, ...prev];
      });
      setSelectedService((prev) => {
        if (!updated.assignedTo) {
          return prev?.id === updated.id ? null : prev;
        }
        return !prev || prev.id === updated.id ? updated : prev;
      });
    };

    socket.on(COMMUNITY_SOCKET_EVENTS.SERVICE_ASSIGNED, handleService);
    socket.on(COMMUNITY_SOCKET_EVENTS.SERVICE_UPDATED, handleService);
    socket.on(
      COMMUNITY_SOCKET_EVENTS.COMMUNITY_NOTIFICATION,
      (notif: CommunitySocketNotification) => {
        setLiveNotif(notif);
      }
    );

    return () => {
      socket.disconnect();
    };
  }, []);

  const toggleSkill = (skill: ServiceType) => {
    const current = selectedSkills ?? [];
    const next = current.includes(skill)
      ? current.filter((s) => s !== skill)
      : [...current, skill];
    setValue("skills", next, { shouldValidate: true });
  };

  const onSaveProfile = async (values: UpdateVolunteerProfileFormInput) => {
    setError(null);
    setProfileSavedMsg(null);
    try {
      const data = await apiFetch<{ profile: VolunteerProfile }>(
        "/api/volunteers/me",
        {
          method: "PUT",
          body: JSON.stringify(values),
        }
      );
      setProfile(data.profile);
      setProfileSavedMsg("Volunteer profile and availability updated.");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to save volunteer profile"
      );
    }
  };

  const handleDecision = async (decision: "accept" | "decline") => {
    if (!selectedService) return;
    setActionError(null);
    setActionSuccess(null);
    setIsActing(true);
    try {
      const data = await apiFetch<{ service: AssistanceServiceRequest }>(
        `/api/services/${selectedService.id}/respond`,
        {
          method: "PATCH",
          body: JSON.stringify({
            decision,
            note: responseNote.trim() || undefined,
          }),
        }
      );
      setResponseNote("");
      if (decision === "decline") {
        setServices((prev) => prev.filter((s) => s.id !== selectedService.id));
        setSelectedService(null);
        setActionSuccess(`Declined ${data.service.requestCode}.`);
      } else {
        setServices((prev) =>
          prev.map((s) => (s.id === data.service.id ? data.service : s))
        );
        setSelectedService(data.service);
        setActionSuccess(`Accepted ${data.service.requestCode}.`);
      }
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to respond to assignment"
      );
    } finally {
      setIsActing(false);
    }
  };

  const effectiveProgressStatus =
    selectedService?.status === "in_progress" ? "completed" : progressStatus;

  const handleProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService) return;
    setActionError(null);
    setActionSuccess(null);
    setIsActing(true);
    try {
      const data = await apiFetch<{ service: AssistanceServiceRequest }>(
        `/api/services/${selectedService.id}/progress`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: effectiveProgressStatus,
            note: progressNote.trim(),
          }),
        }
      );
      setServices((prev) =>
        prev.map((s) => (s.id === data.service.id ? data.service : s))
      );
      setSelectedService(data.service);
      setProgressNote("");
      setActionSuccess(
        `Updated ${data.service.requestCode} to ${SERVICE_STATUS_LABELS[data.service.status]}.`
      );
      if (data.service.status === "completed") {
        const refreshed = await apiFetch<{ profile: VolunteerProfile }>(
          "/api/volunteers/me",
          { method: "GET" }
        );
        setProfile(refreshed.profile);
      }
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update progress"
      );
    } finally {
      setIsActing(false);
    }
  };

  if (isLoading) {
    return (
      <p className="text-sm text-muted-foreground">
        Loading volunteer workspace...
      </p>
    );
  }

  return (
    <div className="space-y-8">
      {liveNotif ? (
        <Alert>
          <AlertDescription>
            <span className="font-semibold">{liveNotif.title}:</span>{" "}
            {liveNotif.message}
          </AlertDescription>
        </Alert>
      ) : null}

      {profile ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Approval Status</CardDescription>
              <div className="pt-1">
                <VolunteerApprovalBadge status={profile.approvalStatus} />
              </div>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Availability</CardDescription>
              <div className="pt-1">
                <VolunteerAvailabilityBadge
                  status={profile.availabilityStatus}
                />
              </div>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Completed Services</CardDescription>
              <CardTitle className="text-2xl">
                {profile.completedTasksCount}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>
      ) : null}

      {profile && profile.approvalStatus !== "approved" ? (
        <Alert>
          <AlertDescription>
            Your volunteer profile is currently{" "}
            <span className="font-semibold">{profile.approvalStatus}</span>. An
            administrator must approve your profile before you can receive
            senior service assignments.
            {profile.reviewNote ? ` Note: ${profile.reviewNote}` : ""}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-primary" />
              <CardTitle className="text-xl">
                Volunteer Profile &amp; Availability
              </CardTitle>
            </div>
            <CardDescription>
              Keep your locality, service skills, and availability up to date
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit(onSaveProfile)}
              className="space-y-4"
              noValidate
            >
              {error ? (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              ) : null}
              {profileSavedMsg ? (
                <Alert>
                  <AlertDescription>{profileSavedMsg}</AlertDescription>
                </Alert>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="vol-phone">Phone (optional)</Label>
                  <Input
                    id="vol-phone"
                    placeholder="+91 98xxxxxx00"
                    {...register("phone")}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="vol-locality">Locality</Label>
                  <Input
                    id="vol-locality"
                    placeholder="Sector 14"
                    {...register("locality")}
                  />
                  {errors.locality ? (
                    <p className="text-sm text-destructive">
                      {errors.locality.message}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="vol-avail">Availability Status</Label>
                  <select
                    id="vol-avail"
                    className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
                    {...register("availabilityStatus")}
                  >
                    {VOLUNTEER_AVAILABILITY_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {VOLUNTEER_AVAILABILITY_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="vol-sched">Schedule</Label>
                  <Input
                    id="vol-sched"
                    placeholder="Mon-Sat, 9 AM - 5 PM"
                    {...register("availabilitySchedule")}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Skills / Services Offered</Label>
                <div className="flex flex-wrap gap-2">
                  {SERVICE_TYPES.map((skill) => {
                    const checked = (selectedSkills ?? []).includes(skill);
                    return (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => toggleSkill(skill)}
                        className={`rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                          checked
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card text-foreground hover:bg-secondary"
                        }`}
                      >
                        {SERVICE_TYPE_LABELS[skill]}
                      </button>
                    );
                  })}
                </div>
                {errors.skills ? (
                  <p className="text-sm text-destructive">
                    {errors.skills.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="vol-bio">Short Bio (optional)</Label>
                <Textarea
                  id="vol-bio"
                  placeholder="Share your background or how you'd like to help seniors..."
                  {...register("bio")}
                />
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? "Saving..." : "Save Volunteer Profile"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-5 w-5 text-primary" />
                <CardTitle className="text-xl">
                  Assigned Service Tasks
                </CardTitle>
              </div>
              <CardDescription>
                Accept assignments and update completion progress
              </CardDescription>
            </CardHeader>
            <CardContent>
              {services.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No service tasks assigned yet.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {services.map((item) => {
                    const isSelected = selectedService?.id === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedService(item);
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
                              {item.requestCode}
                            </span>
                            <ServiceStatusBadge status={item.status} />
                          </div>
                          <p className="mt-1.5 font-medium">{item.title}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Senior: {item.senior.name} &middot; {item.location}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          {selectedService ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-muted-foreground">
                    {selectedService.requestCode}
                  </span>
                  <ServiceStatusBadge status={selectedService.status} />
                </div>
                <CardTitle className="text-xl">
                  {selectedService.title}
                </CardTitle>
                <CardDescription>
                  {SERVICE_TYPE_LABELS[selectedService.serviceType]} &middot;{" "}
                  {selectedService.senior.name} ({selectedService.location})
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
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

                <p className="rounded-lg border border-border bg-secondary/30 p-3">
                  {selectedService.description}
                </p>

                {selectedService.status === "assigned" ? (
                  <div className="space-y-3 border-t border-border pt-4">
                    <Label htmlFor="vol-respond-note">
                      Response Note (required if declining)
                    </Label>
                    <Input
                      id="vol-respond-note"
                      value={responseNote}
                      onChange={(e) => setResponseNote(e.target.value)}
                      disabled={isActing}
                      placeholder="Availability note or reason"
                    />
                    <div className="flex flex-wrap gap-3">
                      <Button
                        type="button"
                        disabled={isActing}
                        onClick={() => void handleDecision("accept")}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Accept Assignment
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        disabled={isActing}
                        onClick={() => void handleDecision("decline")}
                      >
                        <XCircle className="h-4 w-4" />
                        Decline Assignment
                      </Button>
                    </div>
                  </div>
                ) : null}

                {selectedService.status === "accepted" ||
                selectedService.status === "in_progress" ? (
                  <form
                    onSubmit={handleProgress}
                    className="space-y-3 border-t border-border pt-4"
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="vol-prog-status">Stage</Label>
                        <select
                          id="vol-prog-status"
                          value={effectiveProgressStatus}
                          onChange={(e) =>
                            setProgressStatus(
                              e.target.value as "in_progress" | "completed"
                            )
                          }
                          disabled={isActing}
                          className="flex h-11 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
                        >
                          {selectedService.status === "accepted" ? (
                            <option value="in_progress">In Progress</option>
                          ) : null}
                          <option value="completed">Mark Completed</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="vol-prog-note">
                          Update Note (required)
                        </Label>
                        <Input
                          id="vol-prog-note"
                          value={progressNote}
                          onChange={(e) => setProgressNote(e.target.value)}
                          disabled={isActing}
                          placeholder="On the way / Task completed"
                        />
                      </div>
                    </div>
                    <Button type="submit" disabled={isActing}>
                      {isActing ? "Updating..." : "Update Task Progress"}
                    </Button>
                  </form>
                ) : null}

                <div className="border-t border-border pt-3">
                  <h4 className="mb-2 font-semibold">Task History</h4>
                  <ol className="space-y-2 text-xs">
                    {selectedService.statusHistory.map((h, i) => (
                      <li
                        key={`${h.status}-${h.changedAt}-${i}`}
                        className="rounded-lg border border-border p-2.5"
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
