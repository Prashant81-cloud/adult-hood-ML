import crypto from "node:crypto";
import mongoose from "mongoose";
import type {
  AdminSeniorWellnessOverview,
  AdminWellnessMonitoringData,
  AssignWellnessEscalationInput,
  EvaluateMissedCheckInsInput,
  GrievanceUserSummary,
  PersonnelWellnessFollowUpInput,
  PublicUser,
  SeniorWellnessSummary,
  SubmitWellnessCheckInInput,
  UpdateReminderConfigInput,
  UpdateWellnessEscalationStatusInput,
  WellnessCheckIn as WellnessCheckInDto,
  WellnessEscalation as WellnessEscalationDto,
  WellnessEvaluationResultData,
  WellnessReminderConfig as WellnessReminderConfigDto,
  WellnessState,
} from "@adulthood/shared";
import { User } from "../../models/User.js";
import {
  emitWellnessEscalationCreated,
  emitWellnessEscalationUpdated,
} from "../../realtime/socket.js";
import { AppError } from "../../utils/errors.js";
import {
  createNotificationForUser,
  createNotificationsForRole,
} from "../notifications/notification.service.js";
import {
  WellnessCheckIn,
  WellnessEscalation,
  WellnessReminderConfig,
  type WellnessCheckInDocument,
  type WellnessEscalationDocument,
  type WellnessReminderConfigDocument,
} from "./wellness.model.js";
import type { PopulatedWellnessUserRef } from "./wellness.types.js";

const ESCALATION_POPULATE = [
  { path: "senior", select: "name email role" },
  { path: "assignedPersonnel", select: "name email role" },
  { path: "assignedBy", select: "name email role" },
  { path: "escalationHistory.changedBy", select: "name email role" },
];

function assertValidObjectId(id: string, label = "ID"): void {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, `Invalid ${label}`, "INVALID_ID");
  }
}

function isPopulatedUser(value: unknown): value is PopulatedWellnessUserRef {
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

export function getLocalDateString(
  date: Date = new Date(),
  timeZone = "Asia/Kolkata"
): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function shiftDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return shifted.toISOString().slice(0, 10);
}

function generateWellnessAlertCode(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `WEL-${y}${m}${d}-${suffix}`;
}

