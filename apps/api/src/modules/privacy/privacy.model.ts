import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import {
  CONSENT_CAPACITY_TYPES,
  CONSENT_CATEGORIES,
  CONSENT_VERSION,
  DATA_SUBJECT_REQUEST_STATUSES,
  DATA_SUBJECT_REQUEST_TYPES,
  type ConsentCapacityType,
  type ConsentCategory,
  type DataSubjectRequestStatus,
  type DataSubjectRequestType,
} from "@adulthood/shared";

export interface IConsentPreference {
  category: ConsentCategory;
  granted: boolean;
  version: string;
  updatedAt: Date | null;
  withdrawnAt: Date | null;
}

export interface IConsentHistoryEntry {
  category: ConsentCategory;
  action: "granted" | "withdrawn";
  version: string;
  recordedBy: Types.ObjectId;
  capacity: ConsentCapacityType;
  representativeName: string | null;
  representativeRelationship: string | null;
  timestamp: Date;
}

export interface IUserConsentRecord {
  user: Types.ObjectId;
  explicitlyConfigured: boolean;
  capacity: ConsentCapacityType;
  representativeName: string | null;
  representativeRelationship: string | null;
  representativeAuthorityBasis: string | null;
  preferences: IConsentPreference[];
  history: IConsentHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

export type UserConsentRecordDocument = HydratedDocument<IUserConsentRecord>;

const consentPreferenceSchema = new Schema<IConsentPreference>(
  {
    category: { type: String, enum: CONSENT_CATEGORIES, required: true },
    granted: { type: Boolean, required: true, default: false },
    version: { type: String, required: true, default: CONSENT_VERSION },
    updatedAt: { type: Date, default: null },
    withdrawnAt: { type: Date, default: null },
  },
  { _id: false }
);

const consentHistorySchema = new Schema<IConsentHistoryEntry>(
  {
    category: { type: String, enum: CONSENT_CATEGORIES, required: true },
    action: { type: String, enum: ["granted", "withdrawn"], required: true },
    version: { type: String, required: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    capacity: { type: String, enum: CONSENT_CAPACITY_TYPES, required: true },
    representativeName: { type: String, default: null },
    representativeRelationship: { type: String, default: null },
    timestamp: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

const userConsentRecordSchema = new Schema<IUserConsentRecord>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    explicitlyConfigured: { type: Boolean, required: true, default: false },
    capacity: {
      type: String,
      enum: CONSENT_CAPACITY_TYPES,
      required: true,
      default: "self",
    },
    representativeName: { type: String, default: null, maxlength: 120 },
    representativeRelationship: { type: String, default: null, maxlength: 80 },
    representativeAuthorityBasis: {
      type: String,
      default: null,
      maxlength: 200,
    },
    preferences: { type: [consentPreferenceSchema], default: [] },
    history: { type: [consentHistorySchema], default: [] },
  },
  { timestamps: true }
);

export const UserConsentRecordModel = model<IUserConsentRecord>(
  "UserConsentRecord",
  userConsentRecordSchema
);

export interface IRetentionPolicy {
  policyKey: string;
  notificationsDays: number;
  integrationLogsDays: number;
  resolvedGrievancesDays: number;
  closedEmergenciesDays: number;
  auditLogsMinRetentionDays: number;
  safetyReportsMinRetentionDays: number;
  inactiveAccountGraceDays: number;
  createdAt: Date;
  updatedAt: Date;
}

export type RetentionPolicyDocument = HydratedDocument<IRetentionPolicy>;

const retentionPolicySchema = new Schema<IRetentionPolicy>(
  {
    policyKey: {
      type: String,
      required: true,
      unique: true,
      default: "global_default",
    },
    notificationsDays: { type: Number, required: true, default: 90 },
    integrationLogsDays: { type: Number, required: true, default: 180 },
    resolvedGrievancesDays: { type: Number, required: true, default: 1095 },
    closedEmergenciesDays: { type: Number, required: true, default: 1095 },
    auditLogsMinRetentionDays: { type: Number, required: true, default: 2555 },
    safetyReportsMinRetentionDays: {
      type: Number,
      required: true,
      default: 2555,
    },
    inactiveAccountGraceDays: { type: Number, required: true, default: 365 },
  },
  { timestamps: true }
);

export const RetentionPolicyModel = model<IRetentionPolicy>(
  "RetentionPolicy",
  retentionPolicySchema
);

export interface IDataSubjectRequest {
  requestCode: string;
  user: Types.ObjectId;
  requestType: DataSubjectRequestType;
  status: DataSubjectRequestStatus;
  targetArea: string;
  details: string;
  resolutionNote: string | null;
  legalHoldReason: string | null;
  reviewedBy: Types.ObjectId | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type DataSubjectRequestDocument = HydratedDocument<IDataSubjectRequest>;

const dataSubjectRequestSchema = new Schema<IDataSubjectRequest>(
  {
    requestCode: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      index: true,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    requestType: {
      type: String,
      enum: DATA_SUBJECT_REQUEST_TYPES,
      required: true,
    },
    status: {
      type: String,
      enum: DATA_SUBJECT_REQUEST_STATUSES,
      required: true,
      default: "submitted",
      index: true,
    },
    targetArea: { type: String, required: true, trim: true, maxlength: 100 },
    details: { type: String, required: true, trim: true, maxlength: 1500 },
    resolutionNote: { type: String, default: null, maxlength: 800 },
    legalHoldReason: { type: String, default: null, maxlength: 500 },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const DataSubjectRequestModel = model<IDataSubjectRequest>(
  "DataSubjectRequest",
  dataSubjectRequestSchema
);
