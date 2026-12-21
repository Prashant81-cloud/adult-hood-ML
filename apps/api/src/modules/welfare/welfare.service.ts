import crypto from "node:crypto";
import mongoose from "mongoose";
import {
  IDENTITY_DOCUMENT_MAX_BYTES,
  WELFARE_APPLICATION_STATUSES,
  WELFARE_ELIGIBILITY_DISCLAIMER,
  WELFARE_SUBMISSION_DISCLAIMER,
  type AddWelfareInternalNoteInput,
  type AdminAuditAction,
  type AssignWelfareHelperInput,
  type CreateWelfareRequestInput,
  type CreateWelfareSchemeInput,
  type PublicUser,
  type UpdateWelfareRequestStatusInput,
  type UpdateWelfareSchemeInput,
  type WelfareAdminStatistics,
  type WelfareApplicationStatus,
  type WelfareAssistanceRequest,
  type WelfareDocumentSummary,
  type WelfareEligibilityCheckItem,
  type WelfareEligibilityGuidance,
  type WelfareHelperOption,
  type WelfareRequestDetailData,
  type WelfareRequestsListData,
  type WelfareRequestsQueryInput,
  type WelfareScheme,
  type WelfareSchemesListData,
  type WelfareSchemesQueryInput,
} from "@adulthood/shared";
import { AdminAuditLog } from "../../models/AdminAuditLog.js";
import { User } from "../../models/User.js";
import {
  decodeBase64FilePayload,
  sanitizeUploadFileName,
  verifyUploadedMagicBytes,
} from "../../utils/documents.js";
import { AppError } from "../../utils/errors.js";
import {
  assertValidObjectId,
  generateTrackingCode,
  isPopulatedUserDoc,
  mapUserSummary,
} from "../../utils/mongoose.js";
import {
  SeniorIdentityModel,
  type SeniorIdentityDocument,
} from "../identity/identity.model.js";
import {
  ensureSeniorIdentityForUser,
  extractIdentitySensitiveFields,
} from "../identity/identity.service.js";
import {
  decryptFieldAtRest,
  encryptFieldAtRest,
} from "../../utils/secrets.js";
import {
  createNotificationForUser,
  createNotificationsForRole,
} from "../notifications/notification.service.js";
import { VolunteerProfileModel } from "../volunteers/volunteer.model.js";
import { assertConsentPermitted } from "../privacy/privacy.service.js";
import {
  WelfareAssistanceRequestModel,
  WelfareDocumentModel,
  WelfareSchemeModel,
  type WelfareAssistanceRequestDocument,
  type WelfareDocumentRecord,
  type WelfareSchemeDocument,
} from "./welfare.model.js";
import { ensureSeededWelfareSchemes } from "./welfare.seed.js";

const REQUEST_POPULATE = [
  {
    path: "scheme",
    select: "schemeCode name category governmentDepartment officialUrl",
  },
  { path: "senior", select: "name email role" },
  { path: "assignedHelper", select: "name email role" },
  { path: "assignedBy", select: "name email role" },
  { path: "internalNotes.author", select: "name email role" },
  { path: "history.changedBy", select: "name email role" },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function calculateAgeFromDob(dob: string | null | undefined): number | null {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const [y, m, d] = dob.split("-").map(Number);
  const now = new Date();
  let age = now.getUTCFullYear() - y;
  const monthDiff = now.getUTCMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < d)) {
    age -= 1;
  }
  return age >= 0 && age <= 125 ? age : null;
}

