import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import { ADMIN_AUDIT_ACTIONS, type AdminAuditAction } from "@adulthood/shared";

export interface IAdminAuditLog {
  actorId: Types.ObjectId | null;
  targetUserId: Types.ObjectId | null;
  action: AdminAuditAction;
  details: Record<string, string | number | boolean | null>;
  createdAt: Date;
}

export type AdminAuditLogDocument = HydratedDocument<IAdminAuditLog>;

const adminAuditLogSchema = new Schema<IAdminAuditLog>(
  {
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: false,
      default: null,
      index: true,
    },
    targetUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: false,
      default: null,
      index: true,
    },
    action: {
      type: String,
      enum: ADMIN_AUDIT_ACTIONS,
      required: true,
      index: true,
    },
    details: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

adminAuditLogSchema.index({ createdAt: -1 });
adminAuditLogSchema.index({ targetUserId: 1, createdAt: -1 });
adminAuditLogSchema.index({ action: 1, createdAt: -1 });

export const AdminAuditLog = model<IAdminAuditLog>(
  "AdminAuditLog",
  adminAuditLogSchema
);
