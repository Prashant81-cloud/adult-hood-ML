import {
  EMERGENCY_ACTIVE_STATUSES,
  type AdminDashboardData,
  type AdminDashboardQuery,
} from "@adulthood/shared";
import { User } from "../../models/User.js";
import { Emergency } from "../emergency/emergency.model.js";
import { Grievance } from "../grievance/grievance.model.js";
import { ServiceRequestModel } from "../services/service.model.js";
import { VolunteerProfileModel } from "../volunteers/volunteer.model.js";
import { WellnessEscalation } from "../wellness/wellness.model.js";

function resolveDateBounds(query: AdminDashboardQuery): {
  createdAtFilter: Record<string, unknown>;
  startDate: string | null;
  endDate: string | null;
} {
  const now = new Date();
  let start: Date | null = null;
  let end: Date | null = null;

  if (query.dateRange === "today") {
    start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
    );
    end = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
    );
  } else if (query.dateRange === "7d") {
    start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    end = now;
  } else if (query.dateRange === "30d") {
    start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    end = now;
  } else if (query.dateRange === "custom") {
    if (query.startDate) {
      start = new Date(`${query.startDate}T00:00:00.000Z`);
    }
    if (query.endDate) {
      end = new Date(`${query.endDate}T23:59:59.999Z`);
    }
  }

  if (!start && !end) {
    return { createdAtFilter: {}, startDate: null, endDate: null };
  }

  const range: Record<string, Date> = {};
  if (start) range.$gte = start;
  if (end) range.$lte = end;

  return {
    createdAtFilter: { createdAt: range },
    startDate: start ? start.toISOString().slice(0, 10) : null,
    endDate: end ? end.toISOString().slice(0, 10) : null,
  };
}

export async function getAdminDashboardMetrics(
  query: AdminDashboardQuery
): Promise<AdminDashboardData> {
  const { createdAtFilter, startDate, endDate } = resolveDateBounds(query);

  const [
    totalRegisteredSeniors,
    activePersonnel,
    pendingGrievances,
    resolvedGrievances,
    activeEmergencies,
    pendingServiceRequests,
    wellnessAlerts,
    totalVolunteers,
    approvedVolunteers,
    pendingVolunteers,
    availableVolunteers,
    completedServices,
  ] = await Promise.all([
    User.countDocuments({ role: "senior", ...createdAtFilter }),
    User.countDocuments({ role: "personnel", status: "active" }),
    Grievance.countDocuments({
      status: {
        $in: ["submitted", "under_review", "assigned", "accepted", "in_progress"],
      },
      ...createdAtFilter,
    }),
    Grievance.countDocuments({
      status: { $in: ["resolved", "closed"] },
      ...createdAtFilter,
    }),
    Emergency.countDocuments({
      status: { $in: EMERGENCY_ACTIVE_STATUSES },
      ...createdAtFilter,
    }),
    ServiceRequestModel.countDocuments({
      status: { $in: ["requested", "assigned", "accepted", "in_progress"] },
      ...createdAtFilter,
    }),
    WellnessEscalation.countDocuments({
      status: { $ne: "resolved" },
      ...createdAtFilter,
    }),
    User.countDocuments({ role: "volunteer", status: "active" }),
    VolunteerProfileModel.countDocuments({ approvalStatus: "approved" }),
    VolunteerProfileModel.countDocuments({ approvalStatus: "pending" }),
    VolunteerProfileModel.countDocuments({
      approvalStatus: "approved",
      availabilityStatus: "available",
    }),
    ServiceRequestModel.countDocuments({
      status: "completed",
      ...createdAtFilter,
    }),
  ]);

  return {
    dateRange: query.dateRange,
    startDate,
    endDate,
    metrics: {
      totalRegisteredSeniors,
      activePersonnel,
      pendingGrievances,
      resolvedGrievances,
      activeEmergencies,
      pendingServiceRequests,
      wellnessAlerts,
      volunteers: {
        total: totalVolunteers,
        approved: approvedVolunteers,
        pending: pendingVolunteers,
        available: availableVolunteers,
        completedServices,
      },
    },
  };
}
