import mongoose from "mongoose";
import type {
  AssignServiceRequestInput,
  AssistanceServiceRequest,
  CreateServiceRequestInput,
  PublicUser,
  RespondServiceAssignmentInput,
  ServiceStatus,
  ServiceType,
  UpdateServiceProgressInput,
} from "@adulthood/shared";
import { User } from "../../models/User.js";
import {
  emitServiceAssigned,
  emitServiceCreated,
  emitServiceUpdated,
} from "../../realtime/socket.js";
import { AppError } from "../../utils/errors.js";
import {
  assertValidObjectId,
  generateTrackingCode,
  isPopulatedUserDoc,
  mapUserSummary,
} from "../../utils/mongoose.js";
import { VolunteerProfileModel } from "../volunteers/volunteer.model.js";
import {
  createNotificationForUser,
  createNotificationsForRole,
} from "../notifications/notification.service.js";
import {
  ServiceRequestModel,
  type ServiceRequestDocument,
} from "./service.model.js";

const POPULATE_FIELDS = [
  { path: "senior", select: "name email role" },
  { path: "assignedTo", select: "name email role" },
  { path: "assignedBy", select: "name email role" },
  { path: "statusHistory.changedBy", select: "name email role" },
];

function toServiceDto(doc: ServiceRequestDocument): AssistanceServiceRequest {
  const senior = mapUserSummary(doc.senior);
  if (!senior) {
    throw new AppError(500, "Service senior reference missing", "DATA_ERROR");
  }

  return {
    id: doc._id.toString(),
    requestCode: doc.requestCode,
    serviceType: doc.serviceType,
    title: doc.title,
    description: doc.description,
    location: doc.location,
    preferredSchedule: doc.preferredSchedule ?? "",
    status: doc.status,
    senior,
    assignedTo: mapUserSummary(doc.assignedTo),
    assignedBy: mapUserSummary(doc.assignedBy),
    assignedAt: doc.assignedAt ? doc.assignedAt.toISOString() : null,
    completionNote: doc.completionNote ?? null,
    statusHistory: doc.statusHistory.map((entry) => ({
      status: entry.status,
      note: entry.note,
      changedBy: mapUserSummary(entry.changedBy) ?? senior,
      changedAt: entry.changedAt.toISOString(),
    })),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function fetchPopulated(id: string): Promise<ServiceRequestDocument> {
  assertValidObjectId(id, "service request ID");
  const doc = await ServiceRequestModel.findById(id).populate(POPULATE_FIELDS);
  if (!doc) {
    throw new AppError(404, "Service request not found", "NOT_FOUND");
  }
  return doc;
}

function assertActorCanView(
  doc: ServiceRequestDocument,
  actor: PublicUser
): void {
  if (actor.role === "admin") return;

  const seniorId = isPopulatedUserDoc(doc.senior)
    ? doc.senior._id.toString()
    : String(doc.senior);

  if (actor.role === "senior") {
    if (seniorId !== actor.id) {
      throw new AppError(
        403,
        "You can only view your own service requests",
        "FORBIDDEN"
      );
    }
    return;
  }

  if (actor.role === "volunteer" || actor.role === "personnel") {
    const assignedId = doc.assignedTo
      ? isPopulatedUserDoc(doc.assignedTo)
        ? doc.assignedTo._id.toString()
        : String(doc.assignedTo)
      : null;
    if (!assignedId || assignedId !== actor.id) {
      throw new AppError(
        403,
        "You can only view service requests assigned to you",
        "FORBIDDEN"
      );
    }
    return;
  }

  throw new AppError(403, "Forbidden", "FORBIDDEN");
}

export async function createServiceRequest(
  input: CreateServiceRequestInput,
  seniorUser: PublicUser
): Promise<AssistanceServiceRequest> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const created = await ServiceRequestModel.create({
        requestCode: generateTrackingCode("SRV"),
        serviceType: input.serviceType,
        title: input.title,
        description: input.description,
        location: input.location,
        preferredSchedule: input.preferredSchedule,
        status: "requested",
        senior: seniorUser.id,
        statusHistory: [
          {
            status: "requested",
            note: `Assistance request submitted by ${seniorUser.name}`,
            changedBy: seniorUser.id,
            changedAt: new Date(),
          },
        ],
      });

      const populated = await fetchPopulated(created._id.toString());
      const dto = toServiceDto(populated);
      emitServiceCreated(dto);
      await createNotificationsForRole({
        role: "admin",
        category: "service",
        title: `New Service Request: ${dto.requestCode}`,
        message: `${seniorUser.name} requested "${dto.title}".`,
        linkPath: "/admin",
        entityId: dto.id,
      });
      return dto;
    } catch (err) {
      const isDuplicate =
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: unknown }).code === 11000;
      if (!isDuplicate || attempt === 2) throw err;
    }
  }

  throw new AppError(500, "Failed to generate request code", "INTERNAL_ERROR");
}

