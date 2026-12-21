import type {
  IntegrationExecutionOutcome,
  IntegrationMode,
} from "@adulthood/shared";
import { decryptSecretAtRest } from "../../utils/secrets.js";
import type { IntegrationConfigDocument } from "./integration.model.js";

export const INTEGRATION_SECRET_PURPOSE = "adulthood-integration-auth-v1";

export interface AdapterInvocationInput {
  action: string;
  entityReference?: string;
  payloadSummary?: Record<string, unknown>;
}

export interface IntegrationProviderAdapter {
  readonly mode: IntegrationMode;
  execute(
    config: IntegrationConfigDocument,
    input: AdapterInvocationInput
  ): Promise<IntegrationExecutionOutcome>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildAuthHeaders(config: IntegrationConfigDocument): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  if (config.authType === "none" || !config.authCredentialEncrypted) {
    return headers;
  }

  const secret = decryptSecretAtRest(
    config.authCredentialEncrypted,
    INTEGRATION_SECRET_PURPOSE
  );
  if (!secret) {
    throw new Error("Stored integration credentials could not be decrypted");
  }

  if (config.authType === "bearer_token" || config.authType === "oauth2_client_credentials") {
    headers.Authorization = `Bearer ${secret}`;
  } else if (config.authType === "api_key") {
    headers[config.authHeaderName || "X-API-Key"] = secret;
  } else if (config.authType === "basic") {
    headers.Authorization = `Basic ${Buffer.from(secret, "utf8").toString("base64")}`;
  }

  return headers;
}

/**
 * Clearly labelled Demo Fallback adapter.
 * Never claims real emergency, police, government, or pharmacy submission succeeded.
 */
class DemoFallbackAdapter implements IntegrationProviderAdapter {
  public readonly mode = "demo_fallback" as const;

  async execute(
    config: IntegrationConfigDocument,
    input: AdapterInvocationInput
  ): Promise<IntegrationExecutionOutcome> {
    const start = Date.now();
    return {
      integrationKey: config.integrationKey,
      category: config.category,
      modeUsed: "demo_fallback",
      status: "demo_fallback",
      externalConfirmed: false,
      attemptCount: 1,
      httpStatus: null,
      durationMs: Math.max(1, Date.now() - start),
      message: `DEMO ADAPTER (${config.name}): action "${input.action}" recorded locally only. No external system was contacted or submitted.`,
      disclaimer:
        "DEMO FALLBACK ACTIVE: Official API credentials & endpoint are required before live government, helpline, police, emergency, healthcare, or pharmacy dispatch.",
    };
  }
}

/**
 * Authenticated HTTP adapter with timeout and bounded exponential-backoff retries.
 */
class LiveHttpIntegrationAdapter implements IntegrationProviderAdapter {
  public readonly mode = "live_http" as const;

  async execute(
    config: IntegrationConfigDocument,
    input: AdapterInvocationInput
  ): Promise<IntegrationExecutionOutcome> {
    const start = Date.now();

    if (!config.baseUrl) {
      return {
        integrationKey: config.integrationKey,
        category: config.category,
        modeUsed: "live_http",
        status: "rejected_no_integration",
        externalConfirmed: false,
        attemptCount: 1,
        httpStatus: null,
        durationMs: Math.max(1, Date.now() - start),
        message: `Live HTTP endpoint URL is not configured for ${config.name}.`,
        disclaimer: null,
      };
    }

    if (config.authType !== "none" && !config.authCredentialEncrypted) {
      return {
        integrationKey: config.integrationKey,
        category: config.category,
        modeUsed: "live_http",
        status: "rejected_no_integration",
        externalConfirmed: false,
        attemptCount: 1,
        httpStatus: null,
        durationMs: Math.max(1, Date.now() - start),
        message: `Authentication credentials (${config.authType}) are missing for ${config.name}.`,
        disclaimer: null,
      };
    }

    let headers: Record<string, string>;
    try {
      headers = buildAuthHeaders(config);
    } catch (err) {
      return {
        integrationKey: config.integrationKey,
        category: config.category,
        modeUsed: "live_http",
        status: "failed",
        externalConfirmed: false,
        attemptCount: 1,
        httpStatus: null,
        durationMs: Math.max(1, Date.now() - start),
        message:
          err instanceof Error ? err.message : "Authentication preparation failed",
        disclaimer: null,
      };
    }

    const maxRetries = Math.min(Math.max(config.retryPolicy?.maxRetries ?? 2, 0), 5);
    const baseBackoff = Math.max(config.retryPolicy?.backoffMs ?? 300, 50);
    const timeoutMs = Math.max(config.retryPolicy?.timeoutMs ?? 5000, 500);

    let lastHttpStatus: number | null = null;
    let lastError = "Request failed";

    for (let attempt = 1; attempt <= maxRetries + 1; attempt += 1) {
      try {
        const res = await fetch(config.baseUrl, {
          method: "POST",
          headers,
          body: JSON.stringify({
            action: input.action,
            entityReference: input.entityReference ?? null,
            payload: input.payloadSummary ?? {},
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });

        lastHttpStatus = res.status;

        if (res.ok) {
          return {
            integrationKey: config.integrationKey,
            category: config.category,
            modeUsed: "live_http",
            status: "success",
            externalConfirmed: true,
            attemptCount: attempt,
            httpStatus: res.status,
            durationMs: Math.max(1, Date.now() - start),
            message: `Live endpoint responded HTTP ${res.status} for ${config.name}.`,
            disclaimer: null,
          };
        }

        lastError = `Endpoint returned HTTP ${res.status}`;
        // Retry only on transient server/rate-limit codes
        if (res.status < 500 && res.status !== 429) {
          return {
            integrationKey: config.integrationKey,
            category: config.category,
            modeUsed: "live_http",
            status: "failed",
            externalConfirmed: false,
            attemptCount: attempt,
            httpStatus: res.status,
            durationMs: Math.max(1, Date.now() - start),
            message: `Rejected by external endpoint (${lastError}).`,
            disclaimer: null,
          };
        }
      } catch (err) {
        lastError =
          err instanceof Error ? err.message : "Network connection failed";
      }

      if (attempt <= maxRetries) {
        await sleep(Math.min(baseBackoff * attempt, 5000));
      }
    }

    return {
      integrationKey: config.integrationKey,
      category: config.category,
      modeUsed: "live_http",
      status: "failed",
      externalConfirmed: false,
      attemptCount: maxRetries + 1,
      httpStatus: lastHttpStatus,
      durationMs: Math.max(1, Date.now() - start),
      message: `Live integration failed after ${maxRetries + 1} attempt(s): ${lastError}`,
      disclaimer: null,
    };
  }
}

const adapters: Record<IntegrationMode, IntegrationProviderAdapter> = {
  demo_fallback: new DemoFallbackAdapter(),
  live_http: new LiveHttpIntegrationAdapter(),
};

export function getIntegrationAdapter(
  mode: IntegrationMode
): IntegrationProviderAdapter {
  return adapters[mode];
}
