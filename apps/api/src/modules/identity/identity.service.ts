import crypto from "node:crypto";
import mongoose from "mongoose";
import {
  IDENTITY_DOCUMENT_MAX_BYTES,
  IDENTITY_PHOTO_MAX_BYTES,
  IDENTITY_VERIFICATION_DISCLAIMER,
  type AdminAuditAction,
  type AdminIdentitiesListData,
  type AdminIdentitiesQueryInput,
  type AdminIdentitySummaryCounts,
  type AdminReviewIdentityInput,
  type IdentityDocumentSummary,
  type PublicQrVerificationData,
  type PublicUser,
  type SeniorIdentityRecord,
  type SubmitIdentityVerificationInput,
  type UpdateSeniorIdentityProfileInput,
  type UploadIdentityDocumentInput,
} from "@adulthood/shared";
import { AdminAuditLog } from "../../models/AdminAuditLog.js";
import { User, type UserDocument } from "../../models/User.js";
import { AppError } from "../../utils/errors.js";
import {
  decodeBase64FilePayload,
  sanitizeUploadFileName,
  verifyUploadedMagicBytes,
} from "../../utils/documents.js";
import { assertValidObjectId, mapUserSummary } from "../../utils/mongoose.js";
import {
  decryptFieldAtRest,
  decryptJsonAtRest,
  encryptFieldAtRest,
  encryptJsonAtRest,
} from "../../utils/secrets.js";
import {
  createNotificationForUser,
  createNotificationsForRole,
} from "../notifications/notification.service.js";
import { assertConsentPermitted } from "../privacy/privacy.service.js";
import {
  buildQrVerificationPath,
  buildQrVerificationUrl,
  decryptQrVerificationToken,
  encryptQrVerificationToken,
  generateIdentityNumber,
  generateQrCodeDataUrl,
  generateQrVerificationToken,
  hashQrVerificationToken,
} from "./identity.crypto.js";
import {
  IdentityDocumentModel,
  SeniorIdentityModel,
  type IdentityDocumentRecord,
  type SeniorIdentityDocument,
} from "./identity.model.js";

const IDENTITY_POPULATE = [
  { path: "senior", select: "name email role" },
  { path: "verifiedBy", select: "name email role" },
  { path: "verificationHistory.changedBy", select: "name email role" },
];

