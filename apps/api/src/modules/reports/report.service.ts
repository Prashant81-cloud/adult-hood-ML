import mongoose from "mongoose";
import type {
  CreateSafetyReportInput,
  InvestigateSafetyReportInput,
  PublicUser,
  SafetyReport,
} from "@adulthood/shared";
import { User } from "../../models/User.js";
import {
  emitSafetyReportCreated,
  emitSafetyReportUpdated,
} from "../../realtime/socket.js";
import { AppError } from "../../utils/errors.js";
import {
  assertValidObjectId,
  generateTrackingCode,
  isPopulatedUserDoc,
  mapUserSummary,
} from "../../utils/mongoose.js";
import {
  decryptFieldAtRest,
  encryptFieldAtRest,
} from "../../utils/secrets.js";
import {
  createNotificationForUser,
  createNotificationsForRole,
} from "../notifications/notification.service.js";
import {
  SafetyReportModel,
  type SafetyReportDocument,
} from "./report.model.js";

const POPULATE_FIELDS = [
  { path: "senior", select: "name email role" },
  { path: "assignedInvestigator", select: "name email role" },
  { path: "auditHistory.actor", select: "name email role" },
];

function toReportDto(
  doc: SafetyReportDocument,
  viewerRole: PublicUser["role"]
): SafetyReport {
  const senior = mapUserSummary(doc.senior);
  if (!senior) {
    throw new AppError(500, "Report senior reference missing", "DATA_ERROR");
  }

  const isPrivilegedInvestigator =
    viewerRole === "admin" || viewerRole === "personnel";

  const decryptedNotes = doc.investigationNotes
    ? decryptFieldAtRest(doc.investigationNotes)
    : null;
  const decryptedResolution = doc.resolutionSummary
    ? decryptFieldAtRest(doc.resolutionSummary)
    : null;

  return {
    id: doc._id.toString(),
    reportCode: doc.reportCode,
    category: doc.category,
    subject: doc.subject,
    description: decryptFieldAtRest(doc.description),
    incidentLocation: doc.incidentLocation
      ? decryptFieldAtRest(doc.incidentLocation)
      : "",
    suspectedParty: doc.suspectedParty
      ? decryptFieldAtRest(doc.suspectedParty)
      : "",
    confidential: doc.confidential,
    status: doc.status,
    senior,
    assignedInvestigator: isPrivilegedInvestigator
      ? mapUserSummary(doc.assignedInvestigator)
      : null,
    // Confidential internal investigation notes are restricted to authorized admin/investigator only.
    investigationNotes: isPrivilegedInvestigator ? decryptedNotes : null,
    resolutionSummary: decryptedResolution,
    auditHistory: doc.auditHistory.map((entry) => ({
      action: entry.action,
      status: entry.status,
      note: isPrivilegedInvestigator
        ? entry.note
        : `Report status updated to ${entry.status.replace("_", " ")}`,
      actor: isPrivilegedInvestigator
        ? (mapUserSummary(entry.actor) ?? senior)
        : {
            id: "confidential-team",
            name: "Safety Review Team",
            email: "",
            role: "admin",
          },
      timestamp: entry.timestamp.toISOString(),
    })),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function fetchPopulated(id: string): Promise<SafetyReportDocument> {
  assertValidObjectId(id, "report ID");
  const doc = await SafetyReportModel.findById(id).populate(POPULATE_FIELDS);
  if (!doc) {
    throw new AppError(404, "Safety report not found", "NOT_FOUND");
  }
  return doc;
}

function assertActorCanAccessReport(
  doc: SafetyReportDocument,
  actor: PublicUser
): void {
  if (actor.role === "admin") return;

  if (actor.role === "senior") {
    const seniorId = isPopulatedUserDoc(doc.senior)
      ? doc.senior._id.toString()
      : String(doc.senior);
    if (seniorId !== actor.id) {
      throw new AppError(
        403,
        "You can only access your own confidential reports",
        "FORBIDDEN"
      );
    }
    return;
  }

  if (actor.role === "personnel") {
    const investigatorId = doc.assignedInvestigator
      ? isPopulatedUserDoc(doc.assignedInvestigator)
        ? doc.assignedInvestigator._id.toString()
        : String(doc.assignedInvestigator)
      : null;
    if (!investigatorId || investigatorId !== actor.id) {
      throw new AppError(
        403,
        "Access to confidential abuse/fraud reports is restricted",
        "FORBIDDEN"
      );
    }
    return;
  }

  // Ordinary volunteers are strictly forbidden from accessing any abuse/fraud report.
  throw new AppError(
    403,
    "Access to confidential abuse/fraud reports is restricted",
    "FORBIDDEN"
  );
}

export async function createSafetyReport(
  input: CreateSafetyReportInput,
  seniorUser: PublicUser
): Promise<SafetyReport> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const created = await SafetyReportModel.create({
        reportCode: generateTrackingCode("RPT"),
        category: input.category,
        subject: input.subject,
        description: encryptFieldAtRest(input.description),
        incidentLocation: input.incidentLocation
          ? encryptFieldAtRest(input.incidentLocation)
          : "",
        suspectedParty: input.suspectedParty
          ? encryptFieldAtRest(input.suspectedParty)
          : "",
        confidential: input.confidential,
        status: "submitted",
        senior: seniorUser.id,
        auditHistory: [
          {
            action: "report_submitted",
            status: "submitted",
            note: "Confidential report submitted by senior citizen",
            actor: seniorUser.id,
            timestamp: new Date(),
          },
        ],
      });

      const populated = await fetchPopulated(created._id.toString());
      const adminReport = toReportDto(populated, "admin");
      emitSafetyReportCreated(adminReport);
      await createNotificationsForRole({
        role: "admin",
        category: "safety_report",
        title: `Confidential Report: ${adminReport.reportCode}`,
        message: `A confidential ${adminReport.category.replace("_", " ")} report was submitted.`,
        linkPath: "/admin",
        entityId: adminReport.id,
      });
      return toReportDto(populated, "senior");
    } catch (err) {
      const isDuplicate =
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: unknown }).code === 11000;
      if (!isDuplicate || attempt === 2) throw err;
    }
  }

  throw new AppError(500, "Failed to generate report code", "INTERNAL_ERROR");
}