function buildEligibilityGuidance(
  scheme: WelfareSchemeDocument,
  identity: SeniorIdentityDocument | null,
  consentGranted: boolean
): WelfareEligibilityGuidance {
  if (!consentGranted) {
    return {
      consentUsed: false,
      indicativeStatus: "consent_not_granted",
      summary:
        "Grant optional profile consent to check indicative age and state criteria against your Digital Senior Identity.",
      checks: [],
      disclaimer: WELFARE_ELIGIBILITY_DISCLAIMER,
    };
  }

  const checks: WelfareEligibilityCheckItem[] = [];
  const sensitive = identity ? extractIdentitySensitiveFields(identity) : null;
  const age = calculateAgeFromDob(sensitive?.dateOfBirth);
  const userState = sensitive?.address?.state?.trim() ?? "";

  let hasUnmet = false;
  let hasUnknown = false;

  if (scheme.minimumAge !== null && scheme.minimumAge !== undefined) {
    if (age === null) {
      hasUnknown = true;
      checks.push({
        label: `Minimum age (${scheme.minimumAge}+ years)`,
        status: "unknown",
        detail:
          "Date of birth is not filled in your Digital Senior Identity yet.",
      });
    } else if (age >= scheme.minimumAge) {
      checks.push({
        label: `Minimum age (${scheme.minimumAge}+ years)`,
        status: "met",
        detail: `Profile age (${age} years) meets the baseline ${scheme.minimumAge}+ threshold.`,
      });
    } else {
      hasUnmet = true;
      checks.push({
        label: `Minimum age (${scheme.minimumAge}+ years)`,
        status: "unmet",
        detail: `Profile age (${age} years) appears below ${scheme.minimumAge} years.`,
      });
    }
  } else {
    checks.push({
      label: "Age criterion",
      status: "met",
      detail: "Scheme guidelines specify no strict senior age cutoff.",
    });
  }

  if (scheme.geographicAvailability.level === "central") {
    checks.push({
      label: "Geographic scope",
      status: "met",
      detail: "Central Government scheme applicable across India.",
    });
  } else if (!userState) {
    hasUnknown = true;
    checks.push({
      label: `State availability (${scheme.geographicAvailability.state})`,
      status: "unknown",
      detail: "State is not filled in your Digital Senior Identity address yet.",
    });
  } else if (
    userState.toLowerCase() ===
    scheme.geographicAvailability.state.toLowerCase()
  ) {
    checks.push({
      label: `State availability (${scheme.geographicAvailability.state})`,
      status: "met",
      detail: `Your profile state (${userState}) matches ${scheme.geographicAvailability.state}.`,
    });
  } else {
    hasUnmet = true;
    checks.push({
      label: `State availability (${scheme.geographicAvailability.state})`,
      status: "unmet",
      detail: `Your profile state (${userState}) differs from ${scheme.geographicAvailability.state}.`,
    });
  }

  let indicativeStatus: WelfareEligibilityGuidance["indicativeStatus"] =
    "may_apply";
  let summary =
    "Based on your consented profile fields, baseline age/location checks appear compatible. Official income, category, and document rules still apply.";

  if (hasUnmet) {
    indicativeStatus =
      checks.some((c) => c.label.includes("age") && c.status === "unmet")
        ? "age_criteria_unmet"
        : "location_mismatch";
    summary =
      "One or more baseline profile checks appear mismatched; review full official guidelines before applying.";
  } else if (hasUnknown) {
    indicativeStatus = "profile_incomplete";
    summary =
      "Complete your date of birth and address in Digital Senior Identity for fuller indicative guidance.";
  }

  return {
    consentUsed: true,
    indicativeStatus,
    summary,
    checks,
    disclaimer: WELFARE_ELIGIBILITY_DISCLAIMER,
  };
}

