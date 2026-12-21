import mongoose, { type HydratedDocument, type Model, Schema } from "mongoose";
import {
  MEDICINES_TAKEN_OPTIONS,
  WELLNESS_ESCALATION_REASONS,
  WELLNESS_ESCALATION_STATUSES,
  WELLNESS_MOODS,
  WELLNESS_STATES,
} from "@adulthood/shared";
import type {
  IWellnessCheckIn,
  IWellnessEscalation,
  IWellnessReminderConfig,
  WellnessEscalationHistoryRecord,
} from "./wellness.types.js";

export type WellnessCheckInDocument = HydratedDocument<IWellnessCheckIn>;
export type WellnessReminderConfigDocument =
  HydratedDocument<IWellnessReminderConfig>;
export type WellnessEscalationDocument = HydratedDocument<IWellnessEscalation>;

const wellnessCheckInSchema = new Schema<IWellnessCheckIn>(
  {
    senior: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    checkInDate: {
      type: String,
      required: true,
      trim: true,
    },
    mood: {
      type: String,
      enum: WELLNESS_MOODS,
      required: true,
    },
    medicinesTaken: {
      type: String,
      enum: MEDICINES_TAKEN_OPTIONS,
      required: true,
    },
    needsAssistance: {
      type: Boolean,
      required: true,
      default: false,
    },
    wantsContact: {
      type: Boolean,
      required: true,
      default: false,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    wellnessState: {
      type: String,
      enum: WELLNESS_STATES,
      required: true,
      default: "well",
    },
  },
  { timestamps: true }
);

wellnessCheckInSchema.index({ senior: 1, checkInDate: 1 }, { unique: true });

const wellnessReminderConfigSchema = new Schema<IWellnessReminderConfig>(
  {
    senior: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    enabled: {
      type: Boolean,
      required: true,
      default: true,
    },
    reminderTime: {
      type: String,
      required: true,
      default: "09:00",
    },
    timezone: {
      type: String,
      required: true,
      default: "Asia/Kolkata",
    },
    graceHours: {
      type: Number,
      required: true,
      min: 1,
      max: 24,
      default: 2,
    },
    escalationThresholdDays: {
      type: Number,
      required: true,
      min: 1,
      max: 14,
      default: 2,
    },
    consecutiveMissedDays: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    lastCheckInDate: {
      type: String,
      default: null,
    },
    lastEvaluatedDate: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

const escalationHistorySchema = new Schema<WellnessEscalationHistoryRecord>(
  {
    status: {
      type: String,
      enum: WELLNESS_ESCALATION_STATUSES,
      required: true,
    },
    note: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    changedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    changedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false }
);

const wellnessEscalationSchema = new Schema<IWellnessEscalation>(
  {
    alertCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    senior: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    reason: {
      type: String,
      enum: WELLNESS_ESCALATION_REASONS,
      required: true,
    },
    missedDaysCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    missedDates: {
      type: [String],
      required: true,
      default: [],
    },
    status: {
      type: String,
      enum: WELLNESS_ESCALATION_STATUSES,
      required: true,
      default: "open",
      index: true,
    },
    assignedPersonnel: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    assignedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    assignedAt: {
      type: Date,
      default: null,
    },
    resolutionNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
    },
    escalationHistory: {
      type: [escalationHistorySchema],
      required: true,
      default: [],
    },
  },
  { timestamps: true }
);

wellnessEscalationSchema.index({ createdAt: -1 });
wellnessEscalationSchema.index({ senior: 1, status: 1 });

export const WellnessCheckIn: Model<IWellnessCheckIn> =
  (mongoose.models.WellnessCheckIn as Model<IWellnessCheckIn> | undefined) ??
  mongoose.model<IWellnessCheckIn>("WellnessCheckIn", wellnessCheckInSchema);

export const WellnessReminderConfig: Model<IWellnessReminderConfig> =
  (mongoose.models.WellnessReminderConfig as
    | Model<IWellnessReminderConfig>
    | undefined) ??
  mongoose.model<IWellnessReminderConfig>(
    "WellnessReminderConfig",
    wellnessReminderConfigSchema
  );

export const WellnessEscalation: Model<IWellnessEscalation> =
  (mongoose.models.WellnessEscalation as
    | Model<IWellnessEscalation>
    | undefined) ??
  mongoose.model<IWellnessEscalation>(
    "WellnessEscalation",
    wellnessEscalationSchema
  );