const PHOTO_DATA_URL_REGEX =
  /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function recordIdentityAuditLog(params: {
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

function toDocumentSummary(doc: IdentityDocumentRecord): IdentityDocumentSummary {
  return {
    id: doc._id.toString(),
    documentType: doc.documentType,
    title: doc.title,
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    reviewStatus: doc.reviewStatus,
    reviewNote: doc.reviewNote ?? null,
    createdAt: doc.createdAt.toISOString(),
  };
}

export interface DecryptedIdentitySensitiveFields {
  dateOfBirth: string | null;
  address: {
    line1: string;
    line2: string | null;
    city: string;
    state: string;
    postalCode: string;
  } | null;
  emergencyContact: {
    name: string;
    relationship: string;
    phone: string;
  } | null;
}

export function extractIdentitySensitiveFields(
  doc: Pick<
    SeniorIdentityDocument,
    "sensitiveProfileEncrypted" | "dateOfBirth" | "address" | "emergencyContact"
  >
): DecryptedIdentitySensitiveFields {
  if (doc.sensitiveProfileEncrypted) {
    return decryptJsonAtRest<DecryptedIdentitySensitiveFields>(
      doc.sensitiveProfileEncrypted,
      {
        dateOfBirth: doc.dateOfBirth ?? null,
        address: doc.address
          ? {
              line1: doc.address.line1,
              line2: doc.address.line2 ?? null,
              city: doc.address.city,
              state: doc.address.state,
              postalCode: doc.address.postalCode,
            }
          : null,
        emergencyContact: doc.emergencyContact
          ? {
              name: doc.emergencyContact.name,
              relationship: doc.emergencyContact.relationship,
              phone: doc.emergencyContact.phone,
            }
          : null,
      }
    );
  }

  return {
    dateOfBirth: doc.dateOfBirth ?? null,
    address: doc.address
      ? {
          line1: doc.address.line1,
          line2: doc.address.line2 ?? null,
          city: doc.address.city,
          state: doc.address.state,
          postalCode: doc.address.postalCode,
        }
      : null,
    emergencyContact: doc.emergencyContact
      ? {
          name: doc.emergencyContact.name,
          relationship: doc.emergencyContact.relationship,
          phone: doc.emergencyContact.phone,
        }
      : null,
  };
}

async function toIdentityDto(
  doc: SeniorIdentityDocument,
  options: { includeQrCode?: boolean; includeReviewNotes?: boolean } = {}
): Promise<SeniorIdentityRecord> {
  const documents = await IdentityDocumentModel.find({
    identity: doc._id,
  }).sort({ createdAt: -1 });

  const senior = mapUserSummary(doc.senior);
  if (!senior) {
    throw new AppError(500, "Senior identity reference invalid", "DATA_ERROR");
  }

  const sensitive = extractIdentitySensitiveFields(doc);

  let qrTokenActive = false;
  let qrVerificationPath: string | null = null;
  let qrCodeDataUrl: string | null = null;

  if (doc.qrTokenEncrypted && !doc.qrTokenRevokedAt) {
    const rawToken = decryptQrVerificationToken(doc.qrTokenEncrypted);
    if (rawToken) {
      qrTokenActive = true;
      qrVerificationPath = buildQrVerificationPath(rawToken);
      if (options.includeQrCode) {
        qrCodeDataUrl = await generateQrCodeDataUrl(
          buildQrVerificationUrl(rawToken)
        );
      }
    }
  }

  return {
    id: doc._id.toString(),
    identityNumber: doc.identityNumber,
    senior,
    fullName: doc.fullName,
    photoDataUrl: doc.photoDataUrl ?? null,
    dateOfBirth: sensitive.dateOfBirth,
    gender: doc.gender ?? null,
    address: sensitive.address,
    contactInfo: {
      phone: doc.contactInfo?.phone ?? "",
      alternatePhone: doc.contactInfo?.alternatePhone ?? null,
      email: doc.contactInfo?.email ?? null,
    },
    emergencyContact: sensitive.emergencyContact,
    verificationStatus: doc.verificationStatus,
    verificationDisclaimer: IDENTITY_VERIFICATION_DISCLAIMER,
    verifiedBy: mapUserSummary(doc.verifiedBy),
    verifiedAt: doc.verifiedAt ? doc.verifiedAt.toISOString() : null,
    rejectionReason: doc.rejectionReason ?? null,
    reviewNotes: options.includeReviewNotes ? (doc.reviewNotes ?? null) : null,
    verificationHistory: (doc.verificationHistory ?? []).map((entry) => ({
      status: entry.status,
      changedBy: mapUserSummary(entry.changedBy),
      changedByRole: entry.changedByRole,
      reason: entry.reason ?? null,
      note: entry.note ?? null,
      timestamp: entry.timestamp.toISOString(),
    })),
    documents: documents.map(toDocumentSummary),
    qrTokenActive,
    qrVerificationPath,
    qrCodeDataUrl,
    qrTokenIssuedAt: doc.qrTokenIssuedAt
      ? doc.qrTokenIssuedAt.toISOString()
      : null,
    qrTokenRevokedAt: doc.qrTokenRevokedAt
      ? doc.qrTokenRevokedAt.toISOString()
      : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

/**
 * Ensures a SeniorIdentity exists for a senior user (idempotent).
 * Automatically generates a non-guessable adultHOOD identity number and random QR verification token.
 */
export async function ensureSeniorIdentityForUser(
  userOrId: UserDocument | string,
  actorId?: string
): Promise<SeniorIdentityDocument> {
  const user =
    typeof userOrId === "string" ? await User.findById(userOrId) : userOrId;

  if (!user) {
    throw new AppError(404, "Senior user not found", "USER_NOT_FOUND");
  }
  if (user.role !== "senior") {
    throw new AppError(
      403,
      "Digital senior identities are only issued for senior citizen accounts",
      "FORBIDDEN"
    );
  }

  const existing = await SeniorIdentityModel.findOne({ senior: user._id })
    .select("+qrTokenEncrypted")
    .populate(IDENTITY_POPULATE);
  if (existing) return existing;

  const rawToken = generateQrVerificationToken();
  const qrTokenHash = hashQrVerificationToken(rawToken);
  const qrTokenEncrypted = encryptQrVerificationToken(rawToken);
  const now = new Date();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const initialSensitive: DecryptedIdentitySensitiveFields = {
        dateOfBirth: null,
        address: user.locality
          ? {
              line1: user.locality,
              line2: null,
              city: "",
              state: "",
              postalCode: "",
            }
          : null,
        emergencyContact: null,
      };
      const created = await SeniorIdentityModel.create({
        identityNumber: generateIdentityNumber(),
        senior: user._id,
        fullName: user.name,
        contactInfo: {
          phone: user.phone ?? "",
          alternatePhone: null,
          email: user.email,
        },
        dateOfBirth: null,
        address: null,
        emergencyContact: null,
        sensitiveProfileEncrypted: encryptJsonAtRest(initialSensitive),
        verificationStatus: "unverified",
        verificationHistory: [
          {
            status: "unverified",
            changedBy: actorId ? new mongoose.Types.ObjectId(actorId) : user._id,
            changedByRole: actorId ? "admin" : "senior",
            note: "Digital adultHOOD identity initialized",
            timestamp: now,
          },
        ],
        qrTokenHash,
        qrTokenEncrypted,
        qrTokenIssuedAt: now,
        qrTokenRevokedAt: null,
      });

      await recordIdentityAuditLog({
        actorId: actorId ?? user._id.toString(),
        targetSeniorId: user._id.toString(),
        action: "identity_created",
        details: { identityNumber: created.identityNumber },
      });

      const hydrated = await SeniorIdentityModel.findById(created._id)
        .select("+qrTokenEncrypted")
        .populate(IDENTITY_POPULATE);
      return hydrated!;
    } catch (error) {
      const isDuplicateKey =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: number }).code === 11000;

      if (isDuplicateKey) {
        const raceExisting = await SeniorIdentityModel.findOne({
          senior: user._id,
        })
          .select("+qrTokenEncrypted")
          .populate(IDENTITY_POPULATE);
        if (raceExisting) return raceExisting;
        continue;
      }
      throw error;
    }
  }

  throw new AppError(
    500,
    "Could not allocate unique identity number",
    "IDENTITY_GENERATION_FAILED"
  );
}

