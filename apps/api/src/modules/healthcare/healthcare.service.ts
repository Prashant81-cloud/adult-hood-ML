import crypto from "node:crypto";
import mongoose from "mongoose";
import {
  IDENTITY_DOCUMENT_MAX_BYTES,
  MEDICINE_DELIVERY_DISCLAIMER,
  PROVIDER_VERIFICATION_DISCLAIMER,
  type AdminAuditAction,
  type AssignHealthcareRequestInput,
  type CreateHealthcareProviderInput,
  type CreateHealthcareRequestInput,
  type HealthcareAssistanceRequest,
  type HealthcareProvider,
  type HealthcareProviderDetailData,
  type HealthcareProvidersListData,
  type HealthcareProvidersQueryInput,
  type HealthcareRequestDetailData,
  type HealthcareRequestsListData,
  type HealthcareRequestsQueryInput,
  type PrescriptionDocumentSummary,
  type PublicUser,
  type UpdateHealthcareProviderInput,
  type UpdateHealthcareRequestStatusInput,
  type UploadPrescriptionInput,
} from "@adulthood/shared";
import { AdminAuditLog } from "../../models/AdminAuditLog.js";
import { User } from "../../models/User.js";
import {
  decodeBase64FilePayload,
  sanitizeUploadFileName,
  verifyUploadedMagicBytes,
} from "../../utils/documents.js";
import {
  decryptFieldAtRest,
  encryptFieldAtRest,
} from "../../utils/secrets.js";
import { AppError } from "../../utils/errors.js";
import {
  assertValidObjectId,
  generateTrackingCode,
  isPopulatedUserDoc,
  mapUserSummary,
} from "../../utils/mongoose.js";
import {
  createNotificationForUser,
  createNotificationsForRole,
} from "../notifications/notification.service.js";
import { assertConsentPermitted } from "../privacy/privacy.service.js";
import {
  HealthcareProviderModel,
  HealthcareRequestModel,
  PrescriptionDocumentModel,
  type HealthcareProviderDocument,
  type HealthcareRequestDocument,
  type PrescriptionDocumentRecord,
} from "./healthcare.model.js";

