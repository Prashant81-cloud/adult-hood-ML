import {
  MEDICINES_TAKEN_OPTIONS,
  WELLNESS_ESCALATION_REASONS,
  WELLNESS_ESCALATION_STATUSES,
  WELLNESS_MOODS,
  WELLNESS_STATES,
} from "../constants/wellness.js";
import type { GrievanceUserSummary } from "./grievance.js";

export type WellnessMood = (typeof WELLNESS_MOODS)[number];
export type MedicinesTakenOption = (typeof MEDICINES_TAKEN_OPTIONS)[number];
export type WellnessState = (typeof WELLNESS_STATES)[number];
export type WellnessEscalationReason =
  (typeof WELLNESS_ESCALATION_REASONS)[number];
export type WellnessEscalationStatus =
  (typeof WELLNESS_ESCALATION_STATUSES)[number];

export interface WellnessCheckIn {
  id: string;
  senior: GrievanceUserSummary;
  checkInDate: string;
  mood: WellnessMood;
  medicinesTaken: MedicinesTakenOption;
  needsAssistance: boolean;
  wantsContact: boolean;
  notes: string;
  wellnessState: WellnessState;
  createdAt: string;
  updatedAt: string;
}

export interface WellnessReminderConfig {
  id: string;
  seniorId: string;
  enabled: boolean;
  reminderTime: string;
  timezone: string;
  graceHours: number;
  escalationThresholdDays: number;
  consecutiveMissedDays: number;
  lastCheckInDate: string | null;
  lastEvaluatedDate: string | null;
  updatedAt: string;
}

export interface WellnessEscalationHistoryEntry {
  status: WellnessEscalationStatus;
  note: string;
  changedBy: GrievanceUserSummary;
  changedAt: string;
}

export interface WellnessEscalation {
  id: string;
  alertCode: string;
  senior: GrievanceUserSummary;
  reason: WellnessEscalationReason;
  missedDaysCount: number;
  missedDates: string[];
  status: WellnessEscalationStatus;
  assignedPersonnel: GrievanceUserSummary | null;
  assignedBy: GrievanceUserSummary | null;
  assignedAt: string | null;
  resolutionNote: string | null;
  escalationHistory: WellnessEscalationHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface SeniorWellnessSummary {
  todayDate: string;
  checkedInToday: boolean;
  todayCheckIn: WellnessCheckIn | null;
  streakDays: number;
  consecutiveMissedDays: number;
  overallStatus: "checked_in" | "pending" | "missed" | "escalated" | "attention_needed";
  reminderConfig: WellnessReminderConfig;
  history: WellnessCheckIn[];
  activeEscalation: WellnessEscalation | null;
}

export interface AdminSeniorWellnessOverview {
  senior: GrievanceUserSummary;
  checkedInToday: boolean;
  latestCheckIn: WellnessCheckIn | null;
  consecutiveMissedDays: number;
  overallStatus: "checked_in" | "pending" | "missed" | "escalated" | "attention_needed";
  reminderConfig: WellnessReminderConfig;
  activeEscalationId: string | null;
}

export interface AdminWellnessMonitoringData {
  referenceDate: string;
  seniors: AdminSeniorWellnessOverview[];
  escalations: WellnessEscalation[];
  summary: {
    totalSeniors: number;
    checkedInToday: number;
    attentionNeeded: number;
    missedOrEscalated: number;
    openEscalations: number;
  };
}

export interface WellnessEvaluationResultData {
  referenceDate: string;
  evaluatedSeniors: number;
  missedDetected: number;
  escalationsTriggeredOrUpdated: WellnessEscalation[];
}

export interface WellnessSocketNotification {
  title: string;
  message: string;
  escalationId: string;
  alertCode: string;
  status: WellnessEscalationStatus;
  createdAt: string;
}