function toCheckInDto(doc: WellnessCheckInDocument): WellnessCheckInDto {
  const senior = mapUserRef(doc.senior);
  if (!senior) {
    throw new AppError(500, "Check-in senior reference missing", "DATA_ERROR");
  }

  return {
    id: doc._id.toString(),
    senior,
    checkInDate: doc.checkInDate,
    mood: doc.mood,
    medicinesTaken: doc.medicinesTaken,
    needsAssistance: doc.needsAssistance,
    wantsContact: doc.wantsContact,
    notes: doc.notes ?? "",
    wellnessState: doc.wellnessState,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toReminderConfigDto(
  doc: WellnessReminderConfigDocument
): WellnessReminderConfigDto {
  return {
    id: doc._id.toString(),
    seniorId: doc.senior.toString(),
    enabled: doc.enabled,
    reminderTime: doc.reminderTime,
    timezone: doc.timezone,
    graceHours: doc.graceHours,
    escalationThresholdDays: doc.escalationThresholdDays,
    consecutiveMissedDays: doc.consecutiveMissedDays,
    lastCheckInDate: doc.lastCheckInDate ?? null,
    lastEvaluatedDate: doc.lastEvaluatedDate ?? null,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toEscalationDto(
  doc: WellnessEscalationDocument
): WellnessEscalationDto {
  const senior = mapUserRef(doc.senior);
  if (!senior) {
    throw new AppError(
      500,
      "Escalation senior reference missing",
      "DATA_ERROR"
    );
  }

  return {
    id: doc._id.toString(),
    alertCode: doc.alertCode,
    senior,
    reason: doc.reason,
    missedDaysCount: doc.missedDaysCount,
    missedDates: doc.missedDates ?? [],
    status: doc.status,
    assignedPersonnel: mapUserRef(doc.assignedPersonnel),
    assignedBy: mapUserRef(doc.assignedBy),
    assignedAt: doc.assignedAt ? doc.assignedAt.toISOString() : null,
    resolutionNote: doc.resolutionNote ?? null,
    escalationHistory: doc.escalationHistory.map((entry) => ({
      status: entry.status,
      note: entry.note,
      changedBy: mapUserRef(entry.changedBy) ?? senior,
      changedAt: entry.changedAt.toISOString(),
    })),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function ensureReminderConfig(
  seniorId: string
): Promise<WellnessReminderConfigDocument> {
  const existing = await WellnessReminderConfig.findOne({ senior: seniorId });
  if (existing) return existing;

  try {
    return await WellnessReminderConfig.create({ senior: seniorId });
  } catch (err) {
    const isDuplicate =
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: unknown }).code === 11000;
    if (isDuplicate) {
      const retry = await WellnessReminderConfig.findOne({ senior: seniorId });
      if (retry) return retry;
    }
    throw err;
  }
}

function deriveWellnessState(input: SubmitWellnessCheckInInput): WellnessState {
  if (input.wantsContact || input.needsAssistance) {
    return "follow_up_requested";
  }
  if (input.mood === "unwell" || input.medicinesTaken === "no") {
    return "attention_needed";
  }
  return "well";
}

function computeStreakDays(
  historyDates: string[],
  referenceDate: string
): number {
  const dateSet = new Set(historyDates);
  let cursor = dateSet.has(referenceDate)
    ? referenceDate
    : shiftDateString(referenceDate, -1);
  let streak = 0;

  while (dateSet.has(cursor)) {
    streak += 1;
    cursor = shiftDateString(cursor, -1);
  }
  return streak;
}

function deriveOverallStatus(options: {
  checkedInToday: boolean;
  todayCheckIn: WellnessCheckInDto | null;
  consecutiveMissedDays: number;
  hasRepeatedMissedEscalation: boolean;
}): "checked_in" | "pending" | "missed" | "escalated" | "attention_needed" {
  if (options.hasRepeatedMissedEscalation) {
    return "escalated";
  }
  if (!options.checkedInToday && options.consecutiveMissedDays > 0) {
    return "missed";
  }
  if (
    options.checkedInToday &&
    options.todayCheckIn &&
    options.todayCheckIn.wellnessState !== "well"
  ) {
    return "attention_needed";
  }
  if (options.checkedInToday) {
    return "checked_in";
  }
  return "pending";
}

async function createEscalationRecord(params: {
  seniorId: string;
  actorId: string;
  reason: WellnessEscalationDto["reason"];
  missedDaysCount: number;
  missedDates: string[];
  note: string;
}): Promise<WellnessEscalationDto> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const created = await WellnessEscalation.create({
        alertCode: generateWellnessAlertCode(),
        senior: params.seniorId,
        reason: params.reason,
        missedDaysCount: params.missedDaysCount,
        missedDates: params.missedDates,
        status: "open",
        escalationHistory: [
          {
            status: "open",
            note: params.note,
            changedBy: params.actorId,
            changedAt: new Date(),
          },
        ],
      });

      const populated = await WellnessEscalation.findById(created._id).populate(
        ESCALATION_POPULATE
      );
      if (!populated) {
        throw new AppError(500, "Failed to load wellness alert", "DATA_ERROR");
      }
      const dto = toEscalationDto(populated);
      emitWellnessEscalationCreated(dto);
      await createNotificationsForRole({
        role: "admin",
        category: "wellness",
        title: `Wellness Alert: ${dto.alertCode}`,
        message: params.note,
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
      if (!isDuplicate || attempt === 2) {
        throw err;
      }
    }
  }

  throw new AppError(500, "Failed to generate wellness alert code", "INTERNAL_ERROR");
}

export async function submitDailyCheckIn(
  input: SubmitWellnessCheckInInput,
  seniorUser: PublicUser
): Promise<SeniorWellnessSummary> {
  const config = await ensureReminderConfig(seniorUser.id);
  const targetDate =
    input.checkInDate ?? getLocalDateString(new Date(), config.timezone);

  const existing = await WellnessCheckIn.findOne({
    senior: seniorUser.id,
    checkInDate: targetDate,
  });

  if (existing) {
    throw new AppError(
      409,
      `You have already completed your wellness check-in for ${targetDate}`,
      "CHECKIN_ALREADY_SUBMITTED"
    );
  }

  const wellnessState = deriveWellnessState(input);

  await WellnessCheckIn.create({
    senior: seniorUser.id,
    checkInDate: targetDate,
    mood: input.mood,
    medicinesTaken: input.medicinesTaken,
    needsAssistance: input.needsAssistance,
    wantsContact: input.wantsContact,
    notes: input.notes,
    wellnessState,
  });

  config.consecutiveMissedDays = 0;
  if (!config.lastCheckInDate || targetDate > config.lastCheckInDate) {
    config.lastCheckInDate = targetDate;
  }
  await config.save();

  if (input.needsAssistance || input.wantsContact) {
    const existingFollowUp = await WellnessEscalation.findOne({
      senior: seniorUser.id,
      reason: "assistance_requested",
      status: { $ne: "resolved" },
    });

    if (!existingFollowUp) {
      const reasons: string[] = [];
      if (input.needsAssistance) reasons.push("requested assistance");
      if (input.wantsContact) reasons.push("asked for someone to contact them");

      await createEscalationRecord({
        seniorId: seniorUser.id,
        actorId: seniorUser.id,
        reason: "assistance_requested",
        missedDaysCount: 0,
        missedDates: [],
        note: `Daily check-in (${targetDate}): senior ${reasons.join(" and ")}.${
          input.notes ? ` Note: ${input.notes}` : ""
        }`,
      });
    }
  }

  return getSeniorWellnessSummary(seniorUser);
}

export async function getSeniorWellnessSummary(
  seniorUser: PublicUser
): Promise<SeniorWellnessSummary> {
  const config = await ensureReminderConfig(seniorUser.id);
  const todayDate = getLocalDateString(new Date(), config.timezone);

  const checkIns = await WellnessCheckIn.find({ senior: seniorUser.id })
    .sort({ checkInDate: -1 })
    .limit(30)
    .populate("senior", "name email role");

  const history = checkIns.map(toCheckInDto);
  const todayCheckIn =
    history.find((item) => item.checkInDate === todayDate) ?? null;

  const activeEscalationDoc = await WellnessEscalation.findOne({
    senior: seniorUser.id,
    status: { $ne: "resolved" },
  })
    .sort({ createdAt: -1 })
    .populate(ESCALATION_POPULATE);

  const activeEscalation = activeEscalationDoc
    ? toEscalationDto(activeEscalationDoc)
    : null;

  const streakDays = computeStreakDays(
    history.map((item) => item.checkInDate),
    todayDate
  );

  const overallStatus = deriveOverallStatus({
    checkedInToday: Boolean(todayCheckIn),
    todayCheckIn,
    consecutiveMissedDays: config.consecutiveMissedDays,
    hasRepeatedMissedEscalation:
      activeEscalation?.reason === "repeated_missed_checkins",
  });

  return {
    todayDate,
    checkedInToday: Boolean(todayCheckIn),
    todayCheckIn,
    streakDays,
    consecutiveMissedDays: config.consecutiveMissedDays,
    overallStatus,
    reminderConfig: toReminderConfigDto(config),
    history,
    activeEscalation,
  };
}

export async function updateReminderConfig(
  seniorId: string,
  input: UpdateReminderConfigInput
): Promise<WellnessReminderConfigDto> {
  assertValidObjectId(seniorId, "senior ID");
  const senior = await User.findOne({ _id: seniorId, role: "senior" }).select(
    "_id"
  );
  if (!senior) {
    throw new AppError(404, "Senior account not found", "USER_NOT_FOUND");
  }

  const config = await ensureReminderConfig(seniorId);

  if (input.enabled !== undefined) config.enabled = input.enabled;
  if (input.reminderTime !== undefined) config.reminderTime = input.reminderTime;
  if (input.graceHours !== undefined) config.graceHours = input.graceHours;
  if (input.escalationThresholdDays !== undefined) {
    config.escalationThresholdDays = input.escalationThresholdDays;
  }

  await config.save();
  return toReminderConfigDto(config);
}

export async function evaluateMissedCheckIns(
  input: EvaluateMissedCheckInsInput,
  adminUser: PublicUser
): Promise<WellnessEvaluationResultData> {
  const referenceDate =
    input.referenceDate ?? getLocalDateString(new Date(), "Asia/Kolkata");
  const seniors = await User.find({ role: "senior", status: "active" })
    .select("name email role createdAt")
    .sort({ name: 1 });

  let missedDetected = 0;
  const escalationsTriggeredOrUpdated: WellnessEscalationDto[] = [];

  for (const senior of seniors) {
    const seniorId = senior._id.toString();
    const config = await ensureReminderConfig(seniorId);

    if (!config.enabled) {
      config.consecutiveMissedDays = 0;
      config.lastEvaluatedDate = referenceDate;
      await config.save();
      continue;
    }

    const recentCheckIns = await WellnessCheckIn.find({ senior: seniorId })
      .sort({ checkInDate: 1 })
      .select("checkInDate");
    const checkedInDates = new Set(recentCheckIns.map((c) => c.checkInDate));

    const createdDateStr = getLocalDateString(senior.createdAt, config.timezone);
    const earliestCheckInStr =
      recentCheckIns.length > 0 ? recentCheckIns[0].checkInDate : createdDateStr;
    const effectiveStart =
      earliestCheckInStr < createdDateStr ? earliestCheckInStr : createdDateStr;

    const missedDates: string[] = [];
    for (let offset = 1; offset <= 14; offset++) {
      const checkDate = shiftDateString(referenceDate, -offset);
      if (checkDate < effectiveStart) {
        break;
      }
      if (checkedInDates.has(checkDate)) {
        break;
      }
      missedDates.push(checkDate);
    }

    const missedDaysCount = missedDates.length;
    config.consecutiveMissedDays = missedDaysCount;
    config.lastEvaluatedDate = referenceDate;
    await config.save();

    if (missedDaysCount > 0) {
      missedDetected += 1;
    }

    if (missedDaysCount >= config.escalationThresholdDays) {
      const existing = await WellnessEscalation.findOne({
        senior: seniorId,
        reason: { $in: ["missed_checkin", "repeated_missed_checkins"] },
        status: { $ne: "resolved" },
      });

      if (existing) {
        const needsUpdate =
          existing.missedDaysCount !== missedDaysCount ||
          existing.reason !== "repeated_missed_checkins";

        if (needsUpdate) {
          existing.reason = "repeated_missed_checkins";
          existing.missedDaysCount = missedDaysCount;
          existing.missedDates = missedDates;
          existing.escalationHistory.push({
            status: existing.status,
            note: `Repeated missed check-ins updated: ${missedDaysCount} consecutive day(s) missed (${missedDates.join(", ")}). Not classified as a medical emergency.`,
            changedBy: new mongoose.Types.ObjectId(adminUser.id),
            changedAt: new Date(),
          });
          await existing.save();

          const populated = await WellnessEscalation.findById(
            existing._id
          ).populate(ESCALATION_POPULATE);
          if (populated) {
            const dto = toEscalationDto(populated);
            emitWellnessEscalationUpdated(dto, {
              notificationTitle: `Wellness Escalation Updated: ${dto.alertCode}`,
              notificationMessage: `${senior.name} has now missed ${missedDaysCount} consecutive wellness check-ins.`,
            });
            escalationsTriggeredOrUpdated.push(dto);
          }
        }
      } else {
        const dto = await createEscalationRecord({
          seniorId,
          actorId: adminUser.id,
          reason:
            missedDaysCount >= 2 ? "repeated_missed_checkins" : "missed_checkin",
          missedDaysCount,
          missedDates,
          note: `Missed ${missedDaysCount} consecutive daily wellness check-in(s): ${missedDates.join(", ")}. Flagged for non-emergency wellness follow-up.`,
        });
        escalationsTriggeredOrUpdated.push(dto);
      }
    }
  }

  return {
    referenceDate,
    evaluatedSeniors: seniors.length,
    missedDetected,
    escalationsTriggeredOrUpdated,
  };
}

export async function getAdminWellnessMonitoring(
  referenceDateParam?: string
): Promise<AdminWellnessMonitoringData> {
  const referenceDate =
    referenceDateParam && /^\d{4}-\d{2}-\d{2}$/.test(referenceDateParam)
      ? referenceDateParam
      : getLocalDateString(new Date(), "Asia/Kolkata");

  const seniors = await User.find({ role: "senior", status: "active" })
    .select("name email role")
    .sort({ name: 1 });

  const escalationDocs = await WellnessEscalation.find()
    .sort({ createdAt: -1 })
    .populate(ESCALATION_POPULATE);
  const escalations = escalationDocs
    .filter((doc) => Boolean(mapUserRef(doc.senior)))
    .map(toEscalationDto);

  const seniorOverviews: AdminSeniorWellnessOverview[] = [];
  let checkedInTodayCount = 0;
  let attentionNeededCount = 0;
  let missedOrEscalatedCount = 0;

  for (const senior of seniors) {
    const seniorId = senior._id.toString();
    const config = await ensureReminderConfig(seniorId);

    const latestDoc = await WellnessCheckIn.findOne({ senior: seniorId })
      .sort({ checkInDate: -1 })
      .populate("senior", "name email role");
    const latestCheckIn = latestDoc ? toCheckInDto(latestDoc) : null;
    const checkedInToday = latestCheckIn?.checkInDate === referenceDate;

    const activeEscalation =
      escalations.find(
        (e) => e.senior.id === seniorId && e.status !== "resolved"
      ) ?? null;

    const overallStatus = deriveOverallStatus({
      checkedInToday,
      todayCheckIn: checkedInToday ? latestCheckIn : null,
      consecutiveMissedDays: config.consecutiveMissedDays,
      hasRepeatedMissedEscalation:
        activeEscalation?.reason === "repeated_missed_checkins",
    });

    if (checkedInToday) checkedInTodayCount += 1;
    if (overallStatus === "attention_needed") attentionNeededCount += 1;
    if (overallStatus === "missed" || overallStatus === "escalated") {
      missedOrEscalatedCount += 1;
    }

    seniorOverviews.push({
      senior: {
        id: seniorId,
        name: senior.name,
        email: senior.email,
        role: senior.role,
      },
      checkedInToday,
      latestCheckIn,
      consecutiveMissedDays: config.consecutiveMissedDays,
      overallStatus,
      reminderConfig: toReminderConfigDto(config),
      activeEscalationId: activeEscalation?.id ?? null,
    });
  }

  return {
    referenceDate,
    seniors: seniorOverviews,
    escalations,
    summary: {
      totalSeniors: seniors.length,
      checkedInToday: checkedInTodayCount,
      attentionNeeded: attentionNeededCount,
      missedOrEscalated: missedOrEscalatedCount,
      openEscalations: escalations.filter((e) => e.status !== "resolved").length,
    },
  };
}

export async function assignWellnessEscalation(
  escalationId: string,
  input: AssignWellnessEscalationInput,
  adminUser: PublicUser
): Promise<WellnessEscalationDto> {
  assertValidObjectId(escalationId, "escalation ID");
  assertValidObjectId(input.personnelId, "personnel ID");

  const doc = await WellnessEscalation.findById(escalationId);
  if (!doc) {
    throw new AppError(404, "Wellness escalation not found", "NOT_FOUND");
  }
  if (doc.status === "resolved") {
    throw new AppError(
      400,
      "Cannot assign a resolved wellness escalation",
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
  doc.escalationHistory.push({
    status: "assigned",
    note:
      input.note && input.note.length > 0
        ? input.note
        : `Assigned wellness follow-up to ${personnel.name}`,
    changedBy: new mongoose.Types.ObjectId(adminUser.id),
    changedAt: new Date(),
  });

  await doc.save();
  const populated = await WellnessEscalation.findById(doc._id).populate(
    ESCALATION_POPULATE
  );
  if (!populated) {
    throw new AppError(500, "Failed to load escalation", "DATA_ERROR");
  }

  const dto = toEscalationDto(populated);
  emitWellnessEscalationUpdated(dto, {
    notifyPersonnel: true,
    notificationTitle: `Wellness Follow-Up Assigned: ${dto.alertCode}`,
    notificationMessage: `Please check in on ${dto.senior.name}.`,
  });
  await createNotificationForUser({
    recipientId: personnel._id.toString(),
    category: "wellness",
    title: `Wellness Follow-Up: ${dto.alertCode}`,
    message: `Assigned to check in on ${dto.senior.name}.`,
    linkPath: "/personnel",
    entityId: dto.id,
  });
  return dto;
}

export async function updateWellnessEscalationStatus(
  escalationId: string,
  input: UpdateWellnessEscalationStatusInput,
  adminUser: PublicUser
): Promise<WellnessEscalationDto> {
  assertValidObjectId(escalationId, "escalation ID");

  const doc = await WellnessEscalation.findById(escalationId);
  if (!doc) {
    throw new AppError(404, "Wellness escalation not found", "NOT_FOUND");
  }
  if (doc.status === "resolved") {
    throw new AppError(
      400,
      "Wellness escalation is already resolved",
      "INVALID_TRANSITION"
    );
  }
  if (input.status === "acknowledged" && doc.status !== "open") {
    throw new AppError(
      400,
      `Cannot acknowledge an escalation in '${doc.status}' status`,
      "INVALID_TRANSITION"
    );
  }

  doc.status = input.status;
  if (input.resolutionNote && input.resolutionNote.length > 0) {
    doc.resolutionNote = input.resolutionNote;
  } else if (input.status === "resolved" && input.note && !doc.resolutionNote) {
    doc.resolutionNote = input.note;
  }

  doc.escalationHistory.push({
    status: input.status,
    note:
      input.note && input.note.length > 0
        ? input.note
        : input.status === "acknowledged"
          ? "Wellness alert acknowledged by administrator"
          : "Wellness escalation resolved by administrator",
    changedBy: new mongoose.Types.ObjectId(adminUser.id),
    changedAt: new Date(),
  });

  await doc.save();
  const populated = await WellnessEscalation.findById(doc._id).populate(
    ESCALATION_POPULATE
  );
  if (!populated) {
    throw new AppError(500, "Failed to load escalation", "DATA_ERROR");
  }
  const dto = toEscalationDto(populated);
  emitWellnessEscalationUpdated(dto);
  return dto;
}

export async function listPersonnelWellnessFollowUps(
  personnelUser: PublicUser
): Promise<WellnessEscalationDto[]> {
  const docs = await WellnessEscalation.find({
    assignedPersonnel: personnelUser.id,
  })
    .sort({ createdAt: -1 })
    .populate(ESCALATION_POPULATE);

  return docs
    .filter((doc) => Boolean(mapUserRef(doc.senior)))
    .map(toEscalationDto);
}

export async function submitPersonnelWellnessFollowUp(
  escalationId: string,
  input: PersonnelWellnessFollowUpInput,
  personnelUser: PublicUser
): Promise<WellnessEscalationDto> {
  assertValidObjectId(escalationId, "escalation ID");

  const doc = await WellnessEscalation.findById(escalationId);
  if (!doc) {
    throw new AppError(404, "Wellness escalation not found", "NOT_FOUND");
  }
  if (
    !doc.assignedPersonnel ||
    doc.assignedPersonnel.toString() !== personnelUser.id
  ) {
    throw new AppError(
      403,
      "You are not assigned to this wellness follow-up",
      "FORBIDDEN"
    );
  }
  if (doc.status !== "assigned" && doc.status !== "in_progress") {
    throw new AppError(
      400,
      `Cannot update follow-up in '${doc.status}' status`,
      "INVALID_TRANSITION"
    );
  }

  doc.status = input.status;
  if (input.status === "resolved") {
    doc.resolutionNote = input.note;
  }
  doc.escalationHistory.push({
    status: input.status,
    note: input.note,
    changedBy: new mongoose.Types.ObjectId(personnelUser.id),
    changedAt: new Date(),
  });

  await doc.save();
  const populated = await WellnessEscalation.findById(doc._id).populate(
    ESCALATION_POPULATE
  );
  if (!populated) {
    throw new AppError(500, "Failed to load escalation", "DATA_ERROR");
  }
  const dto = toEscalationDto(populated);
  emitWellnessEscalationUpdated(dto, {
    notificationTitle: `Wellness Follow-Up ${
      input.status === "resolved" ? "Resolved" : "Updated"
    }: ${dto.alertCode}`,
    notificationMessage: `${personnelUser.name}: ${input.note}`,
  });
  return dto;
}