const REQUEST_POPULATE = [
  { path: "senior", select: "name email role" },
  { path: "assignedCoordinator", select: "name email role" },
  {
    path: "preferredProvider",
    select: "providerCode name providerType verificationStatus",
  },
  {
    path: "assignedProvider",
    select: "providerCode name providerType verificationStatus",
  },
  { path: "history.changedBy", select: "name email role" },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

function toProviderDto(
  doc: HealthcareProviderDocument,
  refCoords?: { lat: number; lng: number }
): HealthcareProvider {
  const distanceKm =
    refCoords && doc.coordinates
      ? haversineKm(
          refCoords.lat,
          refCoords.lng,
          doc.coordinates.lat,
          doc.coordinates.lng
        )
      : null;

  return {
    id: doc._id.toString(),
    providerCode: doc.providerCode,
    name: doc.name,
    providerType: doc.providerType,
    specialty: doc.specialty,
    servicesOffered: doc.servicesOffered ?? [],
    address: {
      line1: doc.address.line1,
      city: doc.address.city,
      state: doc.address.state,
      postalCode: doc.address.postalCode,
    },
    phone: doc.phone,
    operatingHours: doc.operatingHours,
    coordinates: doc.coordinates
      ? { lat: doc.coordinates.lat, lng: doc.coordinates.lng }
      : null,
    distanceKm,
    approvalStatus: doc.approvalStatus,
    verificationStatus: doc.verificationStatus,
    verifiedBy: mapUserSummary(doc.verifiedBy),
    verifiedAt: doc.verifiedAt ? doc.verifiedAt.toISOString() : null,
    verificationNote: doc.verificationNote ?? null,
    isActive: doc.isActive,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function extractProviderSummary(ref: unknown) {
  if (ref && typeof ref === "object" && "_id" in ref) {
    const p = ref as {
      _id: mongoose.Types.ObjectId;
      providerCode: string;
      name: string;
      providerType: HealthcareProvider["providerType"];
      verificationStatus: HealthcareProvider["verificationStatus"];
    };
    return {
      id: p._id.toString(),
      providerCode: p.providerCode,
      name: p.name,
      providerType: p.providerType,
      verificationStatus: p.verificationStatus,
    };
  }
  return null;
}

function toPrescriptionSummary(
  doc: PrescriptionDocumentRecord
): PrescriptionDocumentSummary {
  const uploadedBy = mapUserSummary(doc.uploadedBy);
  return {
    id: doc._id.toString(),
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

async function toRequestDto(
  doc: HealthcareRequestDocument
): Promise<HealthcareAssistanceRequest> {
  const senior = mapUserSummary(doc.senior);
  if (!senior) {
    throw new AppError(500, "Healthcare request senior missing", "DATA_ERROR");
  }

  const prescriptions = await PrescriptionDocumentModel.find({
    request: doc._id,
  })
    .populate("uploadedBy", "name email role")
    .sort({ createdAt: -1 });

  return {
    id: doc._id.toString(),
    requestCode: doc.requestCode,
    requestKind: doc.requestKind,
    title: doc.title,
    description: doc.description,
    preferredDateTime: doc.preferredDateTime ?? "",
    deliveryOrVisitAddress: doc.deliveryOrVisitAddress,
    contactPhone: doc.contactPhone,
    medicineDetails: doc.medicineDetails
      ? {
          medicineNames: doc.medicineDetails.medicineNames ?? [],
          dosageNotes: doc.medicineDetails.dosageNotes ?? "",
          requiresPrescription: Boolean(doc.medicineDetails.requiresPrescription),
          prescriptionState: doc.medicineDetails.prescriptionState,
        }
      : null,
    prescriptions: prescriptions.map(toPrescriptionSummary),
    status: doc.status,
    senior,
    preferredProvider: extractProviderSummary(doc.preferredProvider),
    assignedProvider: extractProviderSummary(doc.assignedProvider),
    assignedCoordinator: mapUserSummary(doc.assignedCoordinator),
    partnerIntegrationNote: doc.partnerIntegrationNote ?? null,
    disclaimer:
      doc.requestKind === "medicine_delivery"
        ? MEDICINE_DELIVERY_DISCLAIMER
        : PROVIDER_VERIFICATION_DISCLAIMER,
    history: (doc.history ?? []).map((h) => ({
      status: h.status,
      note: h.note,
      changedBy: mapUserSummary(h.changedBy) ?? senior,
      changedByRole: h.changedByRole,
      changedAt: h.changedAt.toISOString(),
    })),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

async function recordHealthcareAuditLog(params: {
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

function assertActorCanAccessHealthcareRequest(
  doc: HealthcareRequestDocument,
  actor: PublicUser
): void {
  if (actor.role === "admin") return;

  const seniorId = isPopulatedUserDoc(doc.senior)
    ? doc.senior._id.toString()
    : String(doc.senior);
  if (actor.role === "senior" && seniorId === actor.id) return;

  const coordinatorId = doc.assignedCoordinator
    ? isPopulatedUserDoc(doc.assignedCoordinator)
      ? doc.assignedCoordinator._id.toString()
      : String(doc.assignedCoordinator)
    : null;
  if (actor.role === "personnel" && coordinatorId === actor.id) return;

  throw new AppError(
    403,
    "You do not have permission to access this healthcare request",
    "FORBIDDEN"
  );
}

export async function listHealthcareProviders(
  actor: PublicUser,
  query: HealthcareProvidersQueryInput
): Promise<HealthcareProvidersListData> {
  const filter: Record<string, unknown> = {};
  if (!(actor.role === "admin" && query.includeAll)) {
    filter.approvalStatus = "approved";
    filter.isActive = true;
  }
  if (query.providerType) {
    filter.providerType = query.providerType;
  }
  if (query.city && query.city.trim()) {
    filter["address.city"] = new RegExp(escapeRegex(query.city.trim()), "i");
  }
  if (query.search && query.search.trim()) {
    const regex = new RegExp(escapeRegex(query.search.trim()), "i");
    filter.$or = [
      { name: regex },
      { specialty: regex },
      { servicesOffered: regex },
      { providerCode: regex },
    ];
  }

  const docs = await HealthcareProviderModel.find(filter)
    .populate("verifiedBy", "name email role")
    .sort({ createdAt: -1 });

  const refCoords =
    typeof query.lat === "number" && typeof query.lng === "number"
      ? { lat: query.lat, lng: query.lng }
      : undefined;

  const providers = docs.map((d) => toProviderDto(d, refCoords));
  if (refCoords) {
    providers.sort((a, b) => {
      if (a.distanceKm === null && b.distanceKm === null) return 0;
      if (a.distanceKm === null) return 1;
      if (b.distanceKm === null) return -1;
      return a.distanceKm - b.distanceKm;
    });
  }

  return { providers, total: providers.length };
}

export async function createHealthcareProvider(
  admin: PublicUser,
  input: CreateHealthcareProviderInput
): Promise<HealthcareProviderDetailData> {
  const providerCode = `PRV-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  // Providers NEVER default to verified or approved automatically
  const doc = await HealthcareProviderModel.create({
    providerCode,
    name: input.name,
    providerType: input.providerType,
    specialty: input.specialty,
    servicesOffered: input.servicesOffered,
    address: input.address,
    phone: input.phone,
    operatingHours: input.operatingHours,
    coordinates: input.coordinates ?? null,
    approvalStatus: "pending",
    verificationStatus: "unverified",
    verifiedBy: null,
    verifiedAt: null,
    isActive: true,
    createdBy: new mongoose.Types.ObjectId(admin.id),
  });

  await recordHealthcareAuditLog({
    actorId: admin.id,
    targetUserId: admin.id,
    action: "healthcare_provider_created",
    details: { providerCode: doc.providerCode, providerType: doc.providerType },
  });

  return { provider: toProviderDto(doc) };
}

export async function updateHealthcareProvider(
  admin: PublicUser,
  providerId: string,
  input: UpdateHealthcareProviderInput
): Promise<HealthcareProviderDetailData> {
  assertValidObjectId(providerId, "providerId");
  const doc = await HealthcareProviderModel.findById(providerId);
  if (!doc) {
    throw new AppError(404, "Healthcare provider not found", "PROVIDER_NOT_FOUND");
  }

  if (input.name !== undefined) doc.name = input.name;
  if (input.providerType !== undefined) doc.providerType = input.providerType;
  if (input.specialty !== undefined) doc.specialty = input.specialty;
  if (input.servicesOffered !== undefined) {
    doc.servicesOffered = input.servicesOffered;
  }
  if (input.address !== undefined) doc.address = input.address;
  if (input.phone !== undefined) doc.phone = input.phone;
  if (input.operatingHours !== undefined) {
    doc.operatingHours = input.operatingHours;
  }
  if (input.coordinates !== undefined) doc.coordinates = input.coordinates;
  if (input.approvalStatus !== undefined) {
    doc.approvalStatus = input.approvalStatus;
  }
  if (input.isActive !== undefined) doc.isActive = input.isActive;
  if (input.verificationNote !== undefined) {
    doc.verificationNote = input.verificationNote.trim() || null;
  }

  if (input.verificationStatus !== undefined) {
    doc.verificationStatus = input.verificationStatus;
    if (input.verificationStatus === "verified") {
      doc.verifiedBy = new mongoose.Types.ObjectId(admin.id);
      doc.verifiedAt = new Date();
    } else {
      doc.verifiedBy = null;
      doc.verifiedAt = null;
    }
  }

  await doc.save();

  await recordHealthcareAuditLog({
    actorId: admin.id,
    targetUserId: admin.id,
    action: "healthcare_provider_updated",
    details: {
      providerCode: doc.providerCode,
      approvalStatus: doc.approvalStatus,
      verificationStatus: doc.verificationStatus,
    },
  });

  const populated = await HealthcareProviderModel.findById(doc._id).populate(
    "verifiedBy",
    "name email role"
  );
  return { provider: toProviderDto(populated!) };
}

export async function createHealthcareRequest(
  senior: PublicUser,
  input: CreateHealthcareRequestInput
): Promise<HealthcareRequestDetailData> {
  await assertConsentPermitted(senior.id, "healthcare_info_processing");

  let preferredProviderId: mongoose.Types.ObjectId | null = null;
  if (input.preferredProviderId) {
    assertValidObjectId(input.preferredProviderId, "preferredProviderId");
    const provider = await HealthcareProviderModel.findById(
      input.preferredProviderId
    );
    if (!provider || provider.approvalStatus !== "approved" || !provider.isActive) {
      throw new AppError(
        400,
        "Selected healthcare provider is not active/approved",
        "INVALID_PROVIDER"
      );
    }
    preferredProviderId = provider._id;
  }

  const isMedicine = input.requestKind === "medicine_delivery";
  const requestCode = generateTrackingCode(isMedicine ? "MED" : "HCR");

  const doc = await HealthcareRequestModel.create({
    requestCode,
    requestKind: input.requestKind,
    title: input.title,
    description: input.description,
    preferredDateTime: input.preferredDateTime ?? "",
    deliveryOrVisitAddress: input.deliveryOrVisitAddress,
    contactPhone: input.contactPhone,
    medicineDetails: isMedicine
      ? {
          medicineNames: input.medicineDetails?.medicineNames ?? [],
          dosageNotes: input.medicineDetails?.dosageNotes ?? "",
          requiresPrescription:
            input.medicineDetails?.requiresPrescription ?? true,
          // Never auto-approved; requires manual coordination & licensed pharmacy partner
          prescriptionState: "pending_manual_review",
        }
      : null,
    status: "requested",
    senior: new mongoose.Types.ObjectId(senior.id),
    preferredProvider: preferredProviderId,
    partnerIntegrationNote: isMedicine
      ? "Requires authorized licensed pharmacy partner for ordering & fulfillment."
      : null,
    history: [
      {
        status: "requested",
        note: isMedicine
          ? "Medicine delivery assistance requested (pending coordinator review & authorized pharmacy fulfillment)"
          : "Healthcare assistance request submitted",
        changedBy: new mongoose.Types.ObjectId(senior.id),
        changedByRole: "senior",
        changedAt: new Date(),
      },
    ],
  });

  await recordHealthcareAuditLog({
    actorId: senior.id,
    targetUserId: senior.id,
    action: "healthcare_request_created",
    details: { requestCode: doc.requestCode, requestKind: doc.requestKind },
  });

  await createNotificationsForRole({
    role: "admin",
    category: "healthcare",
    title: isMedicine
      ? "New Medicine Assistance Request"
      : "New Healthcare Assistance Request",
    message: `${senior.name} created ${doc.requestCode} (${doc.title}).`,
    linkPath: "/admin",
    entityId: doc._id.toString(),
  });

  const populated = await HealthcareRequestModel.findById(doc._id).populate(
    REQUEST_POPULATE
  );
  return { request: await toRequestDto(populated!) };
}

export async function listHealthcareRequests(
  actor: PublicUser,
  query: HealthcareRequestsQueryInput
): Promise<HealthcareRequestsListData> {
  const filter: Record<string, unknown> = {};
  if (actor.role === "senior") {
    filter.senior = new mongoose.Types.ObjectId(actor.id);
  } else if (actor.role === "personnel") {
    filter.assignedCoordinator = new mongoose.Types.ObjectId(actor.id);
  } else if (actor.role === "volunteer") {
    // Volunteers are never treated as licensed pharmacists or clinical staff
    throw new AppError(
      403,
      "Volunteers cannot access clinical healthcare or prescription queues; use community home-assistance assignments.",
      "FORBIDDEN"
    );
  }

  if (query.requestKind) filter.requestKind = query.requestKind;
  if (query.status) filter.status = query.status;

  const docs = await HealthcareRequestModel.find(filter)
    .populate(REQUEST_POPULATE)
    .sort({ updatedAt: -1 });

  const requests = await Promise.all(
    docs
      .filter((doc) => Boolean(mapUserSummary(doc.senior)))
      .map(toRequestDto)
  );
  return { requests };
}

export async function uploadPrescriptionDocument(
  actor: PublicUser,
  requestId: string,
  input: UploadPrescriptionInput
): Promise<HealthcareRequestDetailData> {
  assertValidObjectId(requestId, "requestId");
  const doc = await HealthcareRequestModel.findById(requestId).populate(
    REQUEST_POPULATE
  );
  if (!doc) {
    throw new AppError(404, "Healthcare request not found", "NOT_FOUND");
  }

  const seniorId = isPopulatedUserDoc(doc.senior)
    ? doc.senior._id.toString()
    : String(doc.senior);

  // Strict authorization: ONLY owning senior or admin can upload prescription docs
  if (actor.role !== "admin" && !(actor.role === "senior" && seniorId === actor.id)) {
    throw new AppError(
      403,
      "Only the senior applicant or administrator can attach prescription documents",
      "FORBIDDEN"
    );
  }

  if (actor.role === "senior") {
    await assertConsentPermitted(actor.id, "document_storage");
  }

  const count = await PrescriptionDocumentModel.countDocuments({
    request: doc._id,
  });
  if (count >= 10) {
    throw new AppError(
      400,
      "Maximum of 10 prescription attachments per request reached",
      "DOCUMENT_LIMIT_EXCEEDED"
    );
  }

  const buffer = decodeBase64FilePayload(input.contentBase64);
  if (buffer.length === 0 || buffer.length > IDENTITY_DOCUMENT_MAX_BYTES) {
    throw new AppError(
      400,
      `Prescription file must be between 1 byte and ${Math.round(IDENTITY_DOCUMENT_MAX_BYTES / 1000)} KB`,
      "INVALID_DOCUMENT_SIZE"
    );
  }

  if (!verifyUploadedMagicBytes(buffer, input.mimeType)) {
    throw new AppError(
      400,
      "Prescription file contents do not match the declared file type",
      "INVALID_DOCUMENT_SIGNATURE"
    );
  }

  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  await PrescriptionDocumentModel.create({
    request: doc._id,
    senior: new mongoose.Types.ObjectId(seniorId),
    uploadedBy: new mongoose.Types.ObjectId(actor.id),
    title: input.title,
    fileName: sanitizeUploadFileName(input.fileName),
    mimeType: input.mimeType,
    sizeBytes: buffer.length,
    sha256,
    contentBase64: encryptFieldAtRest(buffer.toString("base64")),
  });

  await recordHealthcareAuditLog({
    actorId: actor.id,
    targetUserId: seniorId,
    action: "prescription_uploaded",
    details: { requestCode: doc.requestCode, sizeBytes: buffer.length },
  });

  const populated = await HealthcareRequestModel.findById(doc._id).populate(
    REQUEST_POPULATE
  );
  return { request: await toRequestDto(populated!) };
}

export async function getProtectedPrescriptionFile(
  actor: PublicUser,
  requestId: string,
  docId: string
): Promise<{
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  buffer: Buffer;
}> {
  assertValidObjectId(requestId, "requestId");
  assertValidObjectId(docId, "docId");

  const reqDoc = await HealthcareRequestModel.findById(requestId);
  if (!reqDoc) {
    throw new AppError(404, "Healthcare request not found", "NOT_FOUND");
  }

  const isOwnerSenior =
    actor.role === "senior" && reqDoc.senior.toString() === actor.id;
  const isAdmin = actor.role === "admin";

  // Strict prescription privacy: volunteers, unassigned staff, and other seniors blocked
  if (!isOwnerSenior && !isAdmin) {
    throw new AppError(
      403,
      "Only the owning senior or authorized administrator can access prescription documents",
      "FORBIDDEN"
    );
  }

  const fileDoc = await PrescriptionDocumentModel.findOne({
    _id: docId,
    request: reqDoc._id,
  }).select("+contentBase64");

  if (!fileDoc) {
    throw new AppError(404, "Prescription document not found", "DOCUMENT_NOT_FOUND");
  }

  await recordHealthcareAuditLog({
    actorId: actor.id,
    targetUserId: reqDoc.senior.toString(),
    action: "prescription_accessed",
    details: {
      requestCode: reqDoc.requestCode,
      documentId: fileDoc._id.toString(),
    },
  });

  return {
    fileName: fileDoc.fileName,
    mimeType: fileDoc.mimeType,
    sizeBytes: fileDoc.sizeBytes,
    buffer: Buffer.from(decryptFieldAtRest(fileDoc.contentBase64), "base64"),
  };
}

export async function assignHealthcareRequest(
  admin: PublicUser,
  requestId: string,
  input: AssignHealthcareRequestInput
): Promise<HealthcareRequestDetailData> {
  assertValidObjectId(requestId, "requestId");
  const doc = await HealthcareRequestModel.findById(requestId).populate(
    REQUEST_POPULATE
  );
  if (!doc) {
    throw new AppError(404, "Healthcare request not found", "NOT_FOUND");
  }

  if (!input.providerId && !input.coordinatorId) {
    throw new AppError(
      400,
      "Select an approved healthcare provider or active personnel coordinator",
      "VALIDATION_ERROR"
    );
  }

  if (input.providerId) {
    assertValidObjectId(input.providerId, "providerId");
    const provider = await HealthcareProviderModel.findById(input.providerId);
    if (!provider || provider.approvalStatus !== "approved" || !provider.isActive) {
      throw new AppError(
        400,
        "Assigned healthcare provider must be approved and active",
        "PROVIDER_NOT_APPROVED"
      );
    }
    doc.assignedProvider = provider._id;
  }

  let notifiedCoordinatorId: string | null = null;
  if (input.coordinatorId) {
    assertValidObjectId(input.coordinatorId, "coordinatorId");
    const staff = await User.findById(input.coordinatorId);
    if (!staff || staff.role !== "personnel" || staff.status !== "active") {
      throw new AppError(
        400,
        "Healthcare/medicine coordinator must be an active support personnel account (volunteers cannot act as licensed pharmacists)",
        "INVALID_COORDINATOR"
      );
    }
    doc.assignedCoordinator = staff._id;
    notifiedCoordinatorId = staff._id.toString();
  }

  doc.status =
    doc.requestKind === "medicine_delivery"
      ? "awaiting_partner_integration"
      : "provider_assigned";

  if (doc.requestKind === "medicine_delivery" && doc.medicineDetails) {
    doc.medicineDetails.prescriptionState = "partner_handoff_required";
  }

  doc.history.push({
    status: doc.status,
    note:
      input.note?.trim() ||
      (doc.requestKind === "medicine_delivery"
        ? "Assigned for licensed pharmacy partner handoff (no unauthorized fulfillment)"
        : "Assigned authorized provider / personnel coordinator"),
    changedBy: new mongoose.Types.ObjectId(admin.id),
    changedByRole: "admin",
    changedAt: new Date(),
  });

  await doc.save();

  const seniorId = isPopulatedUserDoc(doc.senior)
    ? doc.senior._id.toString()
    : String(doc.senior);

  await recordHealthcareAuditLog({
    actorId: admin.id,
    targetUserId: seniorId,
    action: "healthcare_request_assigned",
    details: { requestCode: doc.requestCode, status: doc.status },
  });

  await createNotificationForUser({
    recipientId: seniorId,
    category: "healthcare",
    title: "Healthcare Request Assigned",
    message: `Your request ${doc.requestCode} status updated to ${doc.status.replace(/_/g, " ")}.`,
    linkPath: "/senior",
    entityId: doc._id.toString(),
  });

  if (notifiedCoordinatorId) {
    await createNotificationForUser({
      recipientId: notifiedCoordinatorId,
      category: "healthcare",
      title: "New Healthcare Coordination Assignment",
      message: `You were assigned to coordinate ${doc.requestCode}.`,
      linkPath: "/personnel",
      entityId: doc._id.toString(),
    });
  }

  const populated = await HealthcareRequestModel.findById(doc._id).populate(
    REQUEST_POPULATE
  );
  return { request: await toRequestDto(populated!) };
}

export async function updateHealthcareRequestStatus(
  actor: PublicUser,
  requestId: string,
  input: UpdateHealthcareRequestStatusInput
): Promise<HealthcareRequestDetailData> {
  assertValidObjectId(requestId, "requestId");
  const doc = await HealthcareRequestModel.findById(requestId).populate(
    REQUEST_POPULATE
  );
  if (!doc) {
    throw new AppError(404, "Healthcare request not found", "NOT_FOUND");
  }

  assertActorCanAccessHealthcareRequest(doc, actor);

  if (actor.role === "senior" && input.status !== "cancelled") {
    throw new AppError(
      403,
      "Seniors can only cancel their own active healthcare requests",
      "FORBIDDEN"
    );
  }

  doc.status = input.status;
  doc.history.push({
    status: input.status,
    note: input.note?.trim() || `Status updated to ${input.status}`,
    changedBy: new mongoose.Types.ObjectId(actor.id),
    changedByRole: actor.role,
    changedAt: new Date(),
  });
  await doc.save();

  const seniorId = isPopulatedUserDoc(doc.senior)
    ? doc.senior._id.toString()
    : String(doc.senior);

  await recordHealthcareAuditLog({
    actorId: actor.id,
    targetUserId: seniorId,
    action: "healthcare_request_updated",
    details: { requestCode: doc.requestCode, status: input.status },
  });

  if (actor.role !== "senior") {
    await createNotificationForUser({
      recipientId: seniorId,
      category: "healthcare",
      title: "Healthcare Request Updated",
      message: `Request ${doc.requestCode} is now ${input.status.replace(/_/g, " ")}.`,
      linkPath: "/senior",
      entityId: doc._id.toString(),
    });
  }

  const populated = await HealthcareRequestModel.findById(doc._id).populate(
    REQUEST_POPULATE
  );
  return { request: await toRequestDto(populated!) };
}
