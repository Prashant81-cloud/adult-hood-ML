import crypto from "node:crypto";
import mongoose from "mongoose";
import type {
  AdminStatusUpdateInput,
  AssignGrievanceInput,
  CreateGrievanceInput,
  Grievance as GrievanceDto,
  GrievanceFilterQuery,
  GrievanceStatus,
  GrievanceUserSummary,
  PersonnelProgressInput,
  PersonnelResponseInput,
  PublicUser,
} from "@adulthood/shared";
import { User } from "../../models/User.js";
import { AppError } from "../../utils/errors.js";
import {
  createNotificationForUser,
  createNotificationsForRole,
} from "../notifications/notification.service.js";
import { Grievance, type GrievanceDocument } from "./grievance.model.js";
import type { PopulatedUserRef } from "./grievance.types.js";

const POPULATE_FIELDS = [
  { path: "senior", select: "name email role" },
  { path: "assignedPersonnel", select: "name email role" },
  { path: "assignedBy", select: "name email role" },
  { path: "statusHistory.changedBy", select: "name email role" },
];

function assertValidObjectId(id: string, label = "ID"): void {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, `Invalid ${label}`, "INVALID_ID");
  }
}

function isPopulatedUser(value: unknown): value is PopulatedUserRef {
  return (
    typeof value === "object" &&
    value !== null &&
    "_id" in value &&
    "name" in value &&
    "email" in value &&
    "role" in value
  );
}

function mapUserRef(ref: unknown): GrievanceUserSummary | null {
  if (!ref) {
    return null;
  }
  if (isPopulatedUser(ref)) {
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

function toGrievanceDto(doc: GrievanceDocument): GrievanceDto {
  const senior = mapUserRef(doc.senior);
  if (!senior) {
    throw new AppError(500, "Grievance owner reference missing", "DATA_ERROR");
  }

  return {
    id: doc._id.toString(),
    trackingId: doc.trackingId,
    title: doc.title,
    description: doc.description,
    category: doc.category,
    priority: doc.priority,
    status: doc.status,
    location: doc.location ?? "",
    senior,
    assignedPersonnel: mapUserRef(doc.assignedPersonnel),
    assignedBy: mapUserRef(doc.assignedBy),
    assignedAt: doc.assignedAt ? doc.assignedAt.toISOString() : null,
    resolutionSummary: doc.resolutionSummary ?? null,
    statusHistory: doc.statusHistory.map((entry) => ({
      status: entry.status,
      note: entry.note,
      changedBy: mapUserRef(entry.changedBy) ?? senior,
      changedAt: entry.changedAt.toISOString(),
    })),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function generateTrackingId(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `GRV-${y}${m}${d}-${suffix}`;
}

function buildFilterClause(
  actor: PublicUser,
  filters: GrievanceFilterQuery
): Record<string, unknown> {
  const query: Record<string, unknown> = {};

  if (actor.role === "senior") {
    query.senior = actor.id;
  } else if (actor.role === "personnel") {
    query.assignedPersonnel = actor.id;
  } else if (actor.role !== "admin") {
    throw new AppError(403, "Forbidden", "FORBIDDEN");
  }

  if (filters.status) {
    query.status = filters.status;
  }
  if (filters.category) {
    query.category = filters.category;
  }
  if (filters.priority) {
    query.priority = filters.priority;
  }
  if (filters.search) {
    const escaped = filters.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    query.$or = [
      { trackingId: regex },
      { title: regex },
      { description: regex },
      { location: regex },
    ];
  }

  return query;
}

function assertActorCanViewGrievance(
  doc: GrievanceDocument,
  actor: PublicUser
): void {
  if (actor.role === "admin") {
    return;
  }

  const seniorId = isPopulatedUser(doc.senior)
    ? doc.senior._id.toString()
    : String(doc.senior);

  if (actor.role === "senior") {
    if (seniorId !== actor.id) {
      throw new AppError(
        403,
        "You can only view your own grievances",
        "FORBIDDEN"
      );
    }
    return;
  }

  if (actor.role === "personnel") {
    const assignedId = doc.assignedPersonnel
      ? isPopulatedUser(doc.assignedPersonnel)
        ? doc.assignedPersonnel._id.toString()
        : String(doc.assignedPersonnel)
      : null;

    if (!assignedId || assignedId !== actor.id) {
      throw new AppError(
        403,
        "You can only view grievances assigned to you",
        "FORBIDDEN"
      );
    }
    return;
  }

  throw new AppError(403, "Forbidden", "FORBIDDEN");
}

async function fetchPopulatedById(id: string): Promise<GrievanceDocument> {
  assertValidObjectId(id, "grievance ID");
  const doc = await Grievance.findById(id).populate(POPULATE_FIELDS);
  if (!doc) {
    throw new AppError(404, "Grievance not found", "GRIEVANCE_NOT_FOUND");
  }
  return doc;
}

export async function createGrievance(
  input: CreateGrievanceInput,
  seniorUser: PublicUser
): Promise<GrievanceDto> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const grievance = await Grievance.create({
        trackingId: generateTrackingId(),
        title: input.title,
        description: input.description,
        category: input.category,
        priority: input.priority,
        location: input.location,
        status: "submitted",
        senior: seniorUser.id,
        statusHistory: [
          {
            status: "submitted",
            note: "Grievance submitted by senior citizen",
            changedBy: seniorUser.id,
            changedAt: new Date(),
          },
        ],
      });

      const populated = await fetchPopulatedById(grievance._id.toString());
      const dto = toGrievanceDto(populated);
      await createNotificationsForRole({
        role: "admin",
        category: "grievance",
        title: `New Grievance: ${dto.trackingId}`,
        message: `${seniorUser.name} submitted "${dto.title}".`,
        linkPath: "/admin",
        entityId: dto.id,
      });
      return dto;
    } catch (err) {
      const isDuplicateTracking =
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: unknown }).code === 11000;
      if (!isDuplicateTracking || attempt === 2) {
        throw err;
      }
    }
  }

  throw new AppError(500, "Failed to generate unique tracking ID", "INTERNAL_ERROR");
}

