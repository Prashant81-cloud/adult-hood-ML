import type {
  MedicinesTakenOption,
  UserRole,
  WellnessEscalationReason,
  WellnessEscalationStatus,
  WellnessMood,
  WellnessState,
} from "@adulthood/shared";
import type { Types } from "mongoose";

export interface PopulatedWellnessUserRef {
  _id: Types.ObjectId;
  name: string;
  email: string;
  role: UserRole;
}

export interface IWellnessCheckIn {
  senior: Types.ObjectId | PopulatedWellnessUserRef;
  checkInDate: string;
  mood: WellnessMood;
  medicinesTaken: MedicinesTakenOption;
  needsAssistance: boolean;
  wantsContact: boolean;
  notes: string;
  wellnessState: WellnessState;
  createdAt: Date;
  updatedAt: Date;
}

export interface IWellnessReminderConfig {
  senior: Types.ObjectId;
  enabled: boolean;
  reminderTime: string;
  timezone: string;
  graceHours: number;
  escalationThresholdDays: number;
  consecutiveMissedDays: number;
  lastCheckInDate: string | null;
  lastEvaluatedDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface WellnessEscalationHistoryRecord {
  status: WellnessEscalationStatus;
  note: string;
  changedBy: Types.ObjectId | PopulatedWellnessUserRef;
  changedAt: Date;
}

export interface IWellnessEscalation {
  alertCode: string;
  senior: Types.ObjectId | PopulatedWellnessUserRef;
  reason: WellnessEscalationReason;
  missedDaysCount: number;
  missedDates: string[];
  status: WellnessEscalationStatus;
  assignedPersonnel: Types.ObjectId | PopulatedWellnessUserRef | null;
  assignedBy: Types.ObjectId | PopulatedWellnessUserRef | null;
  assignedAt: Date | null;
  resolutionNote: string | null;
  escalationHistory: WellnessEscalationHistoryRecord[];
  createdAt: Date;
  updatedAt: Date;
}
