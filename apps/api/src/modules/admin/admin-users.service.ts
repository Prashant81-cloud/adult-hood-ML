import mongoose from "mongoose";
import {
  USER_ROLES,
  type AccountStatus,
  type AdminAuditAction,
  type AdminAuditLogEntry,
  type AdminAuditLogsListData,
  type AdminAuditLogsQueryInput,
  type AdminCreateUserInput,
  type AdminResetPasswordInput,
  type AdminUpdateUserInput,
  type AdminUsersListData,
  type AdminUsersQueryInput,
  type AdminUsersSummary,
  type PublicUser,
  type UserRole,
} from "@adulthood/shared";
import { AdminAuditLog } from "../../models/AdminAuditLog.js";
import { User, toPublicUser, type UserDocument } from "../../models/User.js";
import { hashPassword } from "../../services/auth.service.js";
import { AppError } from "../../utils/errors.js";
import { assertValidObjectId } from "../../utils/mongoose.js";
import { ensureSeniorIdentityForUser } from "../identity/identity.service.js";
import { VolunteerProfileModel } from "../volunteers/volunteer.model.js";
import { ensureVolunteerProfile } from "../volunteers/volunteer.service.js";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function recordAuditLog(params: {
  actorId: string;
  targetUserId: string;
  action: AdminAuditAction;
  details?: Record<string, string | number | boolean | null>;
}): Promise<void> {
  await AdminAuditLog.create({
    actorId: new mongoose.Types.ObjectId(params.actorId),
    targetUserId: new mongoose.Types.ObjectId(params.targetUserId),
    action: params.action,
    details: params.details ?? {},
  });
}

async function assertNotLastActiveAdmin(
  targetUser: UserDocument,
  nextRole: UserRole,
  nextStatus: AccountStatus
): Promise<void> {
  const isCurrentlyActiveAdmin =
    targetUser.role === "admin" && targetUser.status === "active";
  if (!isCurrentlyActiveAdmin) {
    return;
  }

  const wouldRemoveAdminAccess =
    nextRole !== "admin" || nextStatus !== "active";
  if (!wouldRemoveAdminAccess) {
    return;
  }

  const remainingActiveAdmins = await User.countDocuments({
    _id: { $ne: targetUser._id },
    role: "admin",
    status: "active",
  });

  if (remainingActiveAdmins === 0) {
    throw new AppError(
      400,
      "Cannot deactivate, suspend, or change the role of the last active administrator.",
      "LAST_ACTIVE_ADMIN"
    );
  }
}

async function buildUsersSummary(): Promise<AdminUsersSummary> {
  const allUsers = await User.find()
    .select("role status mustChangePassword")
    .lean();

  const byRole: Record<UserRole, number> = {
    senior: 0,
    personnel: 0,
    volunteer: 0,
    admin: 0,
  };

  let active = 0;
  let inactive = 0;
  let suspended = 0;
  let mustChangePasswordCount = 0;

  for (const doc of allUsers) {
    if (USER_ROLES.includes(doc.role)) {
      byRole[doc.role] += 1;
    }
    if (doc.status === "active") active += 1;
    else if (doc.status === "inactive") inactive += 1;
    else if (doc.status === "suspended") suspended += 1;
    if (doc.mustChangePassword) mustChangePasswordCount += 1;
  }

  return {
    total: allUsers.length,
    active,
    inactive,
    suspended,
    mustChangePasswordCount,
    byRole,
  };
}

export async function listAdminUsers(
  query: AdminUsersQueryInput
): Promise<AdminUsersListData> {
  const filter: Record<string, unknown> = {};
  if (query.role) {
    filter.role = query.role;
  }
  if (query.status) {
    filter.status = query.status;
  }
  if (query.search && query.search.trim().length > 0) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    filter.$or = [
      { name: regex },
      { email: regex },
      { phone: regex },
      { locality: regex },
    ];
  }

  const [userDocs, summary] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }),
    buildUsersSummary(),
  ]);

  return {
    users: userDocs.map(toPublicUser),
    summary,
  };
}

