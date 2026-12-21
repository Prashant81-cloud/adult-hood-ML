import {
  IDENTITY_DOCUMENT_REVIEW_STATUSES,
  IDENTITY_DOCUMENT_TYPES,
  IDENTITY_GENDER_OPTIONS,
  IDENTITY_VERIFICATION_STATUSES,
} from "../constants/identity.js";
import type { GrievanceUserSummary } from "./grievance.js";
import type { UserRole } from "./index.js";

export type IdentityVerificationStatus =
  (typeof IDENTITY_VERIFICATION_STATUSES)[number];

export type IdentityDocumentType = (typeof IDENTITY_DOCUMENT_TYPES)[number];

export type IdentityDocumentReviewStatus =
  (typeof IDENTITY_DOCUMENT_REVIEW_STATUSES)[number];

export type IdentityGenderOption = (typeof IDENTITY_GENDER_OPTIONS)[number];

export interface IdentityAddress {
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
}

export interface IdentityContactInfo {
  phone: string;
  alternatePhone: string | null;
  email: string | null;
}

export interface IdentityEmergencyContact {
  name: string;
  relationship: string;
  phone: string;
}

export interface IdentityVerificationHistoryEntry {
  status: IdentityVerificationStatus;
  changedBy: GrievanceUserSummary | null;
  changedByRole: UserRole;
  reason: string | null;
  note: string | null;
  timestamp: string;
}

export interface IdentityDocumentSummary {
  id: string;
  documentType: IdentityDocumentType;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  reviewStatus: IdentityDocumentReviewStatus;
  reviewNote: string | null;
  createdAt: string;
}

export interface SeniorIdentityRecord {
  id: string;
  identityNumber: string;
  senior: GrievanceUserSummary;
  fullName: string;
  photoDataUrl: string | null;
  dateOfBirth: string | null;
  gender: IdentityGenderOption | null;
  address: IdentityAddress | null;
  contactInfo: IdentityContactInfo;
  emergencyContact: IdentityEmergencyContact | null;
  verificationStatus: IdentityVerificationStatus;
  verificationDisclaimer: string;
  verifiedBy: GrievanceUserSummary | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  reviewNotes: string | null;
  verificationHistory: IdentityVerificationHistoryEntry[];
  documents: IdentityDocumentSummary[];
  qrTokenActive: boolean;
  qrVerificationPath: string | null;
  qrCodeDataUrl: string | null;
  qrTokenIssuedAt: string | null;
  qrTokenRevokedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SeniorIdentityResponseData {
  identity: SeniorIdentityRecord;
}

export interface AdminIdentitySummaryCounts {
  total: number;
  unverified: number;
  pending: number;
  verified: number;
  rejected: number;
}

export interface AdminIdentitiesListData {
  identities: SeniorIdentityRecord[];
  summary: AdminIdentitySummaryCounts;
}

export interface PublicQrVerificationData {
  identityNumber: string;
  fullName: string;
  verificationStatus: IdentityVerificationStatus;
  verifiedAt: string | null;
  isPlatformVerified: boolean;
  verificationDisclaimer: string;
  lastUpdatedAt: string;
}