export async function listGrievances(
  actor: PublicUser,
  filters: GrievanceFilterQuery
): Promise<{ grievances: GrievanceDto[]; total: number }> {
  const clause = buildFilterClause(actor, filters);
  const docs = await Grievance.find(clause)
    .sort({ createdAt: -1 })
    .populate(POPULATE_FIELDS);

  const validDocs = docs.filter((doc) => Boolean(mapUserRef(doc.senior)));

  return {
    grievances: validDocs.map(toGrievanceDto),
    total: validDocs.length,
  };
}

export async function getGrievanceById(
  id: string,
  actor: PublicUser
): Promise<GrievanceDto> {
  const doc = await fetchPopulatedById(id);
  assertActorCanViewGrievance(doc, actor);
  return toGrievanceDto(doc);
}

export async function getGrievanceByTrackingId(
  trackingId: string,
  actor: PublicUser
): Promise<GrievanceDto> {
  const normalized = trackingId.trim().toUpperCase();
  const doc = await Grievance.findOne({ trackingId: normalized }).populate(
    POPULATE_FIELDS
  );
  if (!doc) {
    throw new AppError(404, "Grievance not found", "GRIEVANCE_NOT_FOUND");
  }
  assertActorCanViewGrievance(doc, actor);
  return toGrievanceDto(doc);
}

export async function listActivePersonnel(): Promise<GrievanceUserSummary[]> {
  const users = await User.find({ role: "personnel", status: "active" })
    .select("name email role")
    .sort({ name: 1 });

  return users.map((u) => ({
    id: u._id.toString(),
    name: u.name,
    email: u.email,
    role: u.role,
  }));
}