export async function createAdminProvisionedUser(
  actor: PublicUser,
  input: AdminCreateUserInput
): Promise<PublicUser> {
  const existing = await User.findOne({ email: input.email }).select("_id");
  if (existing) {
    throw new AppError(
      409,
      "An account with this email already exists",
      "EMAIL_IN_USE"
    );
  }

  const passwordHash = await hashPassword(input.initialPassword);
  const createdUser = await User.create({
    name: input.name,
    email: input.email,
    passwordHash,
    role: input.role,
    status: "active",
    preferredLanguage: input.preferredLanguage ?? "en",
    phone: input.phone?.trim() || null,
    locality: input.locality?.trim() || null,
    mustChangePassword: true,
  });

  if (input.role === "senior") {
    await ensureSeniorIdentityForUser(createdUser, actor.id);
  }

  if (input.role === "volunteer") {
    await ensureVolunteerProfile(createdUser._id.toString());
    const profileUpdate: Record<string, unknown> = {};
    if (input.phone?.trim()) profileUpdate.phone = input.phone.trim();
    if (input.locality?.trim()) profileUpdate.locality = input.locality.trim();
    if (input.volunteerBio?.trim()) {
      profileUpdate.bio = input.volunteerBio.trim();
    }
    if (input.volunteerSkills && input.volunteerSkills.length > 0) {
      profileUpdate.skills = input.volunteerSkills;
    }
    if (input.approveVolunteer) {
      profileUpdate.approvalStatus = "approved";
      profileUpdate.reviewedBy = new mongoose.Types.ObjectId(actor.id);
      profileUpdate.reviewedAt = new Date();
      profileUpdate.reviewNote = "Approved during admin onboarding";
    }
    if (Object.keys(profileUpdate).length > 0) {
      await VolunteerProfileModel.updateOne(
        { user: createdUser._id },
        { $set: profileUpdate }
      );
    }
  }

  await recordAuditLog({
    actorId: actor.id,
    targetUserId: createdUser._id.toString(),
    action: input.role === "admin" ? "admin_created" : "account_created",
    details: {
      role: createdUser.role,
      mustChangePassword: true,
    },
  });

  return toPublicUser(createdUser);
}

export async function updateAdminManagedUser(
  actor: PublicUser,
  targetUserId: string,
  input: AdminUpdateUserInput
): Promise<PublicUser> {
  assertValidObjectId(targetUserId, "userId");

  const targetUser = await User.findById(targetUserId).select(
    "+refreshTokenHash"
  );
  if (!targetUser) {
    throw new AppError(404, "User account not found", "USER_NOT_FOUND");
  }

  const nextRole = input.role ?? targetUser.role;
  const nextStatus = input.status ?? targetUser.status;
  await assertNotLastActiveAdmin(targetUser, nextRole, nextStatus);

  if (input.email && input.email !== targetUser.email) {
    const emailConflict = await User.findOne({
      email: input.email,
      _id: { $ne: targetUser._id },
    }).select("_id");
    if (emailConflict) {
      throw new AppError(
        409,
        "Another account is already using this email address",
        "EMAIL_IN_USE"
      );
    }
  }

  const previousRole = targetUser.role;
  const previousStatus = targetUser.status;
  const updatedProfileFields: string[] = [];

  if (input.name !== undefined && input.name !== targetUser.name) {
    targetUser.name = input.name;
    updatedProfileFields.push("name");
  }
  if (input.email !== undefined && input.email !== targetUser.email) {
    targetUser.email = input.email;
    updatedProfileFields.push("email");
  }
  if (
    input.preferredLanguage !== undefined &&
    input.preferredLanguage !== targetUser.preferredLanguage
  ) {
    targetUser.preferredLanguage = input.preferredLanguage;
    updatedProfileFields.push("preferredLanguage");
  }
  if (input.phone !== undefined) {
    const normalizedPhone = input.phone?.trim() || null;
    if (normalizedPhone !== targetUser.phone) {
      targetUser.phone = normalizedPhone;
      updatedProfileFields.push("phone");
    }
  }
  if (input.locality !== undefined) {
    const normalizedLocality = input.locality?.trim() || null;
    if (normalizedLocality !== targetUser.locality) {
      targetUser.locality = normalizedLocality;
      updatedProfileFields.push("locality");
    }
  }

  targetUser.role = nextRole;
  targetUser.status = nextStatus;

  if (nextStatus !== "active") {
    targetUser.refreshTokenHash = null;
  }

  await targetUser.save();

  if (nextRole === "senior") {
    await ensureSeniorIdentityForUser(targetUser, actor.id);
  }

  if (nextRole === "volunteer") {
    await ensureVolunteerProfile(targetUser._id.toString());
  }

  if (nextRole !== previousRole) {
    await recordAuditLog({
      actorId: actor.id,
      targetUserId: targetUser._id.toString(),
      action: "role_changed",
      details: { previousRole, newRole: nextRole },
    });
  }

  if (nextStatus !== previousStatus) {
    const statusAction: AdminAuditAction =
      previousStatus === "active" && nextStatus !== "active"
        ? "account_deactivated"
        : previousStatus !== "active" && nextStatus === "active"
          ? "account_reactivated"
          : "account_updated";

    await recordAuditLog({
      actorId: actor.id,
      targetUserId: targetUser._id.toString(),
      action: statusAction,
      details: { previousStatus, newStatus: nextStatus },
    });
  }

  if (updatedProfileFields.length > 0) {
    await recordAuditLog({
      actorId: actor.id,
      targetUserId: targetUser._id.toString(),
      action: "account_updated",
      details: { fields: updatedProfileFields.join(",") },
    });
  }

  return toPublicUser(targetUser);
}

