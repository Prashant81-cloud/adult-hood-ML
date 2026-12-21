import type {
  EmergencyLocation,
  EmergencyStatus,
  EmergencyType,
  UserRole,
} from "@adulthood/shared";
import type { Types } from "mongoose";

export interface PopulatedEmergencyUserRef {
  _id: Types.ObjectId;
  name: string;
  email: string;
  role: UserRole;
}

export interface EmergencyStatusHistoryRecord {
  status: EmergencyStatus;
  note: string;
  changedBy: Types.ObjectId | PopulatedEmergencyUserRef;
  changedAt: Date;
}

export interface IEmergency {
  alertCode: string;
  emergencyType: EmergencyType;
  description: string;
  status: EmergencyStatus;
  location: EmergencyLocation;
  locationEncrypted?: string | null;
  senior: Types.ObjectId | PopulatedEmergencyUserRef;
  assignedPersonnel: Types.ObjectId | PopulatedEmergencyUserRef | null;
  assignedBy: Types.ObjectId | PopulatedEmergencyUserRef | null;
  assignedAt: Date | null;
  resolutionNote: string | null;
  statusHistory: EmergencyStatusHistoryRecord[];
  createdAt: Date;
  updatedAt: Date;
}