export async function assignGrievance(
  grievanceId: string,
  input: AssignGrievanceInput,
  adminUser: PublicUser
): Promise<GrievanceDto> {
  assertValidObjectId(grievanceId, "grievance ID");
  assertValidObjectId(input.personnelId, "personnel ID");

  const doc = await Grievance.findById(grievanceId);
  if (!doc) {
    throw new AppError(404, "Grievance not found", "GRIEVANCE_NOT_FOUND");
  }

  const assignableStatuses: GrievanceStatus[] = [
    "submitted",
    "under_review",
    "assigned",
    "rejected",
  ];
  if (!assignableStatuses.includes(doc.status)) {
    throw new AppError(
      400,
      `Cannot assign a grievance in '${doc.status}' status`,
      "INVALID_TRANSITION"
    );
  }

  const personnel = await User.findOne({
    _id: input.personnelId,
    role: "personnel",
    status: "active",
  }).select("name email role");

  if (!personnel) {
    throw new AppError(
      404,
      "Active support personnel member not found",
      "PERSONNEL_NOT_FOUND"
    );
  }

  doc.assignedPersonnel = personnel._id;
  doc.assignedBy = new mongoose.Types.ObjectId(adminUser.id);
  doc.assignedAt = new Date();
  doc.status = "assigned";
  doc.statusHistory.push({
    status: "assigned",
    note:
      input.note && input.note.length > 0
        ? input.note
        : `Assigned to ${personnel.name}`,
    changedBy: new mongoose.Types.ObjectId(adminUser.id),
    changedAt: new Date(),
  });

  await doc.save();
  const populated = await fetchPopulatedById(doc._id.toString());
  const dto = toGrievanceDto(populated);
  await createNotificationForUser({
    recipientId: personnel._id.toString(),
    category: "grievance",
    title: `Grievance Assigned: ${dto.trackingId}`,
    message: `You were assigned "${dto.title}".`,
    linkPath: "/personnel",
    entityId: dto.id,
  });
  return dto;
}

export async function respondToAssignment(
  grievanceId: string,
  input: PersonnelResponseInput,
  personnelUser: PublicUser
): Promise<GrievanceDto> {
  assertValidObjectId(grievanceId, "grievance ID");

  const doc = await Grievance.findById(grievanceId);
  if (!doc) {
    throw new AppError(404, "Grievance not found", "GRIEVANCE_NOT_FOUND");
  }

  if (
    !doc.assignedPersonnel ||
    doc.assignedPersonnel.toString() !== personnelUser.id
  ) {
    throw new AppError(
      403,
      "You are not assigned to this grievance",
      "FORBIDDEN"
    );
  }

  if (doc.status !== "assigned") {
    throw new AppError(
      400,
      `Cannot ${input.decision} a grievance in '${doc.status}' status`,
      "INVALID_TRANSITION"
    );
  }

  if (input.decision === "accept") {
    doc.status = "accepted";
    doc.statusHistory.push({
      status: "accepted",
      note:
        input.note && input.note.length > 0
          ? input.note
          : `Assignment accepted by ${personnelUser.name}`,
      changedBy: new mongoose.Types.ObjectId(personnelUser.id),
      changedAt: new Date(),
    });
  } else {
    doc.status = "rejected";
    doc.assignedPersonnel = null;
    doc.assignedAt = null;
    doc.statusHistory.push({
      status: "rejected",
      note: input.note!.trim(),
      changedBy: new mongoose.Types.ObjectId(personnelUser.id),
      changedAt: new Date(),
    });
  }

  await doc.save();
  const populated = await fetchPopulatedById(doc._id.toString());
  return toGrievanceDto(populated);
}