export async function listSafetyReports(
  actor: PublicUser
): Promise<SafetyReport[]> {
  const query: Record<string, unknown> = {};

  if (actor.role === "senior") {
    query.senior = actor.id;
  } else if (actor.role === "personnel") {
    query.assignedInvestigator = actor.id;
  } else if (actor.role !== "admin") {
    throw new AppError(
      403,
      "Access to confidential abuse/fraud reports is restricted",
      "FORBIDDEN"
    );
  }

  const docs = await SafetyReportModel.find(query)
    .sort({ createdAt: -1 })
    .populate(POPULATE_FIELDS);
  return docs
    .filter((doc) => Boolean(mapUserSummary(doc.senior)))
    .map((doc) => toReportDto(doc, actor.role));
}

export async function getSafetyReportById(
  id: string,
  actor: PublicUser
): Promise<SafetyReport> {
  const doc = await fetchPopulated(id);
  assertActorCanAccessReport(doc, actor);
  return toReportDto(doc, actor.role);
}

export async function investigateSafetyReport(
  id: string,
  input: InvestigateSafetyReportInput,
  actor: PublicUser
): Promise<SafetyReport> {
  if (actor.role !== "admin" && actor.role !== "personnel") {
    throw new AppError(403, "Forbidden", "FORBIDDEN");
  }

  assertValidObjectId(id, "report ID");
  const doc = await SafetyReportModel.findById(id);
  if (!doc) {
    throw new AppError(404, "Safety report not found", "NOT_FOUND");
  }

  if (actor.role === "personnel") {
    if (
      !doc.assignedInvestigator ||
      doc.assignedInvestigator.toString() !== actor.id
    ) {
      throw new AppError(
        403,
        "You are not assigned to investigate this report",
        "FORBIDDEN"
      );
    }
    if (input.assignedInvestigatorId !== undefined) {
      throw new AppError(
        403,
        "Only administrators can assign report investigators",
        "FORBIDDEN"
      );
    }
  }

  if (doc.status === "closed") {
    throw new AppError(
      400,
      "Closed safety reports cannot be modified",
      "INVALID_TRANSITION"
    );
  }

  if (actor.role === "admin" && input.assignedInvestigatorId !== undefined) {
    if (input.assignedInvestigatorId) {
      assertValidObjectId(input.assignedInvestigatorId, "investigator ID");
      const investigator = await User.findOne({
        _id: input.assignedInvestigatorId,
        role: { $in: ["admin", "personnel"] },
        status: "active",
      }).select("_id");
      if (!investigator) {
        throw new AppError(
          404,
          "Authorized investigator not found",
          "USER_NOT_FOUND"
        );
      }
      doc.assignedInvestigator = investigator._id;
    } else {
      doc.assignedInvestigator = null;
    }
  }

  doc.status = input.status;
  if (input.investigationNotes !== undefined) {
    const trimmed = input.investigationNotes.trim();
    doc.investigationNotes = trimmed ? encryptFieldAtRest(trimmed) : null;
  }
  if (input.resolutionSummary !== undefined) {
    const trimmed = input.resolutionSummary.trim();
    doc.resolutionSummary = trimmed ? encryptFieldAtRest(trimmed) : null;
  }

  doc.auditHistory.push({
    action: `status_${input.status}`,
    status: input.status,
    note: input.note,
    actor: new mongoose.Types.ObjectId(actor.id),
    timestamp: new Date(),
  });

  await doc.save();
  const populated = await fetchPopulated(doc._id.toString());
  const adminDto = toReportDto(populated, "admin");
  const seniorSafeDto = toReportDto(populated, "senior");
  emitSafetyReportUpdated(adminDto, seniorSafeDto);
  await createNotificationForUser({
    recipientId: seniorSafeDto.senior.id,
    category: "safety_report",
    title: `Safety Report Updated: ${seniorSafeDto.reportCode}`,
    message: `Your confidential report status is now ${seniorSafeDto.status.replace("_", " ")}.`,
    linkPath: "/senior",
    entityId: seniorSafeDto.id,
  });
  if (
    actor.role === "admin" &&
    adminDto.assignedInvestigator &&
    input.assignedInvestigatorId
  ) {
    await createNotificationForUser({
      recipientId: adminDto.assignedInvestigator.id,
      category: "safety_report",
      title: `Assigned Investigation: ${adminDto.reportCode}`,
      message: "You have been assigned to a confidential safety report.",
      linkPath: "/personnel",
      entityId: adminDto.id,
    });
  }
  return toReportDto(populated, actor.role);
}
