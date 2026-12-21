import {
  WELFARE_APPLICATION_STATUSES,
  WELFARE_DOCUMENT_TYPES,
  WELFARE_SCHEME_CATEGORIES,
} from "../constants/welfare.js";
import type { GrievanceUserSummary } from "./grievance.js";
import type { UserRole } from "./index.js";

export type WelfareSchemeCategory = (typeof WELFARE_SCHEME_CATEGORIES)[number];

export type WelfareApplicationStatus =
  (typeof WELFARE_APPLICATION_STATUSES)[number];

export type WelfareDocumentType = (typeof WELFARE_DOCUMENT_TYPES)[number];

export interface WelfareGeographicAvailability {
  level: "central" | "state";
  state: string;
  districts: string[];
}

export interface WelfareEligibilityCheckItem {
  label: string;
  status: "met" | "unmet" | "unknown";
  detail: string;
}

export interface WelfareEligibilityGuidance {
  consentUsed: boolean;
  indicativeStatus:
    | "may_apply"
    | "age_criteria_unmet"
    | "location_mismatch"
    | "profile_incomplete"
    | "consent_not_granted";
  summary: string;
  checks: WelfareEligibilityCheckItem[];
  disclaimer: string;
}

export interface WelfareScheme {
  id: string;
  schemeCode: string;
  name: string;
  category: WelfareSchemeCategory;
  description: string;
  governmentDepartment: string;
  eligibilityCriteria: string[];
  minimumAge: number | null;
  benefits: string[];
  requiredDocuments: string[];
  applicationProcedure: string[];
  officialUrl: string;
  sourcePortalName: string;
  geographicAvailability: WelfareGeographicAvailability;
  lastVerifiedDate: string;
  isActive: boolean;
  eligibilityGuidance?: WelfareEligibilityGuidance;
  createdAt: string;
  updatedAt: string;
}

export interface WelfareSchemesListData {
  schemes: WelfareScheme[];
  total: number;
  states: string[];
}

export interface WelfareSchemeDetailData {
  scheme: WelfareScheme;
}

export interface WelfareSchemeSummary {
  id: string;
  schemeCode: string;
  name: string;
  category: WelfareSchemeCategory;
  governmentDepartment: string;
  officialUrl: string;
}

export interface WelfareDocumentSummary {
  id: string;
  documentType: WelfareDocumentType;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: GrievanceUserSummary;
  createdAt: string;
}

export interface WelfareInternalNote {
  id: string;
  author: GrievanceUserSummary;
  note: string;
  createdAt: string;
}

export interface WelfareApplicationHistoryEntry {
  status: WelfareApplicationStatus;
  note: string;
  changedBy: GrievanceUserSummary;
  changedByRole: UserRole;
  changedAt: string;
}

export interface WelfareAssistanceRequest {
  id: string;
  requestCode: string;
  scheme: WelfareSchemeSummary;
  senior: GrievanceUserSummary;
  seniorIdentityNumber: string | null;
  status: WelfareApplicationStatus;
  assignedHelper: GrievanceUserSummary | null;
  assignedBy: GrievanceUserSummary | null;
  assignedAt: string | null;
  consentSnapshot: {
    profileSharedWithConsent: boolean;
    state: string | null;
    district: string | null;
    ageYears: number | null;
  };
  applicantNotes: string;
  internalNotes: WelfareInternalNote[];
  documents: WelfareDocumentSummary[];
  history: WelfareApplicationHistoryEntry[];
  submissionDisclaimer: string;
  createdAt: string;
  updatedAt: string;
}

export interface WelfareAdminStatistics {
  totalRequests: number;
  pendingDocumentRequests: number;
  unassignedRequests: number;
  activeRequests: number;
  submittedByUserCount: number;
  completedCount: number;
  activeSchemes: number;
  totalSchemes: number;
  byStatus: Record<WelfareApplicationStatus, number>;
}

export interface WelfareRequestsListData {
  requests: WelfareAssistanceRequest[];
  statistics?: WelfareAdminStatistics;
}

export interface WelfareRequestDetailData {
  request: WelfareAssistanceRequest;
}

export interface WelfareHelperOption {
  id: string;
  name: string;
  email: string;
  role: "personnel" | "volunteer";
}

export interface WelfareHelpersListData {
  helpers: WelfareHelperOption[];
}