export async function listServiceRequests(
  actor: PublicUser,
  filters: { status?: ServiceStatus; serviceType?: ServiceType }
): Promise<AssistanceServiceRequest[]> {
  const query: Record<string, unknown> = {};

  if (actor.role === "senior") {
    query.senior = actor.id;
  } else if (actor.role === "volunteer" || actor.role === "personnel") {
    query.assignedTo = actor.id;
  } else if (actor.role !== "admin") {
    throw new AppError(403, "Forbidden", "FORBIDDEN");
  }

  if (filters.status) query.status = filters.status;
  if (filters.serviceType) query.serviceType = filters.serviceType;

  const docs = await ServiceRequestModel.find(query)
    .sort({ createdAt: -1 })
    .populate(POPULATE_FIELDS);
  return docs.filter((doc) => Boolean(mapUserSummary(doc.senior))).map(toServiceDto);
}

export async function getServiceRequestById(
  id: string,
  actor: PublicUser
): Promise<AssistanceServiceRequest> {
  const doc = await fetchPopulated(id);
  assertActorCanView(doc, actor);
  return toServiceDto(doc);
}

export async function assignServiceRequest(
  id: string,
  input: AssignServiceRequestInput,
  adminUser: PublicUser
): Promise<AssistanceServiceRequest> {
  assertValidObjectId(id, "service request ID");
  assertValidObjectId(input.assigneeId, "assignee ID");

  const doc = await ServiceRequestModel.findById(id);
  if (!doc) {
    throw new AppError(404, "Service request not found", "NOT_FOUND");
  }

  if (doc.status !== "requested" && doc.status !== "assigned") {
    throw new AppError(
      400,
      `Cannot assign a service request in '${doc.status}' status`,
      "INVALID_TRANSITION"
    );
  }

  const assignee = await User.findOne({
    _id: input.assigneeId,
    role: { $in: ["volunteer", "personnel"] },
    status: "active",
  }).select("name email role");

  if (!assignee) {
    throw new AppError(
      404,
      "Active volunteer or support personnel not found",
      "ASSIGNEE_NOT_FOUND"
    );
  }

  if (assignee.role === "volunteer") {
    const profile = await VolunteerProfileModel.findOne({
      user: assignee._id,
    }).select("approvalStatus");

    if (!profile || profile.approvalStatus !== "approved") {
      throw new AppError(
        400,
        "Only approved volunteers can receive service assignments",
        "VOLUNTEER_NOT_APPROVED"
      );
    }
  }

  const previousAssigneeId = doc.assignedTo ? doc.assignedTo.toString() : null;

  doc.assignedTo = assignee._id;
  doc.assignedBy = new mongoose.Types.ObjectId(adminUser.id);
  doc.assignedAt = new Date();
  doc.status = "assigned";
  doc.statusHistory.push({
    status: "assigned",
    note:
      input.note && input.note.length > 0
        ? input.note
        : `Assigned to ${assignee.name} (${assignee.role})`,
    changedBy: new mongoose.Types.ObjectId(adminUser.id),
    changedAt: new Date(),
  });

  await doc.save();
  const populated = await fetchPopulated(doc._id.toString());
  const dto = toServiceDto(populated);
  emitServiceAssigned(dto, previousAssigneeId);
  await createNotificationForUser({
    recipientId: assignee._id.toString(),
    category: "service",
    title: `Service Assignment: ${dto.requestCode}`,
    message: `Assigned to assist ${dto.senior.name} (${dto.title}).`,
    linkPath: assignee.role === "volunteer" ? "/volunteer" : "/personnel",
    entityId: dto.id,
  });
  return dto;
}

