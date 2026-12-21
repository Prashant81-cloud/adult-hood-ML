import mongoose, { type HydratedDocument, type Model, Schema } from "mongoose";
import {
  GRIEVANCE_CATEGORIES,
  GRIEVANCE_PRIORITIES,
  GRIEVANCE_STATUSES,
} from "@adulthood/shared";
import type {
  GrievanceStatusHistoryRecord,
  IGrievance,
} from "./grievance.types.js";

export type GrievanceDocument = HydratedDocument<IGrievance>;

const statusHistorySchema = new Schema<GrievanceStatusHistoryRecord>(
  {
    status: {
      type: String,
      enum: GRIEVANCE_STATUSES,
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

const grievanceSchema = new Schema<IGrievance>(
  {
    trackingId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    title: {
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
      maxlength: 3000,
    },
    category: {
      type: String,
      enum: GRIEVANCE_CATEGORIES,
      required: true,
    },
    priority: {
      type: String,
      enum: GRIEVANCE_PRIORITIES,
      required: true,
      default: "medium",
    },
    status: {
      type: String,
      enum: GRIEVANCE_STATUSES,
      required: true,
      default: "submitted",
      index: true,
    },
    location: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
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
    resolutionSummary: {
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

grievanceSchema.index({ createdAt: -1 });
grievanceSchema.index({ status: 1, priority: 1, category: 1 });

export const Grievance: Model<IGrievance> =
  (mongoose.models.Grievance as Model<IGrievance> | undefined) ??
  mongoose.model<IGrievance>("Grievance", grievanceSchema);