export async function resetUserPasswordByAdmin(
  actor: PublicUser,
  targetUserId: string,
  input: AdminResetPasswordInput
): Promise<PublicUser> {
  assertValidObjectId(targetUserId, "userId");

  const targetUser = await User.findById(targetUserId).select(
    "+refreshTokenHash"
  );
  if (!targetUser) {
    throw new AppError(404, "User account not found", "USER_NOT_FOUND");
  }

  targetUser.passwordHash = await hashPassword(input.newPassword);
  targetUser.mustChangePassword = true;
  targetUser.refreshTokenHash = null;
  await targetUser.save();

  await recordAuditLog({
    actorId: actor.id,
    targetUserId: targetUser._id.toString(),
    action: "password_reset",
    details: {
      mustChangePassword: true,
      sessionRevoked: true,
    },
  });

  return toPublicUser(targetUser);
}

interface PopulatedUserRef {
  _id: mongoose.Types.ObjectId;
  name?: string;
  email?: string;
}

function extractRef(
  value: unknown
): { id: string; name: string | null; email: string | null } {
  if (
    value &&
    typeof value === "object" &&
    "_id" in value
  ) {
    const ref = value as PopulatedUserRef;
    return {
      id: ref._id.toString(),
      name: typeof ref.name === "string" ? ref.name : null,
      email: typeof ref.email === "string" ? ref.email : null,
    };
  }
  return {
    id: value ? String(value) : "",
    name: null,
    email: null,
  };
}

export async function listAdminAuditLogs(
  query: AdminAuditLogsQueryInput
): Promise<AdminAuditLogsListData> {
  const filter: Record<string, unknown> = {};
  if (query.action) {
    filter.action = query.action;
  }

  const [docs, total] = await Promise.all([
    AdminAuditLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(query.limit)
      .populate("actorId", "name email")
      .populate("targetUserId", "name email"),
    AdminAuditLog.countDocuments(filter),
  ]);

  const logs: AdminAuditLogEntry[] = docs.map((doc) => {
    const actor = extractRef(doc.actorId);
    const target = extractRef(doc.targetUserId);
    return {
      id: doc._id.toString(),
      actorId: actor.id,
      actorName: actor.name,
      actorEmail: actor.email,
      targetUserId: target.id,
      targetUserName: target.name,
      targetUserEmail: target.email,
      action: doc.action,
      details:
        doc.details && typeof doc.details === "object" ? doc.details : {},
      createdAt: doc.createdAt.toISOString(),
    };
  });

  return { logs, total };
}
