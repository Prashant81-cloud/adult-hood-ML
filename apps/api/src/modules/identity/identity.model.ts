import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import {
  IDENTITY_ALLOWED_DOCUMENT_MIME_TYPES,
  IDENTITY_DOCUMENT_REVIEW_STATUSES,
  IDENTITY_DOCUMENT_TYPES,
  IDENTITY_GENDER_OPTIONS,
  IDENTITY_VERIFICATION_STATUSES,
  USER_ROLES,
  type IdentityAddress,
  type IdentityContactInfo,
  type IdentityDocumentReviewStatus,
  type IdentityDocumentType,
  type IdentityEmergencyContact,
  type IdentityGenderOption,
  type IdentityVerificationStatus,
  type UserRole,
} from "@adulthood/shared";

export interface IVerificationHistoryItem {
  status: IdentityVerificationStatus;
  changedBy: Types.ObjectId | null;
  changedByRole: UserRole;
  reason?: string | null;
  note?: string | null;
  timestamp: Date;
}

export interface ISeniorIdentity {
  identityNumber: string;
  senior: Types.ObjectId;
  fullName: string;
  photoDataUrl: string | null;
  dateOfBirth: string | null;
  gender: IdentityGenderOption | null;
  address: IdentityAddress | null;
  contactInfo: IdentityContactInfo;
  emergencyContact: IdentityEmergencyContact | null;
  verificationStatus: IdentityVerificationStatus;
  verifiedBy: Types.ObjectId | null;
  verifiedAt: Date | null;
  rejectionReason: string | null;
  reviewNotes: string | null;
  verificationHistory: IVerificationHistoryItem[];
  qrTokenHash?: string;
  qrTokenEncrypted?: string;
  qrTokenIssuedAt: Date | null;
  qrTokenRevokedAt: Date | null;
  sensitiveProfileEncrypted?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type SeniorIdentityDocument = HydratedDocument<ISeniorIdentity>;

const verificationHistorySchema = new Schema<IVerificationHistoryItem>(
  {
    status: {
      type: String,
      enum: IDENTITY_VERIFICATION_STATUSES,
      required: true,
    },
    changedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    changedByRole: {
      type: String,
      enum: USER_ROLES,
      required: true,
    },
    reason: {
      type: String,
      default: null,
    },
    note: {
      type: String,
      default: null,
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false }
);

const seniorIdentitySchema = new Schema<ISeniorIdentity>(
  {
    identityNumber: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      index: true,
    },
    senior: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    photoDataUrl: {
      type: String,
      default: null,
    },
    dateOfBirth: {
      type: String,
      default: null,
    },
    gender: {
      type: String,
      enum: IDENTITY_GENDER_OPTIONS,
      default: null,
    },
    address: {
      type: {
        line1: { type: String, trim: true, maxlength: 160, default: "" },
        line2: { type: String, trim: true, maxlength: 120, default: null },
        city: { type: String, trim: true, maxlength: 80, default: "" },
        state: { type: String, trim: true, maxlength: 80, default: "" },
        postalCode: { type: String, trim: true, maxlength: 20, default: "" },
      },
      default: null,
      _id: false,
    },
    contactInfo: {
      phone: { type: String, trim: true, maxlength: 30, default: "" },
      alternatePhone: {
        type: String,
        trim: true,
        maxlength: 30,
        default: null,
      },
      email: { type: String, trim: true, maxlength: 120, default: null },
    },
    emergencyContact: {
      type: {
        name: { type: String, required: true, trim: true, maxlength: 100 },
        relationship: {
          type: String,
          required: true,
          trim: true,
          maxlength: 60,
        },
        phone: { type: String, required: true, trim: true, maxlength: 30 },
      },
      default: null,
      _id: false,
    },
    verificationStatus: {
      type: String,
      enum: IDENTITY_VERIFICATION_STATUSES,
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
    rejectionReason: {
      type: String,
      default: null,
      maxlength: 500,
    },
    reviewNotes: {
      type: String,
      default: null,
      maxlength: 600,
    },
    verificationHistory: {
      type: [verificationHistorySchema],
      default: [],
    },
    qrTokenHash: {
      type: String,
      select: false,
    },
    qrTokenEncrypted: {
      type: String,
      select: false,
    },
    qrTokenIssuedAt: {
      type: Date,
      default: null,
    },
    qrTokenRevokedAt: {
      type: Date,
      default: null,
    },
    sensitiveProfileEncrypted: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

seniorIdentitySchema.index(
  { qrTokenHash: 1 },
  {
    unique: true,
    partialFilterExpression: { qrTokenHash: { $type: "string" } },
  }
);
seniorIdentitySchema.index({ verificationStatus: 1, updatedAt: -1 });

export const SeniorIdentityModel = model<ISeniorIdentity>(
  "SeniorIdentity",
  seniorIdentitySchema
);

export interface IIdentityDocument {
  identity: Types.ObjectId;
  senior: Types.ObjectId;
  documentType: IdentityDocumentType;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  contentBase64: string;
  reviewStatus: IdentityDocumentReviewStatus;
  reviewNote: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type IdentityDocumentRecord = HydratedDocument<IIdentityDocument>;

const identityDocumentSchema = new Schema<IIdentityDocument>(
  {
    identity: {
      type: Schema.Types.ObjectId,
      ref: "SeniorIdentity",
      required: true,
      index: true,
    },
    senior: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    documentType: {
      type: String,
      enum: IDENTITY_DOCUMENT_TYPES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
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
    reviewStatus: {
      type: String,
      enum: IDENTITY_DOCUMENT_REVIEW_STATUSES,
      required: true,
      default: "pending",
    },
    reviewNote: {
      type: String,
      default: null,
      maxlength: 300,
    },
  },
  {
    timestamps: true,
  }
);

identityDocumentSchema.index({ identity: 1, createdAt: -1 });

export const IdentityDocumentModel = model<IIdentityDocument>(
  "IdentityDocument",
  identityDocumentSchema
);
