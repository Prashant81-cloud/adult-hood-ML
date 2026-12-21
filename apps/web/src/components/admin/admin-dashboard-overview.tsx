"use client";

import * as React from "react";
import { BarChart3, RefreshCw } from "lucide-react";
import {
  ADMIN_DATE_RANGES,
  COMMUNITY_SOCKET_EVENTS,
  SOCKET_EVENTS,
  WELLNESS_SOCKET_EVENTS,
  type AdminDashboardData,
  type AdminDateRange,
} from "@adulthood/shared";
import { createAppSocket } from "@/lib/socket-client";
import { apiFetch } from "@/lib/api-client";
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

const RANGE_LABELS: Record<AdminDateRange, string> = {
  all: "All Time",
  today: "Today",
  "7d": "Last 7 Days",
  "30d": "Last 30 Days",
  custom: "Custom Range",
};

export function AdminDashboardOverview() {
  const [dateRange, setDateRange] = React.useState<AdminDateRange>("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [data, setData] = React.useState<AdminDashboardData | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadMetrics = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({ dateRange });
      if (dateRange === "custom") {
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
      }
      const res = await apiFetch<AdminDashboardData>(
        `/api/admin/dashboard?${params.toString()}`,
        { method: "GET" }
      );
      setData(res);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load admin dashboard metrics"
      );
    } finally {
      setIsLoading(false);
    }
  }, [dateRange, startDate, endDate]);

  React.useEffect(() => {
    if (dateRange === "custom" && !startDate && !endDate) {
      return;
    }

    let active = true;
    const params = new URLSearchParams({ dateRange });
    if (dateRange === "custom") {
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
    }

    apiFetch<AdminDashboardData>(`/api/admin/dashboard?${params.toString()}`, {
      method: "GET",
    })
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load admin dashboard metrics"
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dateRange, startDate, endDate]);

  React.useEffect(() => {
    const socket = createAppSocket();

    const triggerRefresh = () => {
      void loadMetrics();
    };

    socket.on(SOCKET_EVENTS.EMERGENCY_CREATED, triggerRefresh);
    socket.on(SOCKET_EVENTS.EMERGENCY_UPDATED, triggerRefresh);
    socket.on(WELLNESS_SOCKET_EVENTS.ESCALATION_CREATED, triggerRefresh);
    socket.on(WELLNESS_SOCKET_EVENTS.ESCALATION_UPDATED, triggerRefresh);
    socket.on(COMMUNITY_SOCKET_EVENTS.SERVICE_CREATED, triggerRefresh);
    socket.on(COMMUNITY_SOCKET_EVENTS.SERVICE_UPDATED, triggerRefresh);
    socket.on(COMMUNITY_SOCKET_EVENTS.VOLUNTEER_APPROVAL_UPDATED, triggerRefresh);

    return () => {
      socket.disconnect();
    };
  }, [loadMetrics]);

  return (
    <Card className="border-primary/20 shadow-sm">
      <CardHeader className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="h-6 w-6 text-primary" />
            <div>
              <CardTitle className="text-2xl">
                Platform Operations Overview
              </CardTitle>
              <CardDescription>
                Live database metrics across seniors, personnel, grievances,
                SOS, services, wellness, and volunteers
              </CardDescription>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isLoading}
            onClick={() => void loadMetrics()}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh Metrics
          </Button>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-wrap gap-1.5 rounded-lg border border-border bg-secondary/50 p-1">
            {ADMIN_DATE_RANGES.map((range) => (
              <button
                key={range}
                type="button"
                onClick={() => setDateRange(range)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  dateRange === range
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {RANGE_LABELS[range]}
              </button>
            ))}
          </div>

          {dateRange === "custom" ? (
            <div className="flex flex-wrap items-end gap-2">
              <div className="space-y-1">
                <Label htmlFor="dash-start" className="text-xs">
                  From
                </Label>
                <Input
                  id="dash-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="dash-end" className="text-xs">
                  To
                </Label>
                <Input
                  id="dash-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {data ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">
                  Registered Seniors
                </p>
                <p className="mt-1 text-3xl font-bold">
                  {data.metrics.totalRegisteredSeniors}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">
                  Active Personnel
                </p>
                <p className="mt-1 text-3xl font-bold">
                  {data.metrics.activePersonnel}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">
                  Pending Grievances
                </p>
                <p className="mt-1 text-3xl font-bold">
                  {data.metrics.pendingGrievances}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">
                  Resolved Grievances
                </p>
                <p className="mt-1 text-3xl font-bold">
                  {data.metrics.resolvedGrievances}
                </p>
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50/40 p-4">
                <p className="text-xs text-red-900">Active Emergencies</p>
                <p className="mt-1 text-3xl font-bold text-red-950">
                  {data.metrics.activeEmergencies}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">
                  Pending Service Requests
                </p>
                <p className="mt-1 text-3xl font-bold">
                  {data.metrics.pendingServiceRequests}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
                <p className="text-xs text-amber-900">Open Wellness Alerts</p>
                <p className="mt-1 text-3xl font-bold text-amber-950">
                  {data.metrics.wellnessAlerts}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-secondary/30 p-4">
                <p className="text-xs text-muted-foreground">
                  Volunteer Statistics
                </p>
                <p className="mt-1 text-lg font-bold">
                  {data.metrics.volunteers.approved} approved /{" "}
                  {data.metrics.volunteers.total} total
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {data.metrics.volunteers.pending} pending &middot;{" "}
                  {data.metrics.volunteers.available} available &middot;{" "}
                  {data.metrics.volunteers.completedServices} completed tasks
                </p>
              </div>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Loading platform metrics...
          </p>
        )}
      </CardContent>
    </Card>
  );
}