export async function getMySeniorIdentity(
  seniorUserId: string
): Promise<SeniorIdentityRecord> {
  const doc = await ensureSeniorIdentityForUser(seniorUserId);
  return toIdentityDto(doc, { includeQrCode: true, includeReviewNotes: false });
}

export async function updateMyIdentityProfile(
  seniorUserId: string,
  input: UpdateSeniorIdentityProfileInput
): Promise<SeniorIdentityRecord> {
  if (input.emergencyContact) {
    await assertConsentPermitted(seniorUserId, "emergency_contact_sharing");
  }
  const doc = await ensureSeniorIdentityForUser(seniorUserId);
  const currentSensitive = extractIdentitySensitiveFields(doc);

  const coreChanged =
    (input.fullName !== undefined && input.fullName !== doc.fullName) ||
    (input.dateOfBirth !== undefined &&
      input.dateOfBirth !== currentSensitive.dateOfBirth);

  if (input.fullName !== undefined) doc.fullName = input.fullName;
  if (input.gender !== undefined) doc.gender = input.gender;
  if (input.contactInfo !== undefined) {
    doc.contactInfo = {
      phone: input.contactInfo.phone,
      alternatePhone: input.contactInfo.alternatePhone ?? null,
      email: input.contactInfo.email ?? null,
    };
  }

  const nextSensitive: DecryptedIdentitySensitiveFields = {
    dateOfBirth:
      input.dateOfBirth !== undefined
        ? input.dateOfBirth
        : currentSensitive.dateOfBirth,
    address:
      input.address !== undefined
        ? input.address
          ? {
              line1: input.address.line1,
              line2: input.address.line2 ?? null,
              city: input.address.city,
              state: input.address.state,
              postalCode: input.address.postalCode,
            }
          : null
        : currentSensitive.address,
    emergencyContact:
      input.emergencyContact !== undefined
        ? input.emergencyContact
        : currentSensitive.emergencyContact,
  };

  doc.sensitiveProfileEncrypted = encryptJsonAtRest(nextSensitive);
  doc.dateOfBirth = null;
  doc.address = null;
  doc.emergencyContact = null;

  if (coreChanged && doc.verificationStatus === "verified") {
    doc.verificationStatus = "unverified";
    doc.verifiedBy = null;
    doc.verifiedAt = null;
    doc.verificationHistory.push({
      status: "unverified",
      changedBy: new mongoose.Types.ObjectId(seniorUserId),
      changedByRole: "senior",
      note: "Core identity details modified; re-verification required",
      timestamp: new Date(),
    });
  }

  await doc.save();

  await recordIdentityAuditLog({
    actorId: seniorUserId,
    targetSeniorId: seniorUserId,
    action: "identity_updated",
    details: {
      identityNumber: doc.identityNumber,
      reverificationTriggered: Boolean(coreChanged),
    },
  });

  const populated = await SeniorIdentityModel.findById(doc._id)
    .select("+qrTokenEncrypted")
    .populate(IDENTITY_POPULATE);
  return toIdentityDto(populated!, {
    includeQrCode: true,
    includeReviewNotes: false,
  });
}

