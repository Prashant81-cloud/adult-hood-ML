import mongoose from "mongoose";
import {
  CONSENT_CATEGORIES,
  CONSENT_CATEGORY_METADATA,
  CONSENT_VERSION,
  DPDP_COMPLIANCE_NOTE,
  type AdminAuditAction,
  type AdminPrivacyOverviewData,
  type AdminReviewDataSubjectRequestInput,
  type ConsentCategory,
  type CreateDataSubjectRequestInput,
  type DataSubjectRequestDto,
  type PrivacyOverviewData,
  type PublicUser,
  type RetentionCleanupResult,
  type RetentionPolicyDto,
  type UpdateConsentsInput,
  type UpdateRetentionPolicyInput,
  type UserConsentState,
} from "@adulthood/shared";
import { AdminAuditLog } from "../../models/AdminAuditLog.js";
import { User } from "../../models/User.js";
import { AppError } from "../../utils/errors.js";
import {
  assertValidObjectId,
  generateTrackingCode,
  mapUserSummary,
} from "../../utils/mongoose.js";
import { Emergency } from "../emergency/emergency.model.js";
import { Grievance } from "../grievance/grievance.model.js";
import {
  HealthcareRequestModel,
  PrescriptionDocumentModel,
} from "../healthcare/healthcare.model.js";
import {
  IdentityDocumentModel,
  SeniorIdentityModel,
} from "../identity/identity.model.js";
import { extractIdentitySensitiveFields } from "../identity/identity.service.js";
import { IntegrationLogModel } from "../integrations/integration.model.js";
import { NotificationModel } from "../notifications/notification.model.js";
import { SafetyReportModel } from "../reports/report.model.js";
import { ServiceRequestModel } from "../services/service.model.js";
import {
  WelfareAssistanceRequestModel,
  WelfareDocumentModel,
} from "../welfare/welfare.model.js";
import { WellnessCheckIn } from "../wellness/wellness.model.js";
import {
  DataSubjectRequestModel,
  RetentionPolicyModel,
  UserConsentRecordModel,
  type DataSubjectRequestDocument,
  type RetentionPolicyDocument,
  type UserConsentRecordDocument,
} from "./privacy.model.js";

