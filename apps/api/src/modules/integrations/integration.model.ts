import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import {
  INTEGRATION_AUTH_TYPES,
  INTEGRATION_CATEGORIES,
  INTEGRATION_CONNECTION_STATUSES,
  INTEGRATION_LOG_STATUSES,
  INTEGRATION_MODES,
  type IntegrationAuthType,
  type IntegrationCategory,
  type IntegrationConnectionStatus,
  type IntegrationLogStatus,
  type IntegrationMode,
} from "@adulthood/shared";

export interface IIntegrationConfig {
  integrationKey: string;
  name: string;
  category: IntegrationCategory;
  description: string;
  mode: IntegrationMode;
  baseUrl: string | null;
  authType: IntegrationAuthType;
  authHeaderName: string | null;
  authCredentialEncrypted: string | null;
  retryPolicy: {
    maxRetries: number;
    backoffMs: number;
    timeoutMs: number;
  };
  connectionStatus: IntegrationConnectionStatus;
  lastCheckedAt: Date | null;
  lastErrorMessage: string | null;
  isEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type IntegrationConfigDocument = HydratedDocument<IIntegrationConfig>;

const integrationConfigSchema = new Schema<IIntegrationConfig>(
  {
    integrationKey: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    category: {
      type: String,
      enum: INTEGRATION_CATEGORIES,
      required: true,
      index: true,
    },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    mode: {
      type: String,
      enum: INTEGRATION_MODES,
      required: true,
      default: "demo_fallback",
    },
    baseUrl: { type: String, default: null, trim: true },
    authType: {
      type: String,
      enum: INTEGRATION_AUTH_TYPES,
      required: true,
      default: "none",
    },
    authHeaderName: { type: String, default: null, trim: true, maxlength: 80 },
    authCredentialEncrypted: { type: String, default: null, select: false },
    retryPolicy: {
      maxRetries: { type: Number, default: 2, min: 0, max: 5 },
      backoffMs: { type: Number, default: 300, min: 50, max: 10000 },
      timeoutMs: { type: Number, default: 5000, min: 500, max: 30000 },
    },
    connectionStatus: {
      type: String,
      enum: INTEGRATION_CONNECTION_STATUSES,
      required: true,
      default: "demo_mode",
    },
    lastCheckedAt: { type: Date, default: null },
    lastErrorMessage: { type: String, default: null, maxlength: 500 },
    isEnabled: { type: Boolean, required: true, default: true },
  },
  { timestamps: true }
);

export const IntegrationConfigModel = model<IIntegrationConfig>(
  "IntegrationConfig",
  integrationConfigSchema
);

export interface IIntegrationLog {
  integration: Types.ObjectId;
  integrationKey: string;
  category: IntegrationCategory;
  action: string;
  modeUsed: IntegrationMode;
  status: IntegrationLogStatus;
  attemptCount: number;
  httpStatus: number | null;
  durationMs: number;
  responseSummary: string;
  errorMessage: string | null;
  triggeredBy: Types.ObjectId | null;
  createdAt: Date;
}

export type IntegrationLogDocument = HydratedDocument<IIntegrationLog>;

const integrationLogSchema = new Schema<IIntegrationLog>(
  {
    integration: {
      type: Schema.Types.ObjectId,
      ref: "IntegrationConfig",
      required: true,
      index: true,
    },
    integrationKey: { type: String, required: true, index: true },
    category: {
      type: String,
      enum: INTEGRATION_CATEGORIES,
      required: true,
    },
    action: { type: String, required: true, trim: true, maxlength: 80 },
    modeUsed: { type: String, enum: INTEGRATION_MODES, required: true },
    status: {
      type: String,
      enum: INTEGRATION_LOG_STATUSES,
      required: true,
    },
    attemptCount: { type: Number, required: true, min: 1 },
    httpStatus: { type: Number, default: null },
    durationMs: { type: Number, required: true, min: 0 },
    responseSummary: { type: String, required: true, maxlength: 500 },
    errorMessage: { type: String, default: null, maxlength: 500 },
    triggeredBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

integrationLogSchema.index({ createdAt: -1 });

export const IntegrationLogModel = model<IIntegrationLog>(
  "IntegrationLog",
  integrationLogSchema
);
