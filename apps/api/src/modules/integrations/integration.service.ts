import mongoose from "mongoose";
import type {
  AdminAuditAction,
  CreateIntegrationConfigInput,
  ExecuteIntegrationActionInput,
  IntegrationConfigDto,
  IntegrationDispatchData,
  IntegrationLogDto,
  IntegrationsListData,
  PublicUser,
  UpdateIntegrationConfigInput,
} from "@adulthood/shared";
import { AdminAuditLog } from "../../models/AdminAuditLog.js";
import { AppError } from "../../utils/errors.js";
import { assertValidObjectId, mapUserSummary } from "../../utils/mongoose.js";
import { encryptSecretAtRest } from "../../utils/secrets.js";
import {
  getIntegrationAdapter,
  INTEGRATION_SECRET_PURPOSE,
} from "./integration.adapter.js";
import {
  IntegrationConfigModel,
  IntegrationLogModel,
  type IntegrationConfigDocument,
  type IntegrationLogDocument,
} from "./integration.model.js";
import { ensureDefaultIntegrations } from "./integration.seed.js";

function toConfigDto(doc: IntegrationConfigDocument): IntegrationConfigDto {
  return {
    id: doc._id.toString(),
    integrationKey: doc.integrationKey,
    name: doc.name,
    category: doc.category,
    description: doc.description,
    mode: doc.mode,
    baseUrl: doc.baseUrl ?? null,
    authType: doc.authType,
    hasCredentials: Boolean(doc.authCredentialEncrypted),
    retryPolicy: {
      maxRetries: doc.retryPolicy?.maxRetries ?? 2,
      backoffMs: doc.retryPolicy?.backoffMs ?? 300,
      timeoutMs: doc.retryPolicy?.timeoutMs ?? 5000,
    },
    connectionStatus: doc.connectionStatus,
    lastCheckedAt: doc.lastCheckedAt ? doc.lastCheckedAt.toISOString() : null,
    lastErrorMessage: doc.lastErrorMessage ?? null,
    isEnabled: doc.isEnabled,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toLogDto(doc: IntegrationLogDocument): IntegrationLogDto {
  return {
    id: doc._id.toString(),
    integrationKey: doc.integrationKey,
    category: doc.category,
    action: doc.action,
    modeUsed: doc.modeUsed,
    status: doc.status,
    attemptCount: doc.attemptCount,
    httpStatus: doc.httpStatus ?? null,
    durationMs: doc.durationMs,
    responseSummary: doc.responseSummary,
    errorMessage: doc.errorMessage ?? null,
    triggeredBy: mapUserSummary(doc.triggeredBy),
    createdAt: doc.createdAt.toISOString(),
  };
}

async function recordIntegrationAudit(
  actorId: string,
  action: AdminAuditAction,
  details: Record<string, string | number | boolean | null>
): Promise<void> {
  await AdminAuditLog.create({
    actorId: new mongoose.Types.ObjectId(actorId),
    targetUserId: new mongoose.Types.ObjectId(actorId),
    action,
    details,
  });
}

export async function listIntegrationsAndLogs(): Promise<IntegrationsListData> {
  await ensureDefaultIntegrations();

  const [configs, logs] = await Promise.all([
    IntegrationConfigModel.find()
      .select("+authCredentialEncrypted")
      .sort({ category: 1, name: 1 }),
    IntegrationLogModel.find()
      .populate("triggeredBy", "name email role")
      .sort({ createdAt: -1 })
      .limit(50),
  ]);

  return {
    integrations: configs.map(toConfigDto),
    logs: logs.map(toLogDto),
  };
}

export async function createIntegrationConfig(
  admin: PublicUser,
  input: CreateIntegrationConfigInput
): Promise<IntegrationConfigDto> {
  const existing = await IntegrationConfigModel.findOne({
    integrationKey: input.integrationKey,
  }).select("_id");
  if (existing) {
    throw new AppError(
      409,
      "An integration with this key already exists",
      "INTEGRATION_EXISTS"
    );
  }

  const encrypted = input.authCredential
    ? encryptSecretAtRest(input.authCredential, INTEGRATION_SECRET_PURPOSE)
    : null;

  const doc = await IntegrationConfigModel.create({
    integrationKey: input.integrationKey,
    name: input.name,
    category: input.category,
    description: input.description,
    mode: input.mode,
    baseUrl: input.baseUrl ?? null,
    authType: input.authType,
    authCredentialEncrypted: encrypted,
    connectionStatus: !input.isEnabled
      ? "disabled"
      : input.mode === "demo_fallback"
        ? "demo_mode"
        : input.baseUrl
          ? "unconfigured"
          : "unconfigured",
    isEnabled: input.isEnabled,
  });

  await recordIntegrationAudit(admin.id, "integration_config_updated", {
    integrationKey: doc.integrationKey,
    created: true,
    mode: doc.mode,
  });

  return toConfigDto(doc);
}

export async function updateIntegrationConfig(
  admin: PublicUser,
  id: string,
  input: UpdateIntegrationConfigInput
): Promise<IntegrationConfigDto> {
  assertValidObjectId(id, "integrationId");
  const doc = await IntegrationConfigModel.findById(id).select(
    "+authCredentialEncrypted"
  );
  if (!doc) {
    throw new AppError(404, "Integration configuration not found", "NOT_FOUND");
  }

  if (input.name !== undefined) doc.name = input.name;
  if (input.description !== undefined) doc.description = input.description;
  if (input.mode !== undefined) doc.mode = input.mode;
  if (input.baseUrl !== undefined) doc.baseUrl = input.baseUrl;
  if (input.authType !== undefined) doc.authType = input.authType;
  if (input.authHeaderName !== undefined) {
    doc.authHeaderName = input.authHeaderName.trim() || null;
  }
  if (input.authCredential !== undefined) {
    doc.authCredentialEncrypted = input.authCredential
      ? encryptSecretAtRest(input.authCredential, INTEGRATION_SECRET_PURPOSE)
      : null;
  }
  if (input.retryPolicy !== undefined) {
    doc.retryPolicy = input.retryPolicy;
  }
  if (input.isEnabled !== undefined) {
    doc.isEnabled = input.isEnabled;
  }

  doc.connectionStatus = !doc.isEnabled
    ? "disabled"
    : doc.mode === "demo_fallback"
      ? "demo_mode"
      : doc.baseUrl
        ? "unconfigured"
        : "error";

  await doc.save();

  await recordIntegrationAudit(admin.id, "integration_config_updated", {
    integrationKey: doc.integrationKey,
    mode: doc.mode,
    isEnabled: doc.isEnabled,
    credentialUpdated: input.authCredential !== undefined,
  });

  return toConfigDto(doc);
}

export async function executeIntegrationAction(
  admin: PublicUser,
  id: string,
  input: ExecuteIntegrationActionInput
): Promise<IntegrationDispatchData> {
  assertValidObjectId(id, "integrationId");
  const doc = await IntegrationConfigModel.findById(id).select(
    "+authCredentialEncrypted"
  );
  if (!doc) {
    throw new AppError(404, "Integration configuration not found", "NOT_FOUND");
  }

  let outcome;
  if (!doc.isEnabled) {
    outcome = {
      integrationKey: doc.integrationKey,
      category: doc.category,
      modeUsed: doc.mode,
      status: "rejected_no_integration" as const,
      externalConfirmed: false,
      attemptCount: 1,
      httpStatus: null,
      durationMs: 1,
      message: `Integration "${doc.name}" is currently disabled by administrator policy.`,
      disclaimer: null,
    };
    doc.connectionStatus = "disabled";
  } else {
    const adapter = getIntegrationAdapter(doc.mode);
    outcome = await adapter.execute(doc, {
      action: input.action,
      entityReference: input.entityReference,
      payloadSummary: input.payloadSummary,
    });

    doc.lastCheckedAt = new Date();
    if (outcome.status === "success") {
      doc.connectionStatus = "connected";
      doc.lastErrorMessage = null;
    } else if (outcome.status === "demo_fallback") {
      doc.connectionStatus = "demo_mode";
      doc.lastErrorMessage = null;
    } else {
      doc.connectionStatus = "error";
      doc.lastErrorMessage = outcome.message;
    }
  }

  await doc.save();

  const logDoc = await IntegrationLogModel.create({
    integration: doc._id,
    integrationKey: doc.integrationKey,
    category: doc.category,
    action: input.action,
    modeUsed: outcome.modeUsed,
    status: outcome.status,
    attemptCount: outcome.attemptCount,
    httpStatus: outcome.httpStatus,
    durationMs: outcome.durationMs,
    responseSummary: outcome.message.slice(0, 500),
    errorMessage:
      outcome.status === "failed" || outcome.status === "rejected_no_integration"
        ? outcome.message.slice(0, 500)
        : null,
    triggeredBy: new mongoose.Types.ObjectId(admin.id),
  });

  await recordIntegrationAudit(admin.id, "integration_executed", {
    integrationKey: doc.integrationKey,
    action: input.action,
    status: outcome.status,
    externalConfirmed: outcome.externalConfirmed,
  });

  const populatedLog = await IntegrationLogModel.findById(logDoc._id).populate(
    "triggeredBy",
    "name email role"
  );

  return {
    outcome,
    integration: toConfigDto(doc),
    log: toLogDto(populatedLog!),
  };
}
