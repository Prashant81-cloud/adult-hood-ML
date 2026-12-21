import mongoose from "mongoose";
import type {
  PublicUser,
  UpdateVolunteerProfileInput,
  VolunteerApprovalInput,
  VolunteerApprovalStatus,
  VolunteerProfile as VolunteerProfileDto,
} from "@adulthood/shared";
import { User } from "../../models/User.js";
import { emitVolunteerApprovalUpdated } from "../../realtime/socket.js";
import { AppError } from "../../utils/errors.js";
import { assertValidObjectId, mapUserSummary } from "../../utils/mongoose.js";
import { createNotificationForUser } from "../notifications/notification.service.js";
import { ServiceRequestModel } from "../services/service.model.js";
import {
  VolunteerProfileModel,
  type VolunteerProfileDocument,
} from "./volunteer.model.js";

const POPULATE_FIELDS = [
  { path: "user", select: "name email role" },
  { path: "reviewedBy", select: "name email role" },
];

async function toVolunteerProfileDto(
  doc: VolunteerProfileDocument
): Promise<VolunteerProfileDto> {
  const user = mapUserSummary(doc.user);
  if (!user) {
    throw new AppError(500, "Volunteer user reference missing", "DATA_ERROR");
  }

  const completedTasksCount = await ServiceRequestModel.countDocuments({
    assignedTo: user.id,
    status: "completed",
  });

  return {
    id: doc._id.toString(),
    user,
    phone: doc.phone ?? "",
    locality: doc.locality ?? "",
    bio: doc.bio ?? "",
    skills: doc.skills ?? [],
    availabilityStatus: doc.availabilityStatus,
    availabilitySchedule: doc.availabilitySchedule ?? "",
    approvalStatus: doc.approvalStatus,
    reviewedBy: mapUserSummary(doc.reviewedBy),
    reviewedAt: doc.reviewedAt ? doc.reviewedAt.toISOString() : null,
    reviewNote: doc.reviewNote ?? null,
    completedTasksCount,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function ensureVolunteerProfile(
  volunteerUserId: string
): Promise<VolunteerProfileDocument> {
  const existing = await VolunteerProfileModel.findOne({
    user: volunteerUserId,
  }).populate(POPULATE_FIELDS);
  if (existing) return existing;

  try {
    const created = await VolunteerProfileModel.create({
      user: volunteerUserId,
      approvalStatus: "pending",
      availabilityStatus: "available",
      skills: ["general_support"],
    });
    const populated = await VolunteerProfileModel.findById(
      created._id
    ).populate(POPULATE_FIELDS);
    if (!populated) {
      throw new AppError(500, "Failed to create volunteer profile", "DATA_ERROR");
    }
    return populated;
  } catch (err) {
    const isDuplicate =
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: unknown }).code === 11000;
    if (isDuplicate) {
      const retry = await VolunteerProfileModel.findOne({
        user: volunteerUserId,
      }).populate(POPULATE_FIELDS);
      if (retry) return retry;
    }
    throw err;
  }
}

export async function getMyVolunteerProfile(
  volunteerUser: PublicUser
): Promise<VolunteerProfileDto> {
  const doc = await ensureVolunteerProfile(volunteerUser.id);
  return toVolunteerProfileDto(doc);
}

export async function updateMyVolunteerProfile(
  volunteerUser: PublicUser,
  input: UpdateVolunteerProfileInput
): Promise<VolunteerProfileDto> {
  const doc = await ensureVolunteerProfile(volunteerUser.id);
  doc.phone = input.phone;
  doc.locality = input.locality;
  doc.bio = input.bio;
  doc.skills = input.skills;
  doc.availabilityStatus = input.availabilityStatus;
  doc.availabilitySchedule = input.availabilitySchedule;

  await doc.save();
  const populated = await VolunteerProfileModel.findById(doc._id).populate(
    POPULATE_FIELDS
  );
  if (!populated) {
    throw new AppError(500, "Failed to reload volunteer profile", "DATA_ERROR");
  }
  return toVolunteerProfileDto(populated);
}

export async function listVolunteersForAdmin(filters: {
  approvalStatus?: VolunteerApprovalStatus;
  availableOnly?: boolean;
}): Promise<VolunteerProfileDto[]> {
  const volunteerUsers = await User.find({
    role: "volunteer",
    status: "active",
  })
    .select("_id")
    .sort({ name: 1 });

  for (const vu of volunteerUsers) {
    await ensureVolunteerProfile(vu._id.toString());
  }

  const query: Record<string, unknown> = {};
  if (filters.approvalStatus) {
    query.approvalStatus = filters.approvalStatus;
  }
  if (filters.availableOnly) {
    query.availabilityStatus = "available";
  }

  const docs = await VolunteerProfileModel.find(query)
    .sort({ updatedAt: -1 })
    .populate(POPULATE_FIELDS);

  return Promise.all(
    docs
      .filter((doc) => Boolean(mapUserSummary(doc.user)))
      .map(toVolunteerProfileDto)
  );
}

export async function updateVolunteerApproval(
  volunteerUserId: string,
  input: VolunteerApprovalInput,
  adminUser: PublicUser
): Promise<VolunteerProfileDto> {
  assertValidObjectId(volunteerUserId, "volunteer user ID");

  const user = await User.findOne({
    _id: volunteerUserId,
    role: "volunteer",
    status: "active",
  }).select("_id");
  if (!user) {
    throw new AppError(404, "Volunteer account not found", "USER_NOT_FOUND");
  }

  const doc = await ensureVolunteerProfile(volunteerUserId);
  doc.approvalStatus = input.approvalStatus;
  doc.reviewedBy = new mongoose.Types.ObjectId(adminUser.id);
  doc.reviewedAt = new Date();
  doc.reviewNote = input.reviewNote?.trim() || null;

  await doc.save();
  const populated = await VolunteerProfileModel.findById(doc._id).populate(
    POPULATE_FIELDS
  );
  if (!populated) {
    throw new AppError(500, "Failed to reload volunteer profile", "DATA_ERROR");
  }

  const dto = await toVolunteerProfileDto(populated);
  emitVolunteerApprovalUpdated(dto);
  await createNotificationForUser({
    recipientId: dto.user.id,
    category: "volunteer",
    title: "Volunteer Approval Updated",
    message: `Your volunteer profile status is now: ${dto.approvalStatus}.`,
    linkPath: "/volunteer",
    entityId: dto.id,
  });
  return dto;
}
