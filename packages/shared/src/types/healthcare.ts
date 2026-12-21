import {
  HEALTHCARE_PROVIDER_APPROVAL_STATUSES,
  HEALTHCARE_PROVIDER_TYPES,
  HEALTHCARE_PROVIDER_VERIFICATION_STATUSES,
  HEALTHCARE_REQUEST_KINDS,
  HEALTHCARE_REQUEST_STATUSES,
  MEDICINE_PRESCRIPTION_STATES,
} from "../constants/healthcare.js";
import type { GrievanceUserSummary } from "./grievance.js";
import type { UserRole } from "./index.js";

export type HealthcareProviderType =
  (typeof HEALTHCARE_PROVIDER_TYPES)[number];
export type HealthcareProviderApprovalStatus =
  (typeof HEALTHCARE_PROVIDER_APPROVAL_STATUSES)[number];
export type HealthcareProviderVerificationStatus =
  (typeof HEALTHCARE_PROVIDER_VERIFICATION_STATUSES)[number];
export type HealthcareRequestKind = (typeof HEALTHCARE_REQUEST_KINDS)[number];
export type HealthcareRequestStatus =
  (typeof HEALTHCARE_REQUEST_STATUSES)[number];
export type MedicinePrescriptionState =
  (typeof MEDICINE_PRESCRIPTION_STATES)[number];

export interface HealthcareProvider {
  id: string;
  providerCode: string;
  name: string;
  providerType: HealthcareProviderType;
  specialty: string;
  servicesOffered: string[];
  address: {
    line1: string;
    city: string;
    state: string;
    postalCode: string;
  };
  phone: string;
  operatingHours: string;
  coordinates: {
    lat: number;
    lng: number;
  } | null;
  distanceKm: number | null;
  approvalStatus: HealthcareProviderApprovalStatus;
  verificationStatus: HealthcareProviderVerificationStatus;
  verifiedBy: GrievanceUserSummary | null;
  verifiedAt: string | null;
  verificationNote: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HealthcareProvidersListData {
  providers: HealthcareProvider[];
  total: number;
}

export interface HealthcareProviderDetailData {
  provider: HealthcareProvider;
}

export interface PrescriptionDocumentSummary {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: GrievanceUserSummary;
  createdAt: string;
}

export interface HealthcareHistoryEntry {
  status: HealthcareRequestStatus;
  note: string;
  changedBy: GrievanceUserSummary;
  changedByRole: UserRole;
  changedAt: string;
}

export interface HealthcareAssistanceRequest {
  id: string;
  requestCode: string;
  requestKind: HealthcareRequestKind;
  title: string;
  description: string;
  preferredDateTime: string;
  deliveryOrVisitAddress: string;
  contactPhone: string;
  medicineDetails: {
    medicineNames: string[];
    dosageNotes: string;
    requiresPrescription: boolean;
    prescriptionState: MedicinePrescriptionState;
  } | null;
  prescriptions: PrescriptionDocumentSummary[];
  status: HealthcareRequestStatus;
  senior: GrievanceUserSummary;
  preferredProvider: {
    id: string;
    providerCode: string;
    name: string;
    providerType: HealthcareProviderType;
    verificationStatus: HealthcareProviderVerificationStatus;
  } | null;
  assignedProvider: {
    id: string;
    providerCode: string;
    name: string;
    providerType: HealthcareProviderType;
    verificationStatus: HealthcareProviderVerificationStatus;
  } | null;
  assignedCoordinator: GrievanceUserSummary | null;
  partnerIntegrationNote: string | null;
  disclaimer: string;
  history: HealthcareHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface HealthcareRequestsListData {
  requests: HealthcareAssistanceRequest[];
}

export interface HealthcareRequestDetailData {
  request: HealthcareAssistanceRequest;
}