export async function updateMyIdentityPhoto(
  seniorUserId: string,
  photoDataUrl: string | null
): Promise<SeniorIdentityRecord> {
  const doc = await ensureSeniorIdentityForUser(seniorUserId);

  if (photoDataUrl !== null) {
    const match = PHOTO_DATA_URL_REGEX.exec(photoDataUrl);
    if (!match) {
      throw new AppError(
        400,
        "Photograph must be a JPEG, PNG, or WebP image",
        "INVALID_PHOTO_FORMAT"
      );
    }
    const mimeType = match[1];
    const buffer = Buffer.from(match[2], "base64");
    if (buffer.length === 0 || buffer.length > IDENTITY_PHOTO_MAX_BYTES) {
      throw new AppError(
        400,
        `Photograph must be under ${Math.round(IDENTITY_PHOTO_MAX_BYTES / 1000)} KB`,
        "PHOTO_TOO_LARGE"
      );
    }
    if (!verifyUploadedMagicBytes(buffer, mimeType)) {
      throw new AppError(
        400,
        "Photograph file signature does not match image format",
        "INVALID_PHOTO_SIGNATURE"
      );
    }
  }

  const changed = doc.photoDataUrl !== photoDataUrl;
  doc.photoDataUrl = photoDataUrl;

  if (changed && doc.verificationStatus === "verified") {
    doc.verificationStatus = "unverified";
    doc.verifiedBy = null;
    doc.verifiedAt = null;
    doc.verificationHistory.push({
      status: "unverified",
      changedBy: new mongoose.Types.ObjectId(seniorUserId),
      changedByRole: "senior",
      note: "Profile photograph updated; re-verification required",
      timestamp: new Date(),
    });
  }

  await doc.save();

  await recordIdentityAuditLog({
    actorId: seniorUserId,
    targetSeniorId: seniorUserId,
    action: "identity_updated",
    details: { identityNumber: doc.identityNumber, photoUpdated: true },
  });

  const populated = await SeniorIdentityModel.findById(doc._id)
    .select("+qrTokenEncrypted")
    .populate(IDENTITY_POPULATE);
  return toIdentityDto(populated!, {
    includeQrCode: true,
    includeReviewNotes: false,
  });
}

