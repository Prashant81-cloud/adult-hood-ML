import mongoose, { type HydratedDocument, type Model, Schema } from "mongoose";
import {
  EMERGENCY_STATUSES,
  EMERGENCY_TYPES,
  type EmergencyLocation,
} from "@adulthood/shared";
import type {
  EmergencyStatusHistoryRecord,
  IEmergency,
} from "./emergency.types.js";

export type EmergencyDocument = HydratedDocument<IEmergency>;

const locationSchema = new Schema<EmergencyLocation>(
  {
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    accuracyMeters: { type: Number, default: null },
    addressLabel: { type: String, trim: true, maxlength: 250, default: "" },
    locationSource: {
      type: String,
      enum: ["gps", "manual", "unavailable"],
      default: "unavailable",
    },
    permissionState: {
      type: String,
      enum: ["granted", "denied", "prompt", "unsupported", "unavailable"],
      default: "unavailable",
    },
  },
  { _id: false }
);

const statusHistorySchema = new Schema<EmergencyStatusHistoryRecord>(
  {
    status: {
      type: String,
      enum: EMERGENCY_STATUSES,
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

const emergencySchema = new Schema<IEmergency>(
  {
    alertCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    emergencyType: {
      type: String,
      enum: EMERGENCY_TYPES,
      required: true,
      default: "urgent_help",
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    status: {
      type: String,
      enum: EMERGENCY_STATUSES,
      required: true,
      default: "triggered",
      index: true,
    },
    location: {
      type: locationSchema,
      required: true,
    },
    locationEncrypted: {
      type: String,
      default: null,
    },
    senior: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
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
    statusHistory: {
      type: [statusHistorySchema],
      required: true,
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

emergencySchema.index({ createdAt: -1 });
emergencySchema.index({ status: 1, createdAt: -1 });

export const Emergency: Model<IEmergency> =
  (mongoose.models.Emergency as Model<IEmergency> | undefined) ??
  mongoose.model<IEmergency>("Emergency", emergencySchema);
