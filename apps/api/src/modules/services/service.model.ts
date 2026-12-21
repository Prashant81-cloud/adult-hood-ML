import mongoose, { type HydratedDocument, type Model, Schema, type Types } from "mongoose";
import {
  SERVICE_STATUSES,
  SERVICE_TYPES,
  type ServiceStatus,
  type ServiceType,
} from "@adulthood/shared";
import type { PopulatedUserDoc } from "../../utils/mongoose.js";

export interface ServiceStatusHistoryRecord {
  status: ServiceStatus;
  note: string;
  changedBy: Types.ObjectId | PopulatedUserDoc;
  changedAt: Date;
}

export interface IServiceRequest {
  requestCode: string;
  serviceType: ServiceType;
  title: string;
  description: string;
  location: string;
  preferredSchedule: string;
  status: ServiceStatus;
  senior: Types.ObjectId | PopulatedUserDoc;
  assignedTo: Types.ObjectId | PopulatedUserDoc | null;
  assignedBy: Types.ObjectId | PopulatedUserDoc | null;
  assignedAt: Date | null;
  completionNote: string | null;
  statusHistory: ServiceStatusHistoryRecord[];
  createdAt: Date;
  updatedAt: Date;
}

export type ServiceRequestDocument = HydratedDocument<IServiceRequest>;

const statusHistorySchema = new Schema<ServiceStatusHistoryRecord>(
  {
    status: { type: String, enum: SERVICE_STATUSES, required: true },
    note: { type: String, required: true, trim: true, maxlength: 1000 },
    changedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    changedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

const serviceRequestSchema = new Schema<IServiceRequest>(
  {
    requestCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    serviceType: {
      type: String,
      enum: SERVICE_TYPES,
      required: true,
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
      maxlength: 2000,
    },
    location: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    preferredSchedule: {
      type: String,
      trim: true,
      maxlength: 150,
      default: "",
    },
    status: {
      type: String,
      enum: SERVICE_STATUSES,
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
    assignedTo: {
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
    completionNote: {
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
  { timestamps: true }
);

serviceRequestSchema.index({ createdAt: -1 });

export const ServiceRequestModel: Model<IServiceRequest> =
  (mongoose.models.ServiceRequest as Model<IServiceRequest> | undefined) ??
  mongoose.model<IServiceRequest>("ServiceRequest", serviceRequestSchema);
