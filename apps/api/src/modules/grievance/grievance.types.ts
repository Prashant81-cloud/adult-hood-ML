import type {
  GrievanceCategory,
  GrievancePriority,
  GrievanceStatus,
  UserRole,
} from "@adulthood/shared";
import type { Types } from "mongoose";

export interface PopulatedUserRef {
  _id: Types.ObjectId;
  name: string;
  email: string;
  role: UserRole;
}

export interface GrievanceStatusHistoryRecord {
  status: GrievanceStatus;
  note: string;
  changedBy: Types.ObjectId | PopulatedUserRef;
  changedAt: Date;
}

export interface IGrievance {
  trackingId: string;
  title: string;
  description: string;
  category: GrievanceCategory;
  priority: GrievancePriority;
  status: GrievanceStatus;
  location: string;
  senior: Types.ObjectId | PopulatedUserRef;
  assignedPersonnel: Types.ObjectId | PopulatedUserRef | null;
  assignedBy: Types.ObjectId | PopulatedUserRef | null;
  assignedAt: Date | null;
  resolutionSummary: string | null;
  statusHistory: GrievanceStatusHistoryRecord[];
  createdAt: Date;
  updatedAt: Date;
}
