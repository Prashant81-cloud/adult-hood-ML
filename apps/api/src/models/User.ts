import mongoose, { type HydratedDocument, type Model, Schema } from "mongoose";
import {
  ACCOUNT_STATUSES,
  SUPPORTED_LANGUAGES,
  USER_ROLES,
  type AccountStatus,
  type PublicUser,
  type SupportedLanguage,
  type UserRole,
} from "@adulthood/shared";

export interface IUser {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  status: AccountStatus;
  preferredLanguage: SupportedLanguage;
  phone: string | null;
  locality: string | null;
  mustChangePassword: boolean;
  refreshTokenHash: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<IUser>;

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      required: true,
      default: "senior",
    },
    status: {
      type: String,
      enum: ACCOUNT_STATUSES,
      required: true,
      default: "active",
    },
    preferredLanguage: {
      type: String,
      enum: SUPPORTED_LANGUAGES,
      required: true,
      default: "en",
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: null,
    },
    locality: {
      type: String,
      trim: true,
      maxlength: 150,
      default: null,
    },
    mustChangePassword: {
      type: Boolean,
      required: true,
      default: false,
    },
    refreshTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ role: 1, status: 1 });

export function toPublicUser(user: UserDocument): PublicUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    preferredLanguage: user.preferredLanguage,
    phone: user.phone ?? null,
    locality: user.locality ?? null,
    mustChangePassword: Boolean(user.mustChangePassword),
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export const User: Model<IUser> =
  (mongoose.models.User as Model<IUser> | undefined) ??
  mongoose.model<IUser>("User", userSchema);
