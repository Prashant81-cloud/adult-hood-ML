import crypto from "node:crypto";
import mongoose, { type Types } from "mongoose";
import type { GrievanceUserSummary, UserRole } from "@adulthood/shared";
import { AppError } from "./errors.js";

export interface PopulatedUserDoc {
  _id: Types.ObjectId;
  name: string;
  email: string;
  role: UserRole;
}

export function assertValidObjectId(id: string, label = "ID"): void {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, `Invalid ${label}`, "INVALID_ID");
  }
}

export function isPopulatedUserDoc(value: unknown): value is PopulatedUserDoc {
  return (
    typeof value === "object" &&
    value !== null &&
    "_id" in value &&
    "name" in value &&
    "email" in value &&
    "role" in value
  );
}

export function mapUserSummary(ref: unknown): GrievanceUserSummary | null {
  if (!ref) return null;
  if (isPopulatedUserDoc(ref)) {
    return {
      id: ref._id.toString(),
      name: ref.name,
      email: ref.email,
      role: ref.role,
    };
  }
  return {
    id: String(ref),
    name: "Unknown User",
    email: "",
    role: "senior",
  };
}

export function generateTrackingCode(prefix: string): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${y}${m}${d}-${suffix}`;
}
