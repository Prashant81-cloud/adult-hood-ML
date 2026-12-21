import mongoose, { type HydratedDocument, type Model, Schema, type Types } from "mongoose";
import {
  SAFETY_REPORT_CATEGORIES,
  SAFETY_REPORT_STATUSES,
  type SafetyReportCategory,
  type SafetyReportStatus,
} from "@adulthood/shared";
import type { PopulatedUserDoc } from "../../utils/mongoose.js";

export interface SafetyReportAuditRecord {
  action: string;
  status: SafetyReportStatus;
  note: string;
  actor: Types.ObjectId | PopulatedUserDoc;
  timestamp: Date;
}

export interface ISafetyReport {
  reportCode: string;
  category: SafetyReportCategory;
  subject: string;
  description: string;
  incidentLocation: string;
  suspectedParty: string;
  confidential: boolean;
  status: SafetyReportStatus;
  senior: Types.ObjectId | PopulatedUserDoc;
  assignedInvestigator: Types.ObjectId | PopulatedUserDoc | null;
  investigationNotes: string | null;
  resolutionSummary: string | null;
  auditHistory: SafetyReportAuditRecord[];
  createdAt: Date;
  updatedAt: Date;
}

export type SafetyReportDocument = HydratedDocument<ISafetyReport>;

const auditHistorySchema = new Schema<SafetyReportAuditRecord>(
  {
    action: { type: String, required: true, trim: true, maxlength: 100 },
    status: { type: String, enum: SAFETY_REPORT_STATUSES, required: true },
    note: { type: String, required: true, trim: true, maxlength: 1000 },
    actor: { type: Schema.Types.ObjectId, ref: "User", required: true },
    timestamp: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

const safetyReportSchema = new Schema<ISafetyReport>(
  {
    reportCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    category: {
      type: String,
      enum: SAFETY_REPORT_CATEGORIES,
      required: true,
      index: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 150,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 6000,
    },
    incidentLocation: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    suspectedParty: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    confidential: {
      type: Boolean,
      required: true,
      default: true,
    },
    status: {
      type: String,
      enum: SAFETY_REPORT_STATUSES,
      required: true,
      default: "submitted",
      index: true,
    },
    senior: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    assignedInvestigator: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    investigationNotes: {
      type: String,
      trim: true,
      maxlength: 6000,
      default: null,
    },
    resolutionSummary: {
      type: String,
      trim: true,
      maxlength: 6000,
      default: null,
    },
    auditHistory: {
      type: [auditHistorySchema],
      required: true,
      default: [],
    },
  },
  { timestamps: true }
);

safetyReportSchema.index({ createdAt: -1 });

export const SafetyReportModel: Model<ISafetyReport> =
  (mongoose.models.SafetyReport as Model<ISafetyReport> | undefined) ??
  mongoose.model<ISafetyReport>("SafetyReport", safetyReportSchema);
