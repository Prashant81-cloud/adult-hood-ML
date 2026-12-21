import crypto from "node:crypto";
import mongoose from "mongoose";
import {
  EMERGENCY_ACTIVE_STATUSES,
  EMERGENCY_STATUS_LABELS,
  type AssignEmergencyInput,
  type CreateEmergencyInput,
  type Emergency as EmergencyDto,
  type EmergencyAdminStatusInput,
  type EmergencyFilterQuery,
  type EmergencyPersonnelProgressInput,
  type EmergencyPersonnelRespondInput,
  type EmergencySeniorCancelInput,
  type EmergencyStatus,
  type GrievanceUserSummary,
  type PublicUser,
} from "@adulthood/shared";
import { User } from "../../models/User.js";
import {
  emitEmergencyAssigned,
  emitEmergencyCreated,
  emitEmergencyUpdated,
} from "../../realtime/socket.js";
import { AppError } from "../../utils/errors.js";
import {
  decryptJsonAtRest,
  encryptJsonAtRest,
} from "../../utils/secrets.js";
import {
  createNotificationForUser,
  createNotificationsForRole,
} from "../notifications/notification.service.js";
import { Emergency, type EmergencyDocument } from "./emergency.model.js";
import type { PopulatedEmergencyUserRef } from "./emergency.types.js";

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

function isPopulatedUser(value: unknown): value is PopulatedEmergencyUserRef {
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
  if (!ref) return null;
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

function toEmergencyDto(doc: EmergencyDocument): EmergencyDto {
  const senior = mapUserRef(doc.senior);
  if (!senior) {
    throw new AppError(500, "Emergency senior reference missing", "DATA_ERROR");
  }

  const decryptedLocation = decryptJsonAtRest(doc.locationEncrypted, {
    latitude: doc.location?.latitude ?? null,
    longitude: doc.location?.longitude ?? null,
    accuracyMeters: doc.location?.accuracyMeters ?? null,
    addressLabel: doc.location?.addressLabel ?? "",
    locationSource: doc.location?.locationSource ?? "unavailable",
    permissionState: doc.location?.permissionState ?? "unavailable",
  });

  return {
    id: doc._id.toString(),
    alertCode: doc.alertCode,
    emergencyType: doc.emergencyType,
    description: doc.description ?? "",
    status: doc.status,
    location: decryptedLocation,
    senior,
    assignedPersonnel: mapUserRef(doc.assignedPersonnel),
    assignedBy: mapUserRef(doc.assignedBy),
    assignedAt: doc.assignedAt ? doc.assignedAt.toISOString() : null,
    resolutionNote: doc.resolutionNote ?? null,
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

function generateAlertCode(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `SOS-${y}${m}${d}-${suffix}`;
}

async function fetchPopulatedById(id: string): Promise<EmergencyDocument> {
  assertValidObjectId(id, "emergency ID");
  const doc = await Emergency.findById(id).populate(POPULATE_FIELDS);
  if (!doc) {
    throw new AppError(404, "Emergency alert not found", "EMERGENCY_NOT_FOUND");
  }
  return doc;
}

function assertActorCanViewEmergency(
  doc: EmergencyDocument,
  actor: PublicUser
): void {
  if (actor.role === "admin") return;

  const seniorId = isPopulatedUser(doc.senior)
    ? doc.senior._id.toString()
    : String(doc.senior);

  if (actor.role === "senior") {
    if (seniorId !== actor.id) {
      throw new AppError(
        403,
        "You can only view your own emergency alerts",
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
        "You can only view emergencies assigned to you",
        "FORBIDDEN"
      );
    }
    return;
  }

  throw new AppError(403, "Forbidden", "FORBIDDEN");
}

export async function createEmergency(
  input: CreateEmergencyInput,
  seniorUser: PublicUser
): Promise<EmergencyDto> {
  const hasCoords =
    input.location.latitude !== null && input.location.longitude !== null;
  const locationNote = hasCoords
    ? `Location captured (${input.location.latitude?.toFixed(5)}, ${input.location.longitude?.toFixed(5)})`
    : input.location.addressLabel
      ? `Manual location: ${input.location.addressLabel}`
      : "Location unavailable (permission denied or unavailable)";

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const created = await Emergency.create({
        alertCode: generateAlertCode(),
        emergencyType: input.emergencyType,
        description: input.description,
        status: "triggered",
        location: {
          latitude: null,
          longitude: null,
          accuracyMeters: null,
          addressLabel: "",
          locationSource: input.location.locationSource,
          permissionState: input.location.permissionState,
        },
        locationEncrypted: encryptJsonAtRest(input.location),
        senior: seniorUser.id,
        statusHistory: [
          {
            status: "triggered",
            note: `SOS triggered by ${seniorUser.name}. ${locationNote}.`,
            changedBy: seniorUser.id,
            changedAt: new Date(),
          },
        ],
      });

      const populated = await fetchPopulatedById(created._id.toString());
      const dto = toEmergencyDto(populated);
      emitEmergencyCreated(dto);
      await createNotificationsForRole({
        role: "admin",
        category: "emergency",
        title: `New SOS Alert: ${dto.alertCode}`,
        message: `${seniorUser.name} triggered an SOS assistance alert.`,
        linkPath: "/admin",
        entityId: dto.id,
      });
      return dto;
    } catch (err) {
      const isDuplicateCode =
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: unknown }).code === 11000;
      if (!isDuplicateCode || attempt === 2) {
        throw err;
      }
    }
  }

  throw new AppError(500, "Failed to generate unique SOS alert code", "INTERNAL_ERROR");
}

