import {
  GRIEVANCE_CATEGORIES,
  GRIEVANCE_PRIORITIES,
  GRIEVANCE_STATUSES,
} from "../constants/grievance.js";
import type { UserRole } from "./index.js";

export type GrievanceStatus = (typeof GRIEVANCE_STATUSES)[number];
export type GrievanceCategory = (typeof GRIEVANCE_CATEGORIES)[number];
export type GrievancePriority = (typeof GRIEVANCE_PRIORITIES)[number];

export interface GrievanceUserSummary {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface GrievanceHistoryEntry {
  status: GrievanceStatus;
  note: string;
  changedBy: GrievanceUserSummary;
  changedAt: string;
}

export interface Grievance {
  id: string;
  trackingId: string;
  title: string;
  description: string;
  category: GrievanceCategory;
  priority: GrievancePriority;
  status: GrievanceStatus;
  location: string;
  senior: GrievanceUserSummary;
  assignedPersonnel: GrievanceUserSummary | null;
  assignedBy: GrievanceUserSummary | null;
  assignedAt: string | null;
  resolutionSummary: string | null;
  statusHistory: GrievanceHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface GrievanceListData {
  grievances: Grievance[];
  total: number;
}

export interface GrievanceDetailData {
  grievance: Grievance;
}

export interface PersonnelListData {
  personnel: GrievanceUserSummary[];
}
