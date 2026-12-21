import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import {
  HEALTHCARE_PROVIDER_APPROVAL_STATUSES,
  HEALTHCARE_PROVIDER_TYPES,
  HEALTHCARE_PROVIDER_VERIFICATION_STATUSES,
  HEALTHCARE_REQUEST_KINDS,
  HEALTHCARE_REQUEST_STATUSES,
  IDENTITY_ALLOWED_DOCUMENT_MIME_TYPES,
  MEDICINE_PRESCRIPTION_STATES,
  USER_ROLES,
  type HealthcareProviderApprovalStatus,
  type HealthcareProviderType,
  type HealthcareProviderVerificationStatus,
  type HealthcareRequestKind,
  type HealthcareRequestStatus,
  type MedicinePrescriptionState,
  type UserRole,
} from "@adulthood/shared";

export interface IHealthcareProvider {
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
  approvalStatus: HealthcareProviderApprovalStatus;
  verificationStatus: HealthcareProviderVerificationStatus;
  verifiedBy: Types.ObjectId | null;
  verifiedAt: Date | null;
  verificationNote: string | null;
  isActive: boolean;
  createdBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export type HealthcareProviderDocument = HydratedDocument<IHealthcareProvider>;

const healthcareProviderSchema = new Schema<IHealthcareProvider>(
  {
    providerCode: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    providerType: {
      type: String,
      enum: HEALTHCARE_PROVIDER_TYPES,
      required: true,
      index: true,
    },
    specialty: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    servicesOffered: {
      type: [String],
      required: true,
      default: [],
    },
    address: {
      line1: { type: String, required: true, trim: true, maxlength: 160 },
      city: { type: String, required: true, trim: true, maxlength: 80 },
      state: { type: String, required: true, trim: true, maxlength: 80 },
      postalCode: { type: String, required: true, trim: true, maxlength: 20 },
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    operatingHours: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "09:00 - 18:00",
    },
    coordinates: {
      type: {
        lat: { type: Number, required: true },
        lng: { type: Number, required: true },
      },
      default: null,
      _id: false,
    },
    approvalStatus: {
      type: String,
      enum: HEALTHCARE_PROVIDER_APPROVAL_STATUSES,
      required: true,
      default: "pending",
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: HEALTHCARE_PROVIDER_VERIFICATION_STATUSES,
      required: true,
      default: "unverified",
      index: true,
    },
    verifiedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    verificationNote: {
      type: String,
      default: null,
      maxlength: 400,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

healthcareProviderSchema.index({ "address.city": 1, approvalStatus: 1 });

export const HealthcareProviderModel = model<IHealthcareProvider>(
  "HealthcareProvider",
  healthcareProviderSchema
);

export interface IHealthcareHistoryItem {
  status: HealthcareRequestStatus;
  note: string;
  changedBy: Types.ObjectId;
  changedByRole: UserRole;
  changedAt: Date;
}

export interface IHealthcareAssistanceRequest {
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
  status: HealthcareRequestStatus;
  senior: Types.ObjectId;
  preferredProvider: Types.ObjectId | null;
  assignedProvider: Types.ObjectId | null;
  assignedCoordinator: Types.ObjectId | null;
  partnerIntegrationNote: string | null;
  history: IHealthcareHistoryItem[];
  createdAt: Date;
  updatedAt: Date;
}

export type HealthcareRequestDocument =
  HydratedDocument<IHealthcareAssistanceRequest>;

const healthcareHistorySchema = new Schema<IHealthcareHistoryItem>(
  {
    status: {
      type: String,
      enum: HEALTHCARE_REQUEST_STATUSES,
      required: true,
    },
    note: { type: String, required: true, trim: true, maxlength: 500 },
    changedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    changedByRole: { type: String, enum: USER_ROLES, required: true },
    changedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

const healthcareRequestSchema = new Schema<IHealthcareAssistanceRequest>(
  {
    requestCode: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      index: true,
    },
    requestKind: {
      type: String,
      enum: HEALTHCARE_REQUEST_KINDS,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    preferredDateTime: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "",
    },
    deliveryOrVisitAddress: {
      type: String,
      required: true,
      trim: true,
      maxlength: 240,
    },
    contactPhone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    medicineDetails: {
      type: {
        medicineNames: { type: [String], default: [] },
        dosageNotes: { type: String, default: "", maxlength: 600 },
        requiresPrescription: { type: Boolean, default: true },
        prescriptionState: {
          type: String,
          enum: MEDICINE_PRESCRIPTION_STATES,
          default: "pending_manual_review",
        },
      },
      default: null,
      _id: false,
    },
    status: {
      type: String,
      enum: HEALTHCARE_REQUEST_STATUSES,
      required: true,
      default: "requested",
      index: true,
    },
    senior: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    preferredProvider: {
      type: Schema.Types.ObjectId,
      ref: "HealthcareProvider",
      default: null,
    },
    assignedProvider: {
      type: Schema.Types.ObjectId,
      ref: "HealthcareProvider",
      default: null,
    },
    assignedCoordinator: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    partnerIntegrationNote: {
      type: String,
      default: null,
      maxlength: 500,
    },
    history: {
      type: [healthcareHistorySchema],
      default: [],
    },
  },
  { timestamps: true }
);

healthcareRequestSchema.index({ senior: 1, createdAt: -1 });
healthcareRequestSchema.index({ assignedCoordinator: 1, status: 1 });

export const HealthcareRequestModel = model<IHealthcareAssistanceRequest>(
  "HealthcareRequest",
  healthcareRequestSchema
);

export interface IPrescriptionDocument {
  request: Types.ObjectId;
  senior: Types.ObjectId;
  uploadedBy: Types.ObjectId;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  contentBase64: string;
  createdAt: Date;
  updatedAt: Date;
}

export type PrescriptionDocumentRecord = HydratedDocument<IPrescriptionDocument>;

const prescriptionDocumentSchema = new Schema<IPrescriptionDocument>(
  {
    request: {
      type: Schema.Types.ObjectId,
      ref: "HealthcareRequest",
      required: true,
      index: true,
    },
    senior: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    mimeType: {
      type: String,
      enum: IDENTITY_ALLOWED_DOCUMENT_MIME_TYPES,
      required: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    sha256: {
      type: String,
      required: true,
    },
    contentBase64: {
      type: String,
      required: true,
      select: false,
    },
  },
  { timestamps: true }
);

export const PrescriptionDocumentModel = model<IPrescriptionDocument>(
  "PrescriptionDocument",
  prescriptionDocumentSchema
);
