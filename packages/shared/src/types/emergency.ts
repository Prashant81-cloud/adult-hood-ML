import {
  EMERGENCY_STATUSES,
  EMERGENCY_TYPES,
} from "../constants/emergency.js";
import type { GrievanceUserSummary } from "./grievance.js";

export type EmergencyStatus = (typeof EMERGENCY_STATUSES)[number];
export type EmergencyType = (typeof EMERGENCY_TYPES)[number];

export type EmergencyLocationSource = "gps" | "manual" | "unavailable";
export type LocationPermissionState =
  | "granted"
  | "denied"
  | "prompt"
  | "unsupported"
  | "unavailable";

export interface EmergencyLocation {
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  addressLabel: string;
  locationSource: EmergencyLocationSource;
  permissionState: LocationPermissionState;
}

export interface EmergencyHistoryEntry {
  status: EmergencyStatus;
  note: string;
  changedBy: GrievanceUserSummary;
  changedAt: string;
}

export interface Emergency {
  id: string;
  alertCode: string;
  emergencyType: EmergencyType;
  description: string;
  status: EmergencyStatus;
  location: EmergencyLocation;
  senior: GrievanceUserSummary;
  assignedPersonnel: GrievanceUserSummary | null;
  assignedBy: GrievanceUserSummary | null;
  assignedAt: string | null;
  resolutionNote: string | null;
  statusHistory: EmergencyHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface EmergencyListData {
  emergencies: Emergency[];
  total: number;
}

export interface EmergencyDetailData {
  emergency: Emergency;
}

export interface EmergencySocketNotification {
  title: string;
  message: string;
  emergencyId: string;
  alertCode: string;
  status: EmergencyStatus;
  createdAt: string;
}