export async function respondToServiceAssignment(
  id: string,
  input: RespondServiceAssignmentInput,
  actor: PublicUser
): Promise<AssistanceServiceRequest> {
  assertValidObjectId(id, "service request ID");

  const doc = await ServiceRequestModel.findById(id);
  if (!doc) {
    throw new AppError(404, "Service request not found", "NOT_FOUND");
  }

  if (!doc.assignedTo || doc.assignedTo.toString() !== actor.id) {
    throw new AppError(
      403,
      "You are not assigned to this service request",
      "FORBIDDEN"
    );
  }

  if (doc.status !== "assigned") {
    throw new AppError(
      400,
      `Cannot ${input.decision} a service request in '${doc.status}' status`,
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
          : `Accepted by ${actor.name}`,
      changedBy: new mongoose.Types.ObjectId(actor.id),
      changedAt: new Date(),
    });

    await doc.save();
    const populated = await fetchPopulated(doc._id.toString());
    const dto = toServiceDto(populated);
    emitServiceUpdated(dto);
    return dto;
  }

  // Declined: unassign and return to requested state for reassignment
  doc.status = "requested";
  doc.assignedTo = null;
  doc.assignedAt = null;
  doc.statusHistory.push({
    status: "requested",
    note: `Assignment declined by ${actor.name}: ${input.note!.trim()}`,
    changedBy: new mongoose.Types.ObjectId(actor.id),
    changedAt: new Date(),
  });

  await doc.save();
  const populated = await fetchPopulated(doc._id.toString());
  const dto = toServiceDto(populated);
  emitServiceUpdated(dto, actor.id);
  return dto;
}

export async function updateServiceProgress(
  id: string,
  input: UpdateServiceProgressInput,
  actor: PublicUser
): Promise<AssistanceServiceRequest> {
  assertValidObjectId(id, "service request ID");

  const doc = await ServiceRequestModel.findById(id);
  if (!doc) {
    throw new AppError(404, "Service request not found", "NOT_FOUND");
  }

  if (!doc.assignedTo || doc.assignedTo.toString() !== actor.id) {
    throw new AppError(
      403,
      "You are not assigned to this service request",
      "FORBIDDEN"
    );
  }

  if (doc.status !== "accepted" && doc.status !== "in_progress") {
    throw new AppError(
      400,
      `Cannot update progress in '${doc.status}' status`,
      "INVALID_TRANSITION"
    );
  }

  doc.status = input.status;
  if (input.completionNote && input.completionNote.length > 0) {
    doc.completionNote = input.completionNote;
  } else if (input.status === "completed" && !doc.completionNote) {
    doc.completionNote = input.note;
  }

  doc.statusHistory.push({
    status: input.status,
    note: input.note,
    changedBy: new mongoose.Types.ObjectId(actor.id),
    changedAt: new Date(),
  });

  await doc.save();
  const populated = await fetchPopulated(doc._id.toString());
  const dto = toServiceDto(populated);
  emitServiceUpdated(dto);
  await createNotificationForUser({
    recipientId: dto.senior.id,
    category: "service",
    title: `Service Updated: ${dto.requestCode}`,
    message: `Status updated to ${dto.status.replace("_", " ")}: ${input.note}`,
    linkPath: "/senior",
    entityId: dto.id,
  });
  return dto;
}

export async function cancelServiceRequest(
  id: string,
  actor: PublicUser
): Promise<AssistanceServiceRequest> {
  assertValidObjectId(id, "service request ID");

  const doc = await ServiceRequestModel.findById(id);
  if (!doc) {
    throw new AppError(404, "Service request not found", "NOT_FOUND");
  }

  if (actor.role === "senior" && doc.senior.toString() !== actor.id) {
    throw new AppError(
      403,
      "You can only cancel your own service requests",
      "FORBIDDEN"
    );
  }

  if (doc.status === "completed" || doc.status === "cancelled") {
    throw new AppError(
      400,
      `Cannot cancel a service request in '${doc.status}' status`,
      "INVALID_TRANSITION"
    );
  }

  const previousAssigneeId = doc.assignedTo ? doc.assignedTo.toString() : null;
  doc.status = "cancelled";
  doc.statusHistory.push({
    status: "cancelled",
    note: `Cancelled by ${actor.name}`,
    changedBy: new mongoose.Types.ObjectId(actor.id),
    changedAt: new Date(),
  });

  await doc.save();
  const populated = await fetchPopulated(doc._id.toString());
  const dto = toServiceDto(populated);
  emitServiceUpdated(dto, previousAssigneeId);
  return dto;
}