export async function updatePersonnelProgress(
  grievanceId: string,
  input: PersonnelProgressInput,
  personnelUser: PublicUser
): Promise<GrievanceDto> {
  assertValidObjectId(grievanceId, "grievance ID");

  const doc = await Grievance.findById(grievanceId);
  if (!doc) {
    throw new AppError(404, "Grievance not found", "GRIEVANCE_NOT_FOUND");
  }

  if (
    !doc.assignedPersonnel ||
    doc.assignedPersonnel.toString() !== personnelUser.id
  ) {
    throw new AppError(
      403,
      "You are not assigned to this grievance",
      "FORBIDDEN"
    );
  }

  if (doc.status !== "accepted" && doc.status !== "in_progress") {
    throw new AppError(
      400,
      `Cannot update progress while grievance is '${doc.status}'`,
      "INVALID_TRANSITION"
    );
  }

  doc.status = input.status;
  if (input.resolutionSummary && input.resolutionSummary.length > 0) {
    doc.resolutionSummary = input.resolutionSummary;
  } else if (input.status === "resolved" && !doc.resolutionSummary) {
    doc.resolutionSummary = input.note;
  }

  doc.statusHistory.push({
    status: input.status,
    note: input.note,
    changedBy: new mongoose.Types.ObjectId(personnelUser.id),
    changedAt: new Date(),
  });

  await doc.save();
  const populated = await fetchPopulatedById(doc._id.toString());
  const dto = toGrievanceDto(populated);
  await createNotificationForUser({
    recipientId: dto.senior.id,
    category: "grievance",
    title: `Grievance Updated: ${dto.trackingId}`,
    message: `Status updated to ${dto.status.replace("_", " ")}: ${input.note}`,
    linkPath: "/senior",
    entityId: dto.id,
  });
  return dto;
}

const ADMIN_ALLOWED_FROM: Record<
  AdminStatusUpdateInput["status"],
  GrievanceStatus[]
> = {
  under_review: ["submitted", "rejected"],
  resolved: ["submitted", "under_review", "assigned", "accepted", "in_progress"],
  closed: [
    "submitted",
    "under_review",
    "assigned",
    "accepted",
    "in_progress",
    "resolved",
    "rejected",
  ],
  rejected: ["submitted", "under_review", "assigned"],
};

export async function updateAdminGrievanceStatus(
  grievanceId: string,
  input: AdminStatusUpdateInput,
  adminUser: PublicUser
): Promise<GrievanceDto> {
  assertValidObjectId(grievanceId, "grievance ID");

  const doc = await Grievance.findById(grievanceId);
  if (!doc) {
    throw new AppError(404, "Grievance not found", "GRIEVANCE_NOT_FOUND");
  }

  if (doc.status === "closed") {
    throw new AppError(
      400,
      "Closed grievances cannot be modified",
      "INVALID_TRANSITION"
    );
  }

  const allowedFrom = ADMIN_ALLOWED_FROM[input.status];
  if (!allowedFrom.includes(doc.status)) {
    throw new AppError(
      400,
      `Cannot transition grievance from '${doc.status}' to '${input.status}'`,
      "INVALID_TRANSITION"
    );
  }

  doc.status = input.status;
  if (input.status === "rejected") {
    doc.assignedPersonnel = null;
    doc.assignedAt = null;
  }

  if (input.resolutionSummary && input.resolutionSummary.length > 0) {
    doc.resolutionSummary = input.resolutionSummary;
  } else if (
    (input.status === "resolved" || input.status === "closed") &&
    input.note &&
    !doc.resolutionSummary
  ) {
    doc.resolutionSummary = input.note;
  }

  const defaultNotes: Record<AdminStatusUpdateInput["status"], string> = {
    under_review: "Grievance moved under administrative review",
    resolved: "Grievance marked as resolved by administrator",
    closed: "Grievance closed by administrator",
    rejected: "Grievance rejected by administrator",
  };

  doc.statusHistory.push({
    status: input.status,
    note:
      input.note && input.note.length > 0
        ? input.note
        : defaultNotes[input.status],
    changedBy: new mongoose.Types.ObjectId(adminUser.id),
    changedAt: new Date(),
  });

  await doc.save();
  const populated = await fetchPopulatedById(doc._id.toString());
  const dto = toGrievanceDto(populated);
  await createNotificationForUser({
    recipientId: dto.senior.id,
    category: "grievance",
    title: `Grievance Updated: ${dto.trackingId}`,
    message: `Status is now ${dto.status.replace("_", " ")}.`,
    linkPath: "/senior",
    entityId: dto.id,
  });
  return dto;
}