export async function listEmergencies(
  actor: PublicUser,
  filters: EmergencyFilterQuery
): Promise<{ emergencies: EmergencyDto[]; total: number }> {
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
  } else if (filters.activeOnly === "true") {
    query.status = { $in: EMERGENCY_ACTIVE_STATUSES };
  }

  const docs = await Emergency.find(query)
    .sort({ createdAt: -1 })
    .populate(POPULATE_FIELDS);

  const validDocs = docs.filter((doc) => Boolean(mapUserRef(doc.senior)));

  return {
    emergencies: validDocs.map(toEmergencyDto),
    total: validDocs.length,
  };
}

export async function getEmergencyById(
  id: string,
  actor: PublicUser
): Promise<EmergencyDto> {
  const doc = await fetchPopulatedById(id);
  assertActorCanViewEmergency(doc, actor);
  return toEmergencyDto(doc);
}

export async function assignEmergency(
  emergencyId: string,
  input: AssignEmergencyInput,
  adminUser: PublicUser
): Promise<EmergencyDto> {
  assertValidObjectId(emergencyId, "emergency ID");
  assertValidObjectId(input.personnelId, "personnel ID");

  const doc = await Emergency.findById(emergencyId);
  if (!doc) {
    throw new AppError(404, "Emergency alert not found", "EMERGENCY_NOT_FOUND");
  }

  const assignableStatuses: EmergencyStatus[] = [
    "triggered",
    "acknowledged",
    "assigned",
  ];
  if (!assignableStatuses.includes(doc.status)) {
    throw new AppError(
      400,
      `Cannot assign an emergency in '${doc.status}' status`,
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

  const previousPersonnelId = doc.assignedPersonnel
    ? doc.assignedPersonnel.toString()
    : null;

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
  const dto = toEmergencyDto(populated);
  emitEmergencyAssigned(dto, previousPersonnelId);
  await Promise.all([
    createNotificationForUser({
      recipientId: personnel._id.toString(),
      category: "emergency",
      title: `SOS Assignment: ${dto.alertCode}`,
      message: `Assigned to assist ${dto.senior.name}.`,
      linkPath: "/personnel",
      entityId: dto.id,
    }),
    createNotificationForUser({
      recipientId: dto.senior.id,
      category: "emergency",
      title: `Responder Assigned: ${dto.alertCode}`,
      message: `${personnel.name} has been assigned to your SOS alert.`,
      linkPath: "/senior",
      entityId: dto.id,
    }),
  ]);
  return dto;
}

export async function respondToEmergencyAssignment(
  emergencyId: string,
  input: EmergencyPersonnelRespondInput,
  personnelUser: PublicUser
): Promise<EmergencyDto> {
  assertValidObjectId(emergencyId, "emergency ID");

  const doc = await Emergency.findById(emergencyId);
  if (!doc) {
    throw new AppError(404, "Emergency alert not found", "EMERGENCY_NOT_FOUND");
  }

  if (
    !doc.assignedPersonnel ||
    doc.assignedPersonnel.toString() !== personnelUser.id
  ) {
    throw new AppError(
      403,
      "You are not assigned to this emergency alert",
      "FORBIDDEN"
    );
  }

  if (doc.status !== "assigned") {
    throw new AppError(
      400,
      `Cannot ${input.decision} an emergency in '${doc.status}' status`,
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
          : `Accepted by ${personnelUser.name}`,
      changedBy: new mongoose.Types.ObjectId(personnelUser.id),
      changedAt: new Date(),
    });

    await doc.save();
    const populated = await fetchPopulatedById(doc._id.toString());
    const dto = toEmergencyDto(populated);
    emitEmergencyUpdated(dto, {
      notificationTitle: `SOS Accepted: ${dto.alertCode}`,
      notificationMessage: `${personnelUser.name} accepted the emergency assignment.`,
    });
    await createNotificationForUser({
      recipientId: dto.senior.id,
      category: "emergency",
      title: `SOS Accepted: ${dto.alertCode}`,
      message: `${personnelUser.name} accepted your SOS alert.`,
      linkPath: "/senior",
      entityId: dto.id,
    });
    return dto;
  }

  // Declined by personnel: return to acknowledged state so Admin can reassign immediately.
  doc.status = "acknowledged";
  doc.assignedPersonnel = null;
  doc.assignedAt = null;
  doc.statusHistory.push({
    status: "acknowledged",
    note: `Assignment declined by ${personnelUser.name}: ${input.note!.trim()}`,
    changedBy: new mongoose.Types.ObjectId(personnelUser.id),
    changedAt: new Date(),
  });

  await doc.save();
  const populated = await fetchPopulatedById(doc._id.toString());
  const dto = toEmergencyDto(populated);
  emitEmergencyUpdated(dto, {
    previousPersonnelId: personnelUser.id,
    notificationTitle: `SOS Reassignment Needed: ${dto.alertCode}`,
    notificationMessage: `${personnelUser.name} declined the emergency assignment.`,
  });
  return dto;
}

export async function updateEmergencyPersonnelStatus(
  emergencyId: string,
  input: EmergencyPersonnelProgressInput,
  personnelUser: PublicUser
): Promise<EmergencyDto> {
  assertValidObjectId(emergencyId, "emergency ID");

  const doc = await Emergency.findById(emergencyId);
  if (!doc) {
    throw new AppError(404, "Emergency alert not found", "EMERGENCY_NOT_FOUND");
  }

  if (
    !doc.assignedPersonnel ||
    doc.assignedPersonnel.toString() !== personnelUser.id
  ) {
    throw new AppError(
      403,
      "You are not assigned to this emergency alert",
      "FORBIDDEN"
    );
  }

  const allowedFrom: Record<
    EmergencyPersonnelProgressInput["status"],
    EmergencyStatus[]
  > = {
    responding: ["accepted"],
    assistance_provided: ["accepted", "responding"],
  };

  if (!allowedFrom[input.status].includes(doc.status)) {
    throw new AppError(
      400,
      `Cannot transition emergency from '${doc.status}' to '${input.status}'`,
      "INVALID_TRANSITION"
    );
  }

  doc.status = input.status;
  doc.statusHistory.push({
    status: input.status,
    note: input.note,
    changedBy: new mongoose.Types.ObjectId(personnelUser.id),
    changedAt: new Date(),
  });

  await doc.save();
  const populated = await fetchPopulatedById(doc._id.toString());
  const dto = toEmergencyDto(populated);
  emitEmergencyUpdated(dto, {
    notificationTitle: `SOS ${EMERGENCY_STATUS_LABELS[dto.status]}: ${dto.alertCode}`,
    notificationMessage: `${personnelUser.name}: ${input.note}`,
  });
  await createNotificationForUser({
    recipientId: dto.senior.id,
    category: "emergency",
    title: `SOS ${EMERGENCY_STATUS_LABELS[dto.status]}: ${dto.alertCode}`,
    message: `${personnelUser.name}: ${input.note}`,
    linkPath: "/senior",
    entityId: dto.id,
  });
  return dto;
}

export async function updateEmergencyAdminStatus(
  emergencyId: string,
  input: EmergencyAdminStatusInput,
  adminUser: PublicUser
): Promise<EmergencyDto> {
  assertValidObjectId(emergencyId, "emergency ID");

  const doc = await Emergency.findById(emergencyId);
  if (!doc) {
    throw new AppError(404, "Emergency alert not found", "EMERGENCY_NOT_FOUND");
  }

  if (doc.status === "resolved" || doc.status === "cancelled") {
    throw new AppError(
      400,
      `Cannot modify an emergency that is already '${doc.status}'`,
      "INVALID_TRANSITION"
    );
  }

  if (input.status === "acknowledged" && doc.status !== "triggered") {
    throw new AppError(
      400,
      `Cannot acknowledge an emergency in '${doc.status}' status`,
      "INVALID_TRANSITION"
    );
  }

  doc.status = input.status;
  if (input.resolutionNote && input.resolutionNote.length > 0) {
    doc.resolutionNote = input.resolutionNote;
  } else if (input.status === "resolved" && input.note && !doc.resolutionNote) {
    doc.resolutionNote = input.note;
  }

  const defaultNotes: Record<EmergencyAdminStatusInput["status"], string> = {
    acknowledged: "Emergency alert acknowledged by coordinator",
    resolved: "Emergency assistance marked as resolved by administrator",
    cancelled: "Emergency alert cancelled by administrator",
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
  const dto = toEmergencyDto(populated);
  emitEmergencyUpdated(dto, {
    notificationTitle: `SOS ${EMERGENCY_STATUS_LABELS[dto.status]}: ${dto.alertCode}`,
    notificationMessage:
      input.note && input.note.length > 0
        ? input.note
        : defaultNotes[input.status],
  });
  return dto;
}

export async function cancelEmergencyBySenior(
  emergencyId: string,
  input: EmergencySeniorCancelInput,
  seniorUser: PublicUser
): Promise<EmergencyDto> {
  assertValidObjectId(emergencyId, "emergency ID");

  const doc = await Emergency.findById(emergencyId);
  if (!doc) {
    throw new AppError(404, "Emergency alert not found", "EMERGENCY_NOT_FOUND");
  }

  if (doc.senior.toString() !== seniorUser.id) {
    throw new AppError(
      403,
      "You can only cancel your own emergency alerts",
      "FORBIDDEN"
    );
  }

  if (
    doc.status === "assistance_provided" ||
    doc.status === "resolved" ||
    doc.status === "cancelled"
  ) {
    throw new AppError(
      400,
      `Cannot cancel an emergency in '${doc.status}' status`,
      "INVALID_TRANSITION"
    );
  }

  doc.status = "cancelled";
  const note =
    input.note && input.note.length > 0
      ? input.note
      : `Cancelled by ${seniorUser.name}`;
  doc.statusHistory.push({
    status: "cancelled",
    note,
    changedBy: new mongoose.Types.ObjectId(seniorUser.id),
    changedAt: new Date(),
  });

  await doc.save();
  const populated = await fetchPopulatedById(doc._id.toString());
  const dto = toEmergencyDto(populated);
  emitEmergencyUpdated(dto, {
    notificationTitle: `SOS Cancelled: ${dto.alertCode}`,
    notificationMessage: note,
  });
  return dto;
}