function toSchemeDto(
  doc: WelfareSchemeDocument,
  guidance?: WelfareEligibilityGuidance
): WelfareScheme {
  return {
    id: doc._id.toString(),
    schemeCode: doc.schemeCode,
    name: doc.name,
    category: doc.category,
    description: doc.description,
    governmentDepartment: doc.governmentDepartment,
    eligibilityCriteria: doc.eligibilityCriteria ?? [],
    minimumAge: doc.minimumAge ?? null,
    benefits: doc.benefits ?? [],
    requiredDocuments: doc.requiredDocuments ?? [],
    applicationProcedure: doc.applicationProcedure ?? [],
    officialUrl: doc.officialUrl,
    sourcePortalName: doc.sourcePortalName,
    geographicAvailability: {
      level: doc.geographicAvailability.level,
      state: doc.geographicAvailability.state,
      districts: doc.geographicAvailability.districts ?? [],
    },
    lastVerifiedDate: doc.lastVerifiedDate,
    isActive: doc.isActive,
    ...(guidance ? { eligibilityGuidance: guidance } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toDocumentSummary(doc: WelfareDocumentRecord): WelfareDocumentSummary {
  const uploadedBy = mapUserSummary(doc.uploadedBy);
  return {
    id: doc._id.toString(),
    documentType: doc.documentType,
    title: doc.title,
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    uploadedBy: uploadedBy ?? {
      id: String(doc.uploadedBy),
      name: "User",
      email: "",
      role: "senior",
    },
    createdAt: doc.createdAt.toISOString(),
  };
}

function extractSchemeSummary(schemeRef: unknown) {
  if (schemeRef && typeof schemeRef === "object" && "_id" in schemeRef) {
    const s = schemeRef as {
      _id: mongoose.Types.ObjectId;
      schemeCode: string;
      name: string;
      category: WelfareScheme["category"];
      governmentDepartment: string;
      officialUrl: string;
    };
    return {
      id: s._id.toString(),
      schemeCode: s.schemeCode,
      name: s.name,
      category: s.category,
      governmentDepartment: s.governmentDepartment,
      officialUrl: s.officialUrl,
    };
  }
  return {
    id: String(schemeRef),
    schemeCode: "",
    name: "Welfare Scheme",
    category: "other_welfare" as const,
    governmentDepartment: "",
    officialUrl: "",
  };
}

async function toRequestDto(
  doc: WelfareAssistanceRequestDocument,
  viewerRole: PublicUser["role"]
): Promise<WelfareAssistanceRequest> {
  const senior = mapUserSummary(doc.senior);
  if (!senior) {
    throw new AppError(500, "Welfare request senior reference missing", "DATA_ERROR");
  }

  const docs = await WelfareDocumentModel.find({ request: doc._id })
    .populate("uploadedBy", "name email role")
    .sort({ createdAt: -1 });

  return {
    id: doc._id.toString(),
    requestCode: doc.requestCode,
    scheme: extractSchemeSummary(doc.scheme),
    senior,
    seniorIdentityNumber: doc.seniorIdentityNumber ?? null,
    status: doc.status,
    assignedHelper: mapUserSummary(doc.assignedHelper),
    assignedBy: mapUserSummary(doc.assignedBy),
    assignedAt: doc.assignedAt ? doc.assignedAt.toISOString() : null,
    consentSnapshot: {
      profileSharedWithConsent: Boolean(
        doc.consentSnapshot?.profileSharedWithConsent
      ),
      state: doc.consentSnapshot?.state ?? null,
      district: doc.consentSnapshot?.district ?? null,
      ageYears: doc.consentSnapshot?.ageYears ?? null,
    },
    applicantNotes: doc.applicantNotes ?? "",
    internalNotes:
      viewerRole === "senior"
        ? []
        : (doc.internalNotes ?? []).map((entry) => ({
            id: entry._id.toString(),
            author: mapUserSummary(entry.author) ?? senior,
            note: entry.note,
            createdAt: entry.createdAt.toISOString(),
          })),
    documents: docs.map(toDocumentSummary),
    history: (doc.history ?? []).map((h) => ({
      status: h.status,
      note: h.note,
      changedBy: mapUserSummary(h.changedBy) ?? senior,
      changedByRole: h.changedByRole,
      changedAt: h.changedAt.toISOString(),
    })),
    submissionDisclaimer: WELFARE_SUBMISSION_DISCLAIMER,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function recordWelfareAuditLog(params: {
  actorId: string;
  targetSeniorId: string;
  action: AdminAuditAction;
  details?: Record<string, string | number | boolean | null>;
}): Promise<void> {
  await AdminAuditLog.create({
    actorId: new mongoose.Types.ObjectId(params.actorId),
    targetUserId: new mongoose.Types.ObjectId(params.targetSeniorId),
    action: params.action,
    details: params.details ?? {},
  });
}

function assertActorCanAccessRequest(
  doc: WelfareAssistanceRequestDocument,
  actor: PublicUser
): void {
  if (actor.role === "admin") return;

  const seniorId = isPopulatedUserDoc(doc.senior)
    ? doc.senior._id.toString()
    : String(doc.senior);
  if (actor.role === "senior" && seniorId === actor.id) return;

  const helperId = doc.assignedHelper
    ? isPopulatedUserDoc(doc.assignedHelper)
      ? doc.assignedHelper._id.toString()
      : String(doc.assignedHelper)
    : null;
  if (
    (actor.role === "personnel" || actor.role === "volunteer") &&
    helperId === actor.id
  ) {
    return;
  }

  throw new AppError(
    403,
    "You do not have permission to access this welfare assistance request",
    "FORBIDDEN"
  );
}

export async function listWelfareSchemes(
  actor: PublicUser,
  query: WelfareSchemesQueryInput
): Promise<WelfareSchemesListData> {
  await ensureSeededWelfareSchemes();

  const filter: Record<string, unknown> = {};
  if (!(actor.role === "admin" && query.includeInactive)) {
    filter.isActive = true;
  }
  if (query.category) {
    filter.category = query.category;
  }
  if (query.state && query.state.trim()) {
    const stateRegex = new RegExp(`^${escapeRegex(query.state.trim())}$`, "i");
    // Central schemes ("All India") are also included unless explicitly excluding central
    filter.$or = [
      { "geographicAvailability.state": stateRegex },
      { "geographicAvailability.level": "central" },
    ];
  }
  if (query.district && query.district.trim()) {
    const distRegex = new RegExp(escapeRegex(query.district.trim()), "i");
    filter.$and = [
      ...(Array.isArray(filter.$and) ? filter.$and : []),
      {
        $or: [
          { "geographicAvailability.districts": { $size: 0 } },
          { "geographicAvailability.districts": distRegex },
        ],
      },
    ];
  }
  if (query.search && query.search.trim()) {
    const searchRegex = new RegExp(escapeRegex(query.search.trim()), "i");
    filter.$and = [
      ...(Array.isArray(filter.$and) ? filter.$and : []),
      {
        $or: [
          { name: searchRegex },
          { description: searchRegex },
          { governmentDepartment: searchRegex },
          { schemeCode: searchRegex },
        ],
      },
    ];
  }

  if (actor.role === "senior" && query.useProfileConsent) {
    await assertConsentPermitted(actor.id, "personal_info_processing");
  }

  const [docs, distinctStates, seniorIdentity] = await Promise.all([
    WelfareSchemeModel.find(filter).sort({ createdAt: -1 }),
    WelfareSchemeModel.distinct("geographicAvailability.state"),
    actor.role === "senior" && query.useProfileConsent
      ? SeniorIdentityModel.findOne({ senior: actor.id })
      : Promise.resolve(null),
  ]);

  const useConsent = actor.role === "senior" && Boolean(query.useProfileConsent);
  const schemes = docs.map((doc) =>
    toSchemeDto(
      doc,
      actor.role === "senior"
        ? buildEligibilityGuidance(doc, seniorIdentity, useConsent)
        : undefined
    )
  );

  return {
    schemes,
    total: schemes.length,
    states: (distinctStates as string[]).filter(Boolean).sort(),
  };
}

export async function getWelfareSchemeById(
  actor: PublicUser,
  schemeId: string,
  useProfileConsent = false
): Promise<WelfareScheme> {
  assertValidObjectId(schemeId, "schemeId");
  const doc = await WelfareSchemeModel.findById(schemeId);
  if (!doc || (!doc.isActive && actor.role !== "admin")) {
    throw new AppError(404, "Welfare scheme not found", "SCHEME_NOT_FOUND");
  }

  const seniorIdentity =
    actor.role === "senior" && useProfileConsent
      ? await SeniorIdentityModel.findOne({ senior: actor.id })
      : null;

  return toSchemeDto(
    doc,
    actor.role === "senior"
      ? buildEligibilityGuidance(doc, seniorIdentity, useProfileConsent)
      : undefined
  );
}

export async function createWelfareScheme(
  admin: PublicUser,
  input: CreateWelfareSchemeInput
): Promise<WelfareScheme> {
  const schemeCode = `SCH-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const doc = await WelfareSchemeModel.create({
    schemeCode,
    name: input.name,
    category: input.category,
    description: input.description,
    governmentDepartment: input.governmentDepartment,
    eligibilityCriteria: input.eligibilityCriteria,
    minimumAge: input.minimumAge ?? null,
    benefits: input.benefits,
    requiredDocuments: input.requiredDocuments,
    applicationProcedure: input.applicationProcedure,
    officialUrl: input.officialUrl,
    sourcePortalName: input.sourcePortalName,
    geographicAvailability: input.geographicAvailability,
    lastVerifiedDate: input.lastVerifiedDate,
    isActive: input.isActive,
    createdBy: new mongoose.Types.ObjectId(admin.id),
  });

  await recordWelfareAuditLog({
    actorId: admin.id,
    targetSeniorId: admin.id,
    action: "welfare_scheme_created",
    details: { schemeCode: doc.schemeCode, category: doc.category },
  });

  return toSchemeDto(doc);
}

export async function updateWelfareScheme(
  admin: PublicUser,
  schemeId: string,
  input: UpdateWelfareSchemeInput
): Promise<WelfareScheme> {
  assertValidObjectId(schemeId, "schemeId");
  const doc = await WelfareSchemeModel.findById(schemeId);
  if (!doc) {
    throw new AppError(404, "Welfare scheme not found", "SCHEME_NOT_FOUND");
  }

  Object.assign(doc, input);
  await doc.save();

  await recordWelfareAuditLog({
    actorId: admin.id,
    targetSeniorId: admin.id,
    action: "welfare_scheme_updated",
    details: { schemeCode: doc.schemeCode, isActive: doc.isActive },
  });

  return toSchemeDto(doc);
}

export async function listAssignableWelfareHelpers(): Promise<
  WelfareHelperOption[]
> {
  const [personnelUsers, approvedVolunteerProfiles] = await Promise.all([
    User.find({ role: "personnel", status: "active" }).select("name email role"),
    VolunteerProfileModel.find({ approvalStatus: "approved" }).populate({
      path: "user",
      match: { role: "volunteer", status: "active" },
      select: "name email role",
    }),
  ]);

  const helpers: WelfareHelperOption[] = [];
  for (const p of personnelUsers) {
    helpers.push({
      id: p._id.toString(),
      name: p.name,
      email: p.email,
      role: "personnel",
    });
  }
  for (const vp of approvedVolunteerProfiles) {
    if (isPopulatedUserDoc(vp.user)) {
      helpers.push({
        id: vp.user._id.toString(),
        name: vp.user.name,
        email: vp.user.email,
        role: "volunteer",
      });
    }
  }
  return helpers;
}

export async function createWelfareRequest(
  senior: PublicUser,
  input: CreateWelfareRequestInput
): Promise<WelfareAssistanceRequest> {
  if (input.consentProfileGuidance) {
    await assertConsentPermitted(senior.id, "personal_info_processing");
  }
  assertValidObjectId(input.schemeId, "schemeId");
  const scheme = await WelfareSchemeModel.findById(input.schemeId);
  if (!scheme || !scheme.isActive) {
    throw new AppError(
      404,
      "Selected welfare scheme is not available",
      "SCHEME_NOT_FOUND"
    );
  }

  // Reuse SeniorIdentity cleanly
  const identity = await ensureSeniorIdentityForUser(senior.id);
  const sensitive = extractIdentitySensitiveFields(identity);
  const consentSnapshot = input.consentProfileGuidance
    ? {
        profileSharedWithConsent: true,
        state: sensitive.address?.state || null,
        district: sensitive.address?.city || null,
        ageYears: calculateAgeFromDob(sensitive.dateOfBirth),
      }
    : {
        profileSharedWithConsent: false,
        state: null,
        district: null,
        ageYears: null,
      };

  const doc = await WelfareAssistanceRequestModel.create({
    requestCode: generateTrackingCode("WLF"),
    scheme: scheme._id,
    senior: new mongoose.Types.ObjectId(senior.id),
    seniorIdentityNumber: identity.identityNumber,
    status: "requested",
    consentSnapshot,
    applicantNotes: input.applicantNotes ?? "",
    history: [
      {
        status: "requested",
        note: "Welfare application assistance requested",
        changedBy: new mongoose.Types.ObjectId(senior.id),
        changedByRole: "senior",
        changedAt: new Date(),
      },
    ],
  });

  await recordWelfareAuditLog({
    actorId: senior.id,
    targetSeniorId: senior.id,
    action: "welfare_request_created",
    details: { requestCode: doc.requestCode, schemeCode: scheme.schemeCode },
  });

  await createNotificationsForRole({
    role: "admin",
    category: "welfare",
    title: "New Welfare Assistance Request",
    message: `${senior.name} requested application assistance for ${scheme.name} (${doc.requestCode}).`,
    linkPath: "/admin",
    entityId: doc._id.toString(),
  });

  const hydrated = await WelfareAssistanceRequestModel.findById(doc._id).populate(
    REQUEST_POPULATE
  );
  return toRequestDto(hydrated!, senior.role);
}

async function computeAdminWelfareStatistics(): Promise<WelfareAdminStatistics> {
  const [allRequests, activeSchemes, totalSchemes] = await Promise.all([
    WelfareAssistanceRequestModel.find()
      .select("status assignedHelper")
      .lean(),
    WelfareSchemeModel.countDocuments({ isActive: true }),
    WelfareSchemeModel.countDocuments(),
  ]);

  const byStatus = Object.fromEntries(
    WELFARE_APPLICATION_STATUSES.map((s) => [s, 0])
  ) as Record<WelfareApplicationStatus, number>;

  let unassignedRequests = 0;
  let activeRequests = 0;

  for (const r of allRequests) {
    byStatus[r.status] += 1;
    if (
      !r.assignedHelper &&
      r.status !== "completed" &&
      r.status !== "rejected"
    ) {
      unassignedRequests += 1;
    }
    if (r.status !== "completed" && r.status !== "rejected") {
      activeRequests += 1;
    }
  }

  return {
    totalRequests: allRequests.length,
    pendingDocumentRequests: byStatus.documents_pending,
    unassignedRequests,
    activeRequests,
    submittedByUserCount: byStatus.submitted_by_user,
    completedCount: byStatus.completed,
    activeSchemes,
    totalSchemes,
    byStatus,
  };
}

export async function listWelfareRequests(
  actor: PublicUser,
  query: WelfareRequestsQueryInput
): Promise<WelfareRequestsListData> {
  const filter: Record<string, unknown> = {};

  if (actor.role === "senior") {
    filter.senior = new mongoose.Types.ObjectId(actor.id);
  } else if (actor.role === "personnel" || actor.role === "volunteer") {
    filter.assignedHelper = new mongoose.Types.ObjectId(actor.id);
  }

  if (query.pendingDocuments) {
    filter.status = "documents_pending";
  } else if (query.status) {
    filter.status = query.status;
  }

  if (query.search && query.search.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    filter.$or = [
      { requestCode: regex },
      { seniorIdentityNumber: regex },
      { applicantNotes: regex },
    ];
  }

  if (query.category) {
    const matchingSchemes = await WelfareSchemeModel.find({
      category: query.category,
    }).select("_id");
    filter.scheme = { $in: matchingSchemes.map((s) => s._id) };
  }

  const [docs, statistics] = await Promise.all([
    WelfareAssistanceRequestModel.find(filter)
      .populate(REQUEST_POPULATE)
      .sort({ updatedAt: -1 }),
    actor.role === "admin"
      ? computeAdminWelfareStatistics()
      : Promise.resolve(undefined),
  ]);

  const requests = await Promise.all(
    docs
      .filter((doc) => Boolean(mapUserSummary(doc.senior)))
      .map((doc) => toRequestDto(doc, actor.role))
  );

  return { requests, ...(statistics ? { statistics } : {}) };
}

export async function getWelfareRequestById(
  actor: PublicUser,
  requestId: string
): Promise<WelfareRequestDetailData> {
  assertValidObjectId(requestId, "requestId");
  const doc = await WelfareAssistanceRequestModel.findById(requestId).populate(
    REQUEST_POPULATE
  );
  if (!doc) {
    throw new AppError(404, "Welfare assistance request not found", "NOT_FOUND");
  }

  assertActorCanAccessRequest(doc, actor);
  return { request: await toRequestDto(doc, actor.role) };
}

export async function assignWelfareHelper(
  admin: PublicUser,
  requestId: string,
  input: AssignWelfareHelperInput
): Promise<WelfareAssistanceRequest> {
  assertValidObjectId(requestId, "requestId");
  assertValidObjectId(input.helperId, "helperId");

  const [doc, helperUser] = await Promise.all([
    WelfareAssistanceRequestModel.findById(requestId).populate(REQUEST_POPULATE),
    User.findById(input.helperId),
  ]);

  if (!doc) {
    throw new AppError(404, "Welfare assistance request not found", "NOT_FOUND");
  }
  if (!helperUser || helperUser.status !== "active") {
    throw new AppError(
      400,
      "Selected helper account is not active",
      "INVALID_HELPER"
    );
  }
  if (helperUser.role === "volunteer") {
    const profile = await VolunteerProfileModel.findOne({
      user: helperUser._id,
    });
    if (!profile || profile.approvalStatus !== "approved") {
      throw new AppError(
        400,
        "Only approved volunteers can be assigned to welfare assistance",
        "VOLUNTEER_NOT_APPROVED"
      );
    }
  } else if (helperUser.role !== "personnel") {
    throw new AppError(
      400,
      "Helper must be active personnel or an approved volunteer",
      "INVALID_HELPER_ROLE"
    );
  }

  doc.assignedHelper = helperUser._id;
  doc.assignedBy = new mongoose.Types.ObjectId(admin.id);
  doc.assignedAt = new Date();
  if (doc.status === "requested" || doc.status === "under_review") {
    doc.status = "assistance_assigned";
  }

  doc.history.push({
    status: doc.status,
    note:
      input.note?.trim() ||
      `Assigned authorized helper ${helperUser.name} (${helperUser.role})`,
    changedBy: new mongoose.Types.ObjectId(admin.id),
    changedByRole: "admin",
    changedAt: new Date(),
  });

  await doc.save();

  const seniorId = isPopulatedUserDoc(doc.senior)
    ? doc.senior._id.toString()
    : String(doc.senior);

  await recordWelfareAuditLog({
    actorId: admin.id,
    targetSeniorId: seniorId,
    action: "welfare_request_assigned",
    details: {
      requestCode: doc.requestCode,
      helperId: helperUser._id.toString(),
      helperRole: helperUser.role,
    },
  });

  const targetHelperLink =
    helperUser.role === "volunteer" ? "/volunteer" : "/personnel";
  await Promise.all([
    createNotificationForUser({
      recipientId: helperUser._id.toString(),
      category: "welfare",
      title: "Welfare Application Assigned",
      message: `You were assigned to assist ${doc.requestCode}.`,
      linkPath: targetHelperLink,
      entityId: doc._id.toString(),
    }),
    createNotificationForUser({
      recipientId: seniorId,
      category: "welfare",
      title: "Helper Assigned for Welfare Application",
      message: `${helperUser.name} was assigned to help with your welfare application (${doc.requestCode}).`,
      linkPath: "/senior",
      entityId: doc._id.toString(),
    }),
  ]);

  const hydrated = await WelfareAssistanceRequestModel.findById(doc._id).populate(
    REQUEST_POPULATE
  );
  return toRequestDto(hydrated!, admin.role);
}

export async function updateWelfareRequestStatus(
  actor: PublicUser,
  requestId: string,
  input: UpdateWelfareRequestStatusInput
): Promise<WelfareAssistanceRequest> {
  assertValidObjectId(requestId, "requestId");
  const doc = await WelfareAssistanceRequestModel.findById(requestId).populate(
    REQUEST_POPULATE
  );
  if (!doc) {
    throw new AppError(404, "Welfare assistance request not found", "NOT_FOUND");
  }

  assertActorCanAccessRequest(doc, actor);

  if (actor.role === "senior") {
    if (input.status !== "submitted_by_user") {
      throw new AppError(
        403,
        "Seniors can only mark their own application as submitted on the official portal",
        "FORBIDDEN"
      );
    }
    if (input.internalNote) {
      throw new AppError(
        403,
        "Only administrators and assigned helpers can add internal notes",
        "FORBIDDEN"
      );
    }
  } else {
    // Admin or assigned helper
    if (input.status === "submitted_by_user" && actor.role !== "admin") {
      // Helpers can confirm submitted_by_user with applicant's note or move progress
    }
  }

  doc.status = input.status;
  doc.history.push({
    status: input.status,
    note: input.note?.trim() || `Status updated to ${input.status}`,
    changedBy: new mongoose.Types.ObjectId(actor.id),
    changedByRole: actor.role,
    changedAt: new Date(),
  });

  if (input.internalNote?.trim() && actor.role !== "senior") {
    doc.internalNotes.push({
      _id: new mongoose.Types.ObjectId(),
      author: new mongoose.Types.ObjectId(actor.id),
      note: input.internalNote.trim(),
      createdAt: new Date(),
    });
  }

  await doc.save();

  const seniorId = isPopulatedUserDoc(doc.senior)
    ? doc.senior._id.toString()
    : String(doc.senior);

  await recordWelfareAuditLog({
    actorId: actor.id,
    targetSeniorId: seniorId,
    action: "welfare_request_status_updated",
    details: { requestCode: doc.requestCode, status: input.status },
  });

  if (actor.role !== "senior") {
    await createNotificationForUser({
      recipientId: seniorId,
      category: "welfare",
      title: "Welfare Application Status Updated",
      message: `Your welfare assistance request (${doc.requestCode}) is now ${input.status.replace(/_/g, " ")}.`,
      linkPath: "/senior",
      entityId: doc._id.toString(),
    });
  }

  const hydrated = await WelfareAssistanceRequestModel.findById(doc._id).populate(
    REQUEST_POPULATE
  );
  return toRequestDto(hydrated!, actor.role);
}

export async function addWelfareInternalNote(
  actor: PublicUser,
  requestId: string,
  input: AddWelfareInternalNoteInput
): Promise<WelfareAssistanceRequest> {
  if (actor.role === "senior") {
    throw new AppError(
      403,
      "Only administrators and assigned helpers can add internal notes",
      "FORBIDDEN"
    );
  }

  assertValidObjectId(requestId, "requestId");
  const doc = await WelfareAssistanceRequestModel.findById(requestId).populate(
    REQUEST_POPULATE
  );
  if (!doc) {
    throw new AppError(404, "Welfare assistance request not found", "NOT_FOUND");
  }

  assertActorCanAccessRequest(doc, actor);

  doc.internalNotes.push({
    _id: new mongoose.Types.ObjectId(),
    author: new mongoose.Types.ObjectId(actor.id),
    note: input.note.trim(),
    createdAt: new Date(),
  });
  await doc.save();

  const hydrated = await WelfareAssistanceRequestModel.findById(doc._id).populate(
    REQUEST_POPULATE
  );
  return toRequestDto(hydrated!, actor.role);
}

export async function uploadWelfareDocument(
  actor: PublicUser,
  requestId: string,
  input: {
    documentType: WelfareDocumentRecord["documentType"];
    title: string;
    fileName: string;
    mimeType: string;
    contentBase64: string;
  }
): Promise<WelfareAssistanceRequest> {
  assertValidObjectId(requestId, "requestId");
  const doc = await WelfareAssistanceRequestModel.findById(requestId).populate(
    REQUEST_POPULATE
  );
  if (!doc) {
    throw new AppError(404, "Welfare assistance request not found", "NOT_FOUND");
  }

  assertActorCanAccessRequest(doc, actor);

  if (actor.role === "senior") {
    await assertConsentPermitted(actor.id, "document_storage");
  }

  const existingCount = await WelfareDocumentModel.countDocuments({
    request: doc._id,
  });
  if (existingCount >= 12) {
    throw new AppError(
      400,
      "Maximum of 12 documents per assistance request reached",
      "DOCUMENT_LIMIT_EXCEEDED"
    );
  }

  const buffer = decodeBase64FilePayload(input.contentBase64);
  if (buffer.length === 0 || buffer.length > IDENTITY_DOCUMENT_MAX_BYTES) {
    throw new AppError(
      400,
      `Document must be between 1 byte and ${Math.round(IDENTITY_DOCUMENT_MAX_BYTES / 1000)} KB`,
      "INVALID_DOCUMENT_SIZE"
    );
  }

  if (!verifyUploadedMagicBytes(buffer, input.mimeType)) {
    throw new AppError(
      400,
      "Uploaded file contents do not match the declared file type",
      "INVALID_DOCUMENT_SIGNATURE"
    );
  }

  const seniorId = isPopulatedUserDoc(doc.senior)
    ? doc.senior._id.toString()
    : String(doc.senior);

  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const safeName = sanitizeUploadFileName(input.fileName);

  await WelfareDocumentModel.create({
    request: doc._id,
    senior: new mongoose.Types.ObjectId(seniorId),
    uploadedBy: new mongoose.Types.ObjectId(actor.id),
    documentType: input.documentType,
    title: input.title,
    fileName: safeName,
    mimeType: input.mimeType,
    sizeBytes: buffer.length,
    sha256,
    contentBase64: encryptFieldAtRest(buffer.toString("base64")),
  });

  await recordWelfareAuditLog({
    actorId: actor.id,
    targetSeniorId: seniorId,
    action: "welfare_document_uploaded",
    details: {
      requestCode: doc.requestCode,
      documentType: input.documentType,
      sizeBytes: buffer.length,
    },
  });

  const hydrated = await WelfareAssistanceRequestModel.findById(doc._id).populate(
    REQUEST_POPULATE
  );
  return toRequestDto(hydrated!, actor.role);
}

export async function getProtectedWelfareDocumentFile(
  actor: PublicUser,
  requestId: string,
  documentId: string
): Promise<{
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  buffer: Buffer;
}> {
  assertValidObjectId(requestId, "requestId");
  assertValidObjectId(documentId, "documentId");

  const reqDoc = await WelfareAssistanceRequestModel.findById(requestId);
  if (!reqDoc) {
    throw new AppError(404, "Welfare assistance request not found", "NOT_FOUND");
  }

  assertActorCanAccessRequest(reqDoc, actor);

  const fileDoc = await WelfareDocumentModel.findOne({
    _id: documentId,
    request: reqDoc._id,
  }).select("+contentBase64");

  if (!fileDoc) {
    throw new AppError(404, "Supporting document not found", "DOCUMENT_NOT_FOUND");
  }

  await recordWelfareAuditLog({
    actorId: actor.id,
    targetSeniorId: reqDoc.senior.toString(),
    action: "welfare_document_accessed",
    details: {
      requestCode: reqDoc.requestCode,
      documentId: fileDoc._id.toString(),
      documentType: fileDoc.documentType,
    },
  });

  return {
    fileName: fileDoc.fileName,
    mimeType: fileDoc.mimeType,
    sizeBytes: fileDoc.sizeBytes,
    buffer: Buffer.from(decryptFieldAtRest(fileDoc.contentBase64), "base64"),
  };
}