async function recordPrivacyAudit(params: {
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

async function ensureRetentionPolicy(): Promise<RetentionPolicyDocument> {
  const existing = await RetentionPolicyModel.findOne({
    policyKey: "global_default",
  });
  if (existing) return existing;
  try {
    return await RetentionPolicyModel.create({ policyKey: "global_default" });
  } catch {
    const retry = await RetentionPolicyModel.findOne({
      policyKey: "global_default",
    });
    return retry!;
  }
}

function toRetentionDto(doc: RetentionPolicyDocument): RetentionPolicyDto {
  return {
    notificationsDays: doc.notificationsDays,
    integrationLogsDays: doc.integrationLogsDays,
    resolvedGrievancesDays: doc.resolvedGrievancesDays,
    closedEmergenciesDays: doc.closedEmergenciesDays,
    auditLogsMinRetentionDays: doc.auditLogsMinRetentionDays,
    safetyReportsMinRetentionDays: doc.safetyReportsMinRetentionDays,
    inactiveAccountGraceDays: doc.inactiveAccountGraceDays,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toConsentDto(
  doc: UserConsentRecordDocument | null
): UserConsentState {
  const existingMap = new Map(
    (doc?.preferences ?? []).map((p) => [p.category, p])
  );

  const preferences = CONSENT_CATEGORIES.map((category) => {
    const item = existingMap.get(category);
    return {
      category,
      granted: item ? item.granted : false,
      version: item?.version ?? CONSENT_VERSION,
      updatedAt: item?.updatedAt ? item.updatedAt.toISOString() : null,
      withdrawnAt: item?.withdrawnAt ? item.withdrawnAt.toISOString() : null,
    };
  });

  return {
    explicitlyConfigured: Boolean(doc?.explicitlyConfigured),
    capacity: doc?.capacity ?? "self",
    representativeName: doc?.representativeName ?? null,
    representativeRelationship: doc?.representativeRelationship ?? null,
    representativeAuthorityBasis: doc?.representativeAuthorityBasis ?? null,
    preferences,
    history: (doc?.history ?? []).map((h) => ({
      category: h.category,
      action: h.action,
      version: h.version,
      recordedBy: mapUserSummary(h.recordedBy),
      capacity: h.capacity,
      representativeName: h.representativeName ?? null,
      representativeRelationship: h.representativeRelationship ?? null,
      timestamp: h.timestamp.toISOString(),
    })),
    complianceNote: DPDP_COMPLIANCE_NOTE,
  };
}

function toDataSubjectRequestDto(
  doc: DataSubjectRequestDocument
): DataSubjectRequestDto {
  const user = mapUserSummary(doc.user);
  if (!user) {
    throw new AppError(500, "Data subject reference invalid", "DATA_ERROR");
  }
  return {
    id: doc._id.toString(),
    requestCode: doc.requestCode,
    user,
    requestType: doc.requestType,
    status: doc.status,
    targetArea: doc.targetArea,
    details: doc.details,
    resolutionNote: doc.resolutionNote ?? null,
    legalHoldReason: doc.legalHoldReason ?? null,
    reviewedBy: mapUserSummary(doc.reviewedBy),
    reviewedAt: doc.reviewedAt ? doc.reviewedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

/**
 * Enforces purpose-specific consent once a user has explicitly configured their privacy preferences.
 * Accepting terms/privacy policy never auto-enables optional purposes.
 */
export async function assertConsentPermitted(
  userId: string,
  category: ConsentCategory
): Promise<void> {
  const record = await UserConsentRecordModel.findOne({ user: userId }).lean();
  if (!record || !record.explicitlyConfigured) {
    // Preserve compatibility for accounts that have not customized privacy preferences yet
    return;
  }

  const pref = record.preferences.find((p) => p.category === category);
  if (!pref || !pref.granted) {
    throw new AppError(
      403,
      `Consent for "${CONSENT_CATEGORY_METADATA[category].label}" is withdrawn or not granted. Enable this purpose in Privacy & Consent Preferences to continue.`,
      "CONSENT_REQUIRED"
    );
  }
}

export async function isOptionalNotificationPermitted(
  userId: string
): Promise<boolean> {
  const record = await UserConsentRecordModel.findOne({ user: userId }).lean();
  if (!record || !record.explicitlyConfigured) return true;
  const pref = record.preferences.find(
    (p) => p.category === "optional_notifications"
  );
  return Boolean(pref?.granted);
}

export async function getUserPrivacyOverview(
  user: PublicUser
): Promise<PrivacyOverviewData> {
  const [consentDoc, requests, policy] = await Promise.all([
    UserConsentRecordModel.findOne({ user: user.id }).populate(
      "history.recordedBy",
      "name email role"
    ),
    DataSubjectRequestModel.find({ user: user.id })
      .populate("user", "name email role")
      .populate("reviewedBy", "name email role")
      .sort({ createdAt: -1 }),
    ensureRetentionPolicy(),
  ]);

  return {
    consents: toConsentDto(consentDoc),
    requests: requests.map(toDataSubjectRequestDto),
    retentionPolicy: toRetentionDto(policy),
  };
}

export async function updateUserConsents(
  user: PublicUser,
  input: UpdateConsentsInput
): Promise<UserConsentState> {
  let doc = await UserConsentRecordModel.findOne({ user: user.id });
  if (!doc) {
    doc = new UserConsentRecordModel({
      user: new mongoose.Types.ObjectId(user.id),
      explicitlyConfigured: true,
      preferences: CONSENT_CATEGORIES.map((category) => ({
        category,
        granted: false,
        version: input.version,
        updatedAt: null,
        withdrawnAt: null,
      })),
      history: [],
    });
  }

  doc.explicitlyConfigured = true;
  doc.capacity = input.capacity;
  doc.representativeName =
    input.capacity === "legal_representative"
      ? (input.representativeName?.trim() ?? null)
      : null;
  doc.representativeRelationship =
    input.capacity === "legal_representative"
      ? (input.representativeRelationship?.trim() ?? null)
      : null;
  doc.representativeAuthorityBasis =
    input.capacity === "legal_representative"
      ? (input.representativeAuthorityBasis?.trim() ?? null)
      : null;

  const now = new Date();
  let hadGrant = false;
  let hadWithdrawal = false;
  const changedCategories: string[] = [];

  for (const decision of input.decisions) {
    const existing = doc.preferences.find(
      (p) => p.category === decision.category
    );
    const prevGranted = existing?.granted ?? false;

    if (existing) {
      existing.granted = decision.granted;
      existing.version = input.version;
      existing.updatedAt = now;
      existing.withdrawnAt = decision.granted ? null : now;
    } else {
      doc.preferences.push({
        category: decision.category,
        granted: decision.granted,
        version: input.version,
        updatedAt: now,
        withdrawnAt: decision.granted ? null : now,
      });
    }

    if (prevGranted !== decision.granted || !existing?.updatedAt) {
      changedCategories.push(`${decision.category}:${decision.granted}`);
      if (decision.granted) hadGrant = true;
      else hadWithdrawal = true;

      doc.history.push({
        category: decision.category,
        action: decision.granted ? "granted" : "withdrawn",
        version: input.version,
        recordedBy: new mongoose.Types.ObjectId(user.id),
        capacity: input.capacity,
        representativeName: doc.representativeName,
        representativeRelationship: doc.representativeRelationship,
        timestamp: now,
      });
    }
  }

  await doc.save();

  if (hadWithdrawal) {
    await recordPrivacyAudit({
      actorId: user.id,
      targetUserId: user.id,
      action: "consent_withdrawn",
      details: {
        version: input.version,
        changes: changedCategories.join(","),
      },
    });
  }
  if (hadGrant) {
    await recordPrivacyAudit({
      actorId: user.id,
      targetUserId: user.id,
      action: "consent_updated",
      details: {
        version: input.version,
        capacity: input.capacity,
        changes: changedCategories.join(","),
      },
    });
  }

  const hydrated = await UserConsentRecordModel.findById(doc._id).populate(
    "history.recordedBy",
    "name email role"
  );
  return toConsentDto(hydrated);
}

/**
 * Generates a least-privilege personal data access export (DSAR) for the requesting user.
 * Strips internal password/token hashes and confidential third-party investigation notes.
 */
export async function exportOwnPersonalData(
  user: PublicUser
): Promise<Record<string, unknown>> {
  const userObjId = new mongoose.Types.ObjectId(user.id);

  const [
    consentDoc,
    identityDoc,
    grievances,
    checkIns,
    services,
    welfareReqs,
    healthcareReqs,
    notifications,
    dsarReqs,
  ] = await Promise.all([
    UserConsentRecordModel.findOne({ user: userObjId }),
    SeniorIdentityModel.findOne({ senior: userObjId }),
    Grievance.find({ senior: userObjId }).select(
      "trackingId title category priority status location createdAt"
    ),
    WellnessCheckIn.find({ senior: userObjId }).select(
      "checkInDate feeling medicinesTaken needsHelp wantsContact createdAt"
    ),
    ServiceRequestModel.find({ senior: userObjId }).select(
      "requestCode serviceType title location status createdAt"
    ),
    WelfareAssistanceRequestModel.find({ senior: userObjId }).select(
      "requestCode status applicantNotes createdAt"
    ),
    HealthcareRequestModel.find({ senior: userObjId }).select(
      "requestCode requestKind title status createdAt"
    ),
    NotificationModel.find({ recipient: userObjId }).select(
      "category title message read createdAt"
    ),
    DataSubjectRequestModel.find({ user: userObjId }).select(
      "requestCode requestType status targetArea details createdAt"
    ),
  ]);

  const sensitiveIdentity = identityDoc
    ? extractIdentitySensitiveFields(identityDoc)
    : null;

  await recordPrivacyAudit({
    actorId: user.id,
    targetUserId: user.id,
    action: "data_export_requested",
    details: { exportedAt: new Date().toISOString() },
  });

  return {
    exportedAt: new Date().toISOString(),
    complianceNote: DPDP_COMPLIANCE_NOTE,
    account: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      preferredLanguage: user.preferredLanguage,
      phone: user.phone,
      locality: user.locality,
      createdAt: user.createdAt,
    },
    consents: toConsentDto(consentDoc),
    digitalIdentity: identityDoc
      ? {
          identityNumber: identityDoc.identityNumber,
          fullName: identityDoc.fullName,
          verificationStatus: identityDoc.verificationStatus,
          dateOfBirth: sensitiveIdentity?.dateOfBirth ?? null,
          gender: identityDoc.gender ?? null,
          address: sensitiveIdentity?.address ?? null,
          contactInfo: identityDoc.contactInfo,
          emergencyContact: sensitiveIdentity?.emergencyContact ?? null,
        }
      : null,
    grievances,
    wellnessCheckIns: checkIns,
    serviceRequests: services,
    welfareAssistanceRequests: welfareReqs,
    healthcareRequests: healthcareReqs,
    notifications,
    privacyRequests: dsarReqs,
  };
}

export async function createDataSubjectRequest(
  user: PublicUser,
  input: CreateDataSubjectRequestInput
): Promise<DataSubjectRequestDto> {
  const created = await DataSubjectRequestModel.create({
    requestCode: generateTrackingCode("DSR"),
    user: new mongoose.Types.ObjectId(user.id),
    requestType: input.requestType,
    status: "submitted",
    targetArea: input.targetArea,
    details: input.details,
  });

  await recordPrivacyAudit({
    actorId: user.id,
    targetUserId: user.id,
    action:
      input.requestType === "deletion"
        ? "data_deletion_requested"
        : "data_correction_requested",
    details: {
      requestCode: created.requestCode,
      targetArea: input.targetArea,
    },
  });

  const populated = await DataSubjectRequestModel.findById(created._id)
    .populate("user", "name email role")
    .populate("reviewedBy", "name email role");
  return toDataSubjectRequestDto(populated!);
}

/**
 * Deletes an owner's supporting document when no legal/verification lock prevents removal.
 */
export async function deleteOwnUploadedDocument(
  user: PublicUser,
  scope: "identity" | "welfare" | "prescription",
  docId: string
): Promise<{ deleted: true; scope: string; documentId: string }> {
  assertValidObjectId(docId, "documentId");
  const userObjId = new mongoose.Types.ObjectId(user.id);

  if (scope === "identity") {
    const doc = await IdentityDocumentModel.findOne({
      _id: docId,
      senior: userObjId,
    });
    if (!doc) {
      throw new AppError(404, "Identity document not found", "DOCUMENT_NOT_FOUND");
    }
    const parent = await SeniorIdentityModel.findById(doc.identity).select(
      "verificationStatus"
    );
    if (parent?.verificationStatus === "pending") {
      throw new AppError(
        409,
        "Cannot delete supporting document while verification review is pending",
        "RETENTION_LOCKED"
      );
    }
    await IdentityDocumentModel.deleteOne({ _id: doc._id });
  } else if (scope === "welfare") {
    const doc = await WelfareDocumentModel.findOne({
      _id: docId,
      senior: userObjId,
    });
    if (!doc) {
      throw new AppError(404, "Welfare document not found", "DOCUMENT_NOT_FOUND");
    }
    const parent = await WelfareAssistanceRequestModel.findById(
      doc.request
    ).select("status");
    if (
      parent &&
      parent.status !== "requested" &&
      parent.status !== "documents_pending" &&
      parent.status !== "rejected"
    ) {
      throw new AppError(
        409,
        "Cannot delete document while application assistance is actively under processing",
        "RETENTION_LOCKED"
      );
    }
    await WelfareDocumentModel.deleteOne({ _id: doc._id });
  } else if (scope === "prescription") {
    const doc = await PrescriptionDocumentModel.findOne({
      _id: docId,
      senior: userObjId,
    });
    if (!doc) {
      throw new AppError(
        404,
        "Prescription document not found",
        "DOCUMENT_NOT_FOUND"
      );
    }
    const parent = await HealthcareRequestModel.findById(doc.request).select(
      "status"
    );
    if (
      parent &&
      parent.status !== "requested" &&
      parent.status !== "cancelled" &&
      parent.status !== "rejected"
    ) {
      throw new AppError(
        409,
        "Prescription document is locked during active healthcare/partner coordination",
        "RETENTION_LOCKED"
      );
    }
    await PrescriptionDocumentModel.deleteOne({ _id: doc._id });
  } else {
    throw new AppError(400, "Unsupported document scope", "VALIDATION_ERROR");
  }

  await recordPrivacyAudit({
    actorId: user.id,
    targetUserId: user.id,
    action: "document_deleted",
    details: { scope, documentId: docId },
  });

  return { deleted: true, scope, documentId: docId };
}

/**
 * Evaluates whether an account can be deleted/deactivated immediately or must be held
 * for legal/safety/emergency operational reasons. Never deletes audit logs or safety investigations.
 */
export async function processOwnDeletionRequest(
  user: PublicUser
): Promise<{
  outcome: "account_deactivated_and_anonymized" | "retained_under_legal_hold";
  holdReasons: string[];
}> {
  const userObjId = new mongoose.Types.ObjectId(user.id);

  const [openEmergencies, openSafetyReports, openGrievances, openHealthcare] =
    await Promise.all([
      Emergency.countDocuments({
        senior: userObjId,
        status: { $nin: ["resolved", "cancelled"] },
      }),
      SafetyReportModel.countDocuments({
        senior: userObjId,
        status: { $ne: "closed" },
      }),
      Grievance.countDocuments({
        senior: userObjId,
        status: { $nin: ["resolved", "closed", "rejected"] },
      }),
      HealthcareRequestModel.countDocuments({
        senior: userObjId,
        status: { $nin: ["completed", "cancelled", "rejected"] },
      }),
    ]);

  const holdReasons: string[] = [];
  if (openEmergencies > 0) {
    holdReasons.push("Active or unresolved emergency SOS alert on record");
  }
  if (openSafetyReports > 0) {
    holdReasons.push(
      "Active abuse, neglect, or fraud safety investigation must be preserved"
    );
  }
  if (openGrievances > 0) {
    holdReasons.push("Open grievance case requires operational resolution");
  }
  if (openHealthcare > 0) {
    holdReasons.push("Active healthcare/medicine coordination request in progress");
  }

  if (holdReasons.length > 0) {
    await DataSubjectRequestModel.create({
      requestCode: generateTrackingCode("DSR"),
      user: userObjId,
      requestType: "deletion",
      status: "retained_legal_hold",
      targetArea: "Full Account & Records",
      details: "Self-service deletion request evaluated against retention holds",
      legalHoldReason: holdReasons.join("; "),
    });

    await recordPrivacyAudit({
      actorId: user.id,
      targetUserId: user.id,
      action: "data_deletion_requested",
      details: { outcome: "retained_legal_hold", holdCount: holdReasons.length },
    });

    return { outcome: "retained_under_legal_hold", holdReasons };
  }

  if (user.role === "admin") {
    const activeAdmins = await User.countDocuments({
      _id: { $ne: userObjId },
      role: "admin",
      status: "active",
    });
    if (activeAdmins === 0) {
      throw new AppError(
        400,
        "Cannot deactivate the last active administrator account",
        "LAST_ACTIVE_ADMIN"
      );
    }
  }

  // Deactivate account, revoke tokens/QR, clear non-mandatory ephemeral data while preserving audit logs
  await Promise.all([
    User.updateOne(
      { _id: userObjId },
      {
        $set: {
          status: "inactive",
          refreshTokenHash: null,
          phone: null,
          locality: null,
        },
      }
    ),
    SeniorIdentityModel.updateOne(
      { senior: userObjId },
      {
        $unset: { qrTokenHash: 1, qrTokenEncrypted: 1 },
        $set: {
          photoDataUrl: null,
          sensitiveProfileEncrypted: null,
          qrTokenRevokedAt: new Date(),
        },
      }
    ),
    NotificationModel.deleteMany({ recipient: userObjId }),
    UserConsentRecordModel.deleteOne({ user: userObjId }),
    DataSubjectRequestModel.create({
      requestCode: generateTrackingCode("DSR"),
      user: userObjId,
      requestType: "deletion",
      status: "completed",
      targetArea: "Account & Optional Personal Data",
      details:
        "Account deactivated, QR/session tokens revoked, and optional personal fields erased; statutory audit logs preserved.",
    }),
  ]);

  await recordPrivacyAudit({
    actorId: user.id,
    targetUserId: user.id,
    action: "account_deactivated",
    details: { reason: "user_deletion_request", auditLogsPreserved: true },
  });

  return { outcome: "account_deactivated_and_anonymized", holdReasons: [] };
}

export async function getAdminPrivacyOverview(): Promise<AdminPrivacyOverviewData> {
  const [policy, requests] = await Promise.all([
    ensureRetentionPolicy(),
    DataSubjectRequestModel.find()
      .populate("user", "name email role")
      .populate("reviewedBy", "name email role")
      .sort({ createdAt: -1 }),
  ]);

  return {
    retentionPolicy: toRetentionDto(policy),
    requests: requests.map(toDataSubjectRequestDto),
  };
}

export async function updateRetentionPolicy(
  admin: PublicUser,
  input: UpdateRetentionPolicyInput
): Promise<RetentionPolicyDto> {
  const policy = await ensureRetentionPolicy();
  Object.assign(policy, input);
  await policy.save();

  await recordPrivacyAudit({
    actorId: admin.id,
    targetUserId: admin.id,
    action: "retention_policy_updated",
    details: {
      notificationsDays: policy.notificationsDays,
      integrationLogsDays: policy.integrationLogsDays,
      auditLogsMinRetentionDays: policy.auditLogsMinRetentionDays,
    },
  });

  return toRetentionDto(policy);
}

/**
 * Purges expired ephemeral operational records per retention policy while
 * strictly preserving security audit logs and safety abuse/fraud investigations.
 */
export async function runRetentionCleanup(
  admin: PublicUser
): Promise<RetentionCleanupResult> {
  const policy = await ensureRetentionPolicy();
  const now = Date.now();

  const notifCutoff = new Date(
    now - policy.notificationsDays * 24 * 60 * 60 * 1000
  );
  const intLogCutoff = new Date(
    now - policy.integrationLogsDays * 24 * 60 * 60 * 1000
  );

  const [notifRes, intLogRes, auditCount, safetyCount] = await Promise.all([
    NotificationModel.deleteMany({ read: true, createdAt: { $lt: notifCutoff } }),
    IntegrationLogModel.deleteMany({ createdAt: { $lt: intLogCutoff } }),
    AdminAuditLog.countDocuments(),
    SafetyReportModel.countDocuments(),
  ]);

  await recordPrivacyAudit({
    actorId: admin.id,
    targetUserId: admin.id,
    action: "retention_cleanup_run",
    details: {
      notificationsRemoved: notifRes.deletedCount ?? 0,
      integrationLogsRemoved: intLogRes.deletedCount ?? 0,
      auditLogsPreserved: auditCount,
      safetyReportsPreserved: safetyCount,
    },
  });

  return {
    notificationsRemoved: notifRes.deletedCount ?? 0,
    integrationLogsRemoved: intLogRes.deletedCount ?? 0,
    auditLogsPreserved: auditCount,
    safetyReportsPreserved: safetyCount,
    ranAt: new Date().toISOString(),
  };
}

export async function reviewDataSubjectRequest(
  admin: PublicUser,
  requestId: string,
  input: AdminReviewDataSubjectRequestInput
): Promise<DataSubjectRequestDto> {
  assertValidObjectId(requestId, "requestId");
  const doc = await DataSubjectRequestModel.findById(requestId);
  if (!doc) {
    throw new AppError(404, "Privacy request not found", "NOT_FOUND");
  }

  doc.status = input.status;
  if (input.resolutionNote !== undefined) {
    doc.resolutionNote = input.resolutionNote.trim() || null;
  }
  if (input.legalHoldReason !== undefined) {
    doc.legalHoldReason = input.legalHoldReason.trim() || null;
  }
  doc.reviewedBy = new mongoose.Types.ObjectId(admin.id);
  doc.reviewedAt = new Date();
  await doc.save();

  await recordPrivacyAudit({
    actorId: admin.id,
    targetUserId: doc.user.toString(),
    action:
      doc.requestType === "deletion"
        ? "data_deletion_requested"
        : "data_correction_requested",
    details: {
      requestCode: doc.requestCode,
      reviewedStatus: doc.status,
    },
  });

  const populated = await DataSubjectRequestModel.findById(doc._id)
    .populate("user", "name email role")
    .populate("reviewedBy", "name email role");
  return toDataSubjectRequestDto(populated!);
}