export async function uploadMyIdentityDocument(
  seniorUserId: string,
  input: UploadIdentityDocumentInput
): Promise<SeniorIdentityRecord> {
  await assertConsentPermitted(seniorUserId, "document_storage");
  const doc = await ensureSeniorIdentityForUser(seniorUserId);

  const existingCount = await IdentityDocumentModel.countDocuments({
    identity: doc._id,
  });
  if (existingCount >= 10) {
    throw new AppError(
      400,
      "Maximum of 10 supporting documents per identity reached",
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

  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const safeName = sanitizeUploadFileName(input.fileName);

  await IdentityDocumentModel.create({
    identity: doc._id,
    senior: doc.senior,
    documentType: input.documentType,
    title: input.title,
    fileName: safeName,
    mimeType: input.mimeType,
    sizeBytes: buffer.length,
    sha256,
    contentBase64: encryptFieldAtRest(buffer.toString("base64")),
    reviewStatus: "pending",
  });

  await recordIdentityAuditLog({
    actorId: seniorUserId,
    targetSeniorId: seniorUserId,
    action: "identity_document_submitted",
    details: {
      identityNumber: doc.identityNumber,
      documentType: input.documentType,
      sizeBytes: buffer.length,
    },
  });

  const populated = await SeniorIdentityModel.findById(doc._id)
    .select("+qrTokenEncrypted")
    .populate(IDENTITY_POPULATE);
  return toIdentityDto(populated!, {
    includeQrCode: true,
    includeReviewNotes: false,
  });
}

export async function deleteMyIdentityDocument(
  seniorUserId: string,
  documentId: string
): Promise<SeniorIdentityRecord> {
  assertValidObjectId(documentId, "documentId");
  const doc = await ensureSeniorIdentityForUser(seniorUserId);

  const deleted = await IdentityDocumentModel.findOneAndDelete({
    _id: documentId,
    identity: doc._id,
    senior: doc.senior,
  });

  if (!deleted) {
    throw new AppError(404, "Supporting document not found", "DOCUMENT_NOT_FOUND");
  }

  const populated = await SeniorIdentityModel.findById(doc._id)
    .select("+qrTokenEncrypted")
    .populate(IDENTITY_POPULATE);
  return toIdentityDto(populated!, {
    includeQrCode: true,
    includeReviewNotes: false,
  });
}

export async function submitMyIdentityForVerification(
  seniorUserId: string,
  input: SubmitIdentityVerificationInput
): Promise<SeniorIdentityRecord> {
  const doc = await ensureSeniorIdentityForUser(seniorUserId);

  if (doc.verificationStatus === "verified") {
    throw new AppError(
      400,
      "Your identity is already verified on adultHOOD",
      "ALREADY_VERIFIED"
    );
  }

  const sensitive = extractIdentitySensitiveFields(doc);
  if (
    !sensitive.address?.line1 ||
    !sensitive.address?.city ||
    !sensitive.address?.state ||
    !sensitive.address?.postalCode ||
    !doc.contactInfo?.phone ||
    !sensitive.emergencyContact?.name ||
    !sensitive.emergencyContact?.phone
  ) {
    throw new AppError(
      400,
      "Please complete your full address, phone number, and emergency contact before submitting for verification",
      "INCOMPLETE_IDENTITY_PROFILE"
    );
  }

  const docCount = await IdentityDocumentModel.countDocuments({
    identity: doc._id,
  });
  if (docCount === 0) {
    throw new AppError(
      400,
      "Please attach at least one supporting document before requesting verification",
      "SUPPORTING_DOCUMENT_REQUIRED"
    );
  }

  doc.verificationStatus = "pending";
  doc.rejectionReason = null;
  doc.verificationHistory.push({
    status: "pending",
    changedBy: new mongoose.Types.ObjectId(seniorUserId),
    changedByRole: "senior",
    note: input.note?.trim() || "Submitted profile and documents for verification",
    timestamp: new Date(),
  });

  await doc.save();

  await recordIdentityAuditLog({
    actorId: seniorUserId,
    targetSeniorId: seniorUserId,
    action: "identity_submitted_for_verification",
    details: {
      identityNumber: doc.identityNumber,
      documentsCount: docCount,
    },
  });

  await createNotificationsForRole({
    role: "admin",
    category: "identity",
    title: "Senior Identity Verification Requested",
    message: `${doc.fullName} (${doc.identityNumber}) submitted identity details for platform review.`,
    linkPath: "/admin",
    entityId: doc._id.toString(),
  });

  const populated = await SeniorIdentityModel.findById(doc._id)
    .select("+qrTokenEncrypted")
    .populate(IDENTITY_POPULATE);
  return toIdentityDto(populated!, {
    includeQrCode: true,
    includeReviewNotes: false,
  });
}

export async function rotateSeniorQrToken(
  actor: PublicUser,
  targetIdentityId?: string
): Promise<SeniorIdentityRecord> {
  const doc = targetIdentityId
    ? await (async () => {
        assertValidObjectId(targetIdentityId, "identityId");
        const found = await SeniorIdentityModel.findById(targetIdentityId)
          .select("+qrTokenEncrypted")
          .populate(IDENTITY_POPULATE);
        if (!found) {
          throw new AppError(404, "Senior identity not found", "IDENTITY_NOT_FOUND");
        }
        return found;
      })()
    : await ensureSeniorIdentityForUser(actor.id);

  if (actor.role !== "admin" && doc.senior._id?.toString() !== actor.id && doc.senior.toString() !== actor.id) {
    throw new AppError(403, "Forbidden", "FORBIDDEN");
  }

  const rawToken = generateQrVerificationToken();
  doc.qrTokenHash = hashQrVerificationToken(rawToken);
  doc.qrTokenEncrypted = encryptQrVerificationToken(rawToken);
  doc.qrTokenIssuedAt = new Date();
  doc.qrTokenRevokedAt = null;
  await doc.save();

  const targetSeniorId =
    mapUserSummary(doc.senior)?.id ?? doc.senior.toString();

  await recordIdentityAuditLog({
    actorId: actor.id,
    targetSeniorId,
    action: "identity_qr_rotated",
    details: { identityNumber: doc.identityNumber },
  });

  const populated = await SeniorIdentityModel.findById(doc._id)
    .select("+qrTokenEncrypted")
    .populate(IDENTITY_POPULATE);
  return toIdentityDto(populated!, {
    includeQrCode: true,
    includeReviewNotes: actor.role === "admin",
  });
}

export async function revokeSeniorQrToken(
  actor: PublicUser,
  targetIdentityId?: string
): Promise<SeniorIdentityRecord> {
  const doc = targetIdentityId
    ? await (async () => {
        assertValidObjectId(targetIdentityId, "identityId");
        const found = await SeniorIdentityModel.findById(targetIdentityId)
          .select("+qrTokenEncrypted")
          .populate(IDENTITY_POPULATE);
        if (!found) {
          throw new AppError(404, "Senior identity not found", "IDENTITY_NOT_FOUND");
        }
        return found;
      })()
    : await ensureSeniorIdentityForUser(actor.id);

  if (actor.role !== "admin" && mapUserSummary(doc.senior)?.id !== actor.id) {
    throw new AppError(403, "Forbidden", "FORBIDDEN");
  }

  await SeniorIdentityModel.updateOne(
    { _id: doc._id },
    {
      $unset: { qrTokenHash: 1, qrTokenEncrypted: 1 },
      $set: { qrTokenRevokedAt: new Date() },
    }
  );

  const targetSeniorId =
    mapUserSummary(doc.senior)?.id ?? doc.senior.toString();

  await recordIdentityAuditLog({
    actorId: actor.id,
    targetSeniorId,
    action: "identity_qr_revoked",
    details: { identityNumber: doc.identityNumber },
  });

  const populated = await SeniorIdentityModel.findById(doc._id)
    .select("+qrTokenEncrypted")
    .populate(IDENTITY_POPULATE);
  return toIdentityDto(populated!, {
    includeQrCode: true,
    includeReviewNotes: actor.role === "admin",
  });
}

/**
 * Public non-enumerable QR verification lookup.
 * Returns only minimal non-sensitive status fields and never leaks addresses, phones, DOB, photos, or documents.
 */
export async function verifyPublicQrToken(
  rawToken: string
): Promise<PublicQrVerificationData> {
  const trimmed = rawToken.trim();
  if (trimmed.length < 16 || trimmed.length > 128) {
    throw new AppError(
      404,
      "Verification record not found or token has been revoked",
      "VERIFICATION_NOT_FOUND"
    );
  }

  const tokenHash = hashQrVerificationToken(trimmed);
  const doc = await SeniorIdentityModel.findOne({
    qrTokenHash: tokenHash,
    qrTokenRevokedAt: null,
  }).select("identityNumber fullName verificationStatus verifiedAt updatedAt senior");

  if (!doc) {
    throw new AppError(
      404,
      "Verification record not found or token has been revoked",
      "VERIFICATION_NOT_FOUND"
    );
  }

  const seniorUser = await User.findById(doc.senior).select("status");
  if (!seniorUser || seniorUser.status !== "active") {
    throw new AppError(
      404,
      "Verification record not found or token has been revoked",
      "VERIFICATION_NOT_FOUND"
    );
  }

  return {
    identityNumber: doc.identityNumber,
    fullName: doc.fullName,
    verificationStatus: doc.verificationStatus,
    verifiedAt: doc.verifiedAt ? doc.verifiedAt.toISOString() : null,
    isPlatformVerified: doc.verificationStatus === "verified",
    verificationDisclaimer: IDENTITY_VERIFICATION_DISCLAIMER,
    lastUpdatedAt: doc.updatedAt.toISOString(),
  };
}

export async function listAdminSeniorIdentities(
  query: AdminIdentitiesQueryInput
): Promise<AdminIdentitiesListData> {
  const filter: Record<string, unknown> = {};
  if (query.status) {
    filter.verificationStatus = query.status;
  }
  if (query.search && query.search.trim().length > 0) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    filter.$or = [
      { identityNumber: regex },
      { fullName: regex },
      { "contactInfo.phone": regex },
      { "contactInfo.email": regex },
    ];
  }

  const [docs, allStatuses] = await Promise.all([
    SeniorIdentityModel.find(filter)
      .select("+qrTokenEncrypted")
      .populate(IDENTITY_POPULATE)
      .sort({ updatedAt: -1 }),
    SeniorIdentityModel.find().select("verificationStatus").lean(),
  ]);

  const summary: AdminIdentitySummaryCounts = {
    total: allStatuses.length,
    unverified: 0,
    pending: 0,
    verified: 0,
    rejected: 0,
  };

  for (const row of allStatuses) {
    summary[row.verificationStatus] += 1;
  }

  const identities = await Promise.all(
    docs.map((doc) =>
      toIdentityDto(doc, { includeQrCode: false, includeReviewNotes: true })
    )
  );

  return { identities, summary };
}

export async function getAdminIdentityById(
  identityId: string
): Promise<SeniorIdentityRecord> {
  assertValidObjectId(identityId, "identityId");

  const doc = await SeniorIdentityModel.findById(identityId)
    .select("+qrTokenEncrypted")
    .populate(IDENTITY_POPULATE);
  if (!doc) {
    throw new AppError(404, "Senior identity not found", "IDENTITY_NOT_FOUND");
  }

  return toIdentityDto(doc, { includeQrCode: true, includeReviewNotes: true });
}

export async function reviewSeniorIdentityByAdmin(
  adminUser: PublicUser,
  identityId: string,
  input: AdminReviewIdentityInput
): Promise<SeniorIdentityRecord> {
  assertValidObjectId(identityId, "identityId");

  const doc = await SeniorIdentityModel.findById(identityId)
    .select("+qrTokenEncrypted")
    .populate(IDENTITY_POPULATE);
  if (!doc) {
    throw new AppError(404, "Senior identity not found", "IDENTITY_NOT_FOUND");
  }

  if (input.documentReviews && input.documentReviews.length > 0) {
    for (const item of input.documentReviews) {
      assertValidObjectId(item.documentId, "documentId");
      await IdentityDocumentModel.updateOne(
        { _id: item.documentId, identity: doc._id },
        {
          $set: {
            reviewStatus: item.reviewStatus,
            reviewNote: item.reviewNote?.trim() || null,
          },
        }
      );
    }
  }

  doc.verificationStatus = input.status;
  if (input.note !== undefined) {
    doc.reviewNotes = input.note.trim() || null;
  }

  if (input.status === "verified") {
    doc.verifiedBy = new mongoose.Types.ObjectId(adminUser.id);
    doc.verifiedAt = new Date();
    doc.rejectionReason = null;
  } else if (input.status === "rejected") {
    doc.verifiedBy = null;
    doc.verifiedAt = null;
    doc.rejectionReason = input.reason?.trim() ?? null;
  } else {
    doc.verifiedBy = null;
    doc.verifiedAt = null;
    doc.rejectionReason = null;
  }

  doc.verificationHistory.push({
    status: input.status,
    changedBy: new mongoose.Types.ObjectId(adminUser.id),
    changedByRole: "admin",
    reason: input.status === "rejected" ? (input.reason?.trim() || null) : null,
    note: input.note?.trim() || null,
    timestamp: new Date(),
  });

  await doc.save();

  const targetSeniorId =
    mapUserSummary(doc.senior)?.id ?? doc.senior.toString();

  const auditAction: AdminAuditAction =
    input.status === "verified"
      ? "identity_verified"
      : input.status === "rejected"
        ? "identity_rejected"
        : "identity_verification_updated";

  await recordIdentityAuditLog({
    actorId: adminUser.id,
    targetSeniorId,
    action: auditAction,
    details: {
      identityNumber: doc.identityNumber,
      status: input.status,
      hasRejectionReason: Boolean(input.reason?.trim()),
    },
  });

  const statusMessage =
    input.status === "verified"
      ? `Your adultHOOD Digital Identity (${doc.identityNumber}) has been platform-verified.`
      : input.status === "rejected"
        ? `Your verification submission (${doc.identityNumber}) requires attention: ${input.reason?.trim() ?? "See review notes."}`
        : `Your identity verification status (${doc.identityNumber}) was updated to ${input.status}.`;

  await createNotificationForUser({
    recipientId: targetSeniorId,
    category: "identity",
    title:
      input.status === "verified"
        ? "Digital Identity Verified"
        : input.status === "rejected"
          ? "Verification Needs Attention"
          : "Identity Status Updated",
    message: statusMessage,
    linkPath: "/senior",
    entityId: doc._id.toString(),
  });

  const populated = await SeniorIdentityModel.findById(doc._id)
    .select("+qrTokenEncrypted")
    .populate(IDENTITY_POPULATE);
  return toIdentityDto(populated!, {
    includeQrCode: true,
    includeReviewNotes: true,
  });
}

export async function getProtectedIdentityDocumentFile(
  actor: PublicUser,
  identityId: string,
  documentId: string
): Promise<{
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  buffer: Buffer;
}> {
  assertValidObjectId(identityId, "identityId");
  assertValidObjectId(documentId, "documentId");

  const identity = await SeniorIdentityModel.findById(identityId).select(
    "senior identityNumber"
  );
  if (!identity) {
    throw new AppError(404, "Senior identity not found", "IDENTITY_NOT_FOUND");
  }

  const isOwnerSenior =
    actor.role === "senior" && identity.senior.toString() === actor.id;
  const isAdmin = actor.role === "admin";

  if (!isOwnerSenior && !isAdmin) {
    throw new AppError(
      403,
      "Only the owning senior or an authorized administrator can access identity documents",
      "FORBIDDEN"
    );
  }

  const doc = await IdentityDocumentModel.findOne({
    _id: documentId,
    identity: identity._id,
  }).select("+contentBase64");

  if (!doc) {
    throw new AppError(404, "Supporting document not found", "DOCUMENT_NOT_FOUND");
  }

  await recordIdentityAuditLog({
    actorId: actor.id,
    targetSeniorId: identity.senior.toString(),
    action: "identity_document_accessed",
    details: {
      identityNumber: identity.identityNumber,
      documentId: doc._id.toString(),
      documentType: doc.documentType,
    },
  });

  const decryptedBase64 = decryptFieldAtRest(doc.contentBase64);
  return {
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    buffer: Buffer.from(decryptedBase64, "base64"),
  };
}
