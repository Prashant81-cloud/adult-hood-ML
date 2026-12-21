import {
  CONSENT_CAPACITY_TYPES,
  CONSENT_CATEGORIES,
  DATA_SUBJECT_REQUEST_STATUSES,
  DATA_SUBJECT_REQUEST_TYPES,
} from "../constants/privacy.js";
import type { GrievanceUserSummary } from "./grievance.js";

export type ConsentCategory = (typeof CONSENT_CATEGORIES)[number];
export type ConsentCapacityType = (typeof CONSENT_CAPACITY_TYPES)[number];
export type DataSubjectRequestType = (typeof DATA_SUBJECT_REQUEST_TYPES)[number];
export type DataSubjectRequestStatus =
  (typeof DATA_SUBJECT_REQUEST_STATUSES)[number];

export interface ConsentPreferenceItem {
  category: ConsentCategory;
  granted: boolean;
  version: string;
  updatedAt: string | null;
  withdrawnAt: string | null;
}

export interface ConsentHistoryItem {
  category: ConsentCategory;
  action: "granted" | "withdrawn";
  version: string;
  recordedBy: GrievanceUserSummary | null;
  capacity: ConsentCapacityType;
  representativeName: string | null;
  representativeRelationship: string | null;
  timestamp: string;
}

export interface UserConsentState {
  explicitlyConfigured: boolean;
  capacity: ConsentCapacityType;
  representativeName: string | null;
  representativeRelationship: string | null;
  representativeAuthorityBasis: string | null;
  preferences: ConsentPreferenceItem[];
  history: ConsentHistoryItem[];
  complianceNote: string;
}

export interface RetentionPolicyDto {
  notificationsDays: number;
  integrationLogsDays: number;
  resolvedGrievancesDays: number;
  closedEmergenciesDays: number;
  auditLogsMinRetentionDays: number;
  safetyReportsMinRetentionDays: number;
  inactiveAccountGraceDays: number;
  updatedAt: string;
}

export interface DataSubjectRequestDto {
  id: string;
  requestCode: string;
  user: GrievanceUserSummary;
  requestType: DataSubjectRequestType;
  status: DataSubjectRequestStatus;
  targetArea: string;
  details: string;
  resolutionNote: string | null;
  legalHoldReason: string | null;
  reviewedBy: GrievanceUserSummary | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PrivacyOverviewData {
  consents: UserConsentState;
  requests: DataSubjectRequestDto[];
  retentionPolicy: RetentionPolicyDto;
}

export interface AdminPrivacyOverviewData {
  retentionPolicy: RetentionPolicyDto;
  requests: DataSubjectRequestDto[];
}

export interface RetentionCleanupResult {
  notificationsRemoved: number;
  integrationLogsRemoved: number;
  auditLogsPreserved: number;
  safetyReportsPreserved: number;
  ranAt: string;
}
