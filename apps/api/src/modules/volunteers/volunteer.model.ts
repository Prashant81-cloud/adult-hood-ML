import mongoose, { type HydratedDocument, type Model, Schema, type Types } from "mongoose";
import {
  SERVICE_TYPES,
  VOLUNTEER_APPROVAL_STATUSES,
  VOLUNTEER_AVAILABILITY_STATUSES,
  type ServiceType,
  type VolunteerApprovalStatus,
  type VolunteerAvailabilityStatus,
} from "@adulthood/shared";
import type { PopulatedUserDoc } from "../../utils/mongoose.js";

export interface IVolunteerProfile {
  user: Types.ObjectId | PopulatedUserDoc;
  phone: string;
  locality: string;
  bio: string;
  skills: ServiceType[];
  availabilityStatus: VolunteerAvailabilityStatus;
  availabilitySchedule: string;
  approvalStatus: VolunteerApprovalStatus;
  reviewedBy: Types.ObjectId | PopulatedUserDoc | null;
  reviewedAt: Date | null;
  reviewNote: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type VolunteerProfileDocument = HydratedDocument<IVolunteerProfile>;

const volunteerProfileSchema = new Schema<IVolunteerProfile>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: "",
    },
    locality: {
      type: String,
      trim: true,
      maxlength: 150,
      default: "Not specified",
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    skills: {
      type: [String],
      enum: SERVICE_TYPES,
      default: ["general_support"],
    },
    availabilityStatus: {
      type: String,
      enum: VOLUNTEER_AVAILABILITY_STATUSES,
      required: true,
      default: "available",
    },
    availabilitySchedule: {
      type: String,
      trim: true,
      maxlength: 150,
      default: "",
    },
    approvalStatus: {
      type: String,
      enum: VOLUNTEER_APPROVAL_STATUSES,
      required: true,
      default: "pending",
      index: true,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewNote: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
  },
  { timestamps: true }
);

export const VolunteerProfileModel: Model<IVolunteerProfile> =
  (mongoose.models.VolunteerProfile as Model<IVolunteerProfile> | undefined) ??
  mongoose.model<IVolunteerProfile>("VolunteerProfile", volunteerProfileSchema);
