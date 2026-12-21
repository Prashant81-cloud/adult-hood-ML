import {
  SAFETY_REPORT_CATEGORIES,
  SAFETY_REPORT_STATUSES,
  SERVICE_STATUSES,
  SERVICE_TYPES,
  VOLUNTEER_APPROVAL_STATUSES,
  VOLUNTEER_AVAILABILITY_STATUSES,
} from "../constants/community.js";
import type { GrievanceUserSummary } from "./grievance.js";

export type ServiceType = (typeof SERVICE_TYPES)[number];
export type ServiceStatus = (typeof SERVICE_STATUSES)[number];
export type VolunteerApprovalStatus =
  (typeof VOLUNTEER_APPROVAL_STATUSES)[number];
export type VolunteerAvailabilityStatus =
  (typeof VOLUNTEER_AVAILABILITY_STATUSES)[number];
export type SafetyReportCategory = (typeof SAFETY_REPORT_CATEGORIES)[number];
export type SafetyReportStatus = (typeof SAFETY_REPORT_STATUSES)[number];

export interface ServiceHistoryEntry {
  status: ServiceStatus;
  note: string;
  changedBy: GrievanceUserSummary;
  changedAt: string;
}

export interface AssistanceServiceRequest {
  id: string;
  requestCode: string;
  serviceType: ServiceType;
  title: string;
  description: string;
  location: string;
  preferredSchedule: string;
  status: ServiceStatus;
  senior: GrievanceUserSummary;
  assignedTo: GrievanceUserSummary | null;
  assignedBy: GrievanceUserSummary | null;
  assignedAt: string | null;
  completionNote: string | null;
  statusHistory: ServiceHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface VolunteerProfile {
  id: string;
  user: GrievanceUserSummary;
  phone: string;
  locality: string;
  bio: string;
  skills: ServiceType[];
  availabilityStatus: VolunteerAvailabilityStatus;
  availabilitySchedule: string;
  approvalStatus: VolunteerApprovalStatus;
  reviewedBy: GrievanceUserSummary | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  completedTasksCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SafetyReportAuditEntry {
  action: string;
  status: SafetyReportStatus;
  note: string;
  actor: GrievanceUserSummary;
  timestamp: string;
}

export interface SafetyReport {
  id: string;
  reportCode: string;
  category: SafetyReportCategory;
  subject: string;
  description: string;
  incidentLocation: string;
  suspectedParty: string;
  confidential: boolean;
  status: SafetyReportStatus;
  senior: GrievanceUserSummary;
  assignedInvestigator: GrievanceUserSummary | null;
  investigationNotes: string | null;
  resolutionSummary: string | null;
  auditHistory: SafetyReportAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface CommunitySocketNotification {
  title: string;
  message: string;
  entityType: "service" | "volunteer" | "safety_report";
  entityId: string;
  createdAt: string;
}
