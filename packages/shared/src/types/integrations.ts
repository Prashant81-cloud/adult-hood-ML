import {
  INTEGRATION_AUTH_TYPES,
  INTEGRATION_CATEGORIES,
  INTEGRATION_CONNECTION_STATUSES,
  INTEGRATION_LOG_STATUSES,
  INTEGRATION_MODES,
} from "../constants/integrations.js";
import type { GrievanceUserSummary } from "./grievance.js";

export type IntegrationCategory = (typeof INTEGRATION_CATEGORIES)[number];
export type IntegrationMode = (typeof INTEGRATION_MODES)[number];
export type IntegrationAuthType = (typeof INTEGRATION_AUTH_TYPES)[number];
export type IntegrationConnectionStatus =
  (typeof INTEGRATION_CONNECTION_STATUSES)[number];
export type IntegrationLogStatus = (typeof INTEGRATION_LOG_STATUSES)[number];

export interface IntegrationConfigDto {
  id: string;
  integrationKey: string;
  name: string;
  category: IntegrationCategory;
  description: string;
  mode: IntegrationMode;
  baseUrl: string | null;
  authType: IntegrationAuthType;
  hasCredentials: boolean;
  retryPolicy: {
    maxRetries: number;
    backoffMs: number;
    timeoutMs: number;
  };
  connectionStatus: IntegrationConnectionStatus;
  lastCheckedAt: string | null;
  lastErrorMessage: string | null;
  isEnabled: boolean;
  updatedAt: string;
}

export interface IntegrationExecutionOutcome {
  integrationKey: string;
  category: IntegrationCategory;
  modeUsed: IntegrationMode;
  status: IntegrationLogStatus;
  externalConfirmed: boolean;
  attemptCount: number;
  httpStatus: number | null;
  durationMs: number;
  message: string;
  disclaimer: string | null;
}

export interface IntegrationLogDto {
  id: string;
  integrationKey: string;
  category: IntegrationCategory;
  action: string;
  modeUsed: IntegrationMode;
  status: IntegrationLogStatus;
  attemptCount: number;
  httpStatus: number | null;
  durationMs: number;
  responseSummary: string;
  errorMessage: string | null;
  triggeredBy: GrievanceUserSummary | null;
  createdAt: string;
}

export interface IntegrationsListData {
  integrations: IntegrationConfigDto[];
  logs: IntegrationLogDto[];
}

export interface IntegrationConfigData {
  integration: IntegrationConfigDto;
}

export interface IntegrationDispatchData {
  outcome: IntegrationExecutionOutcome;
  integration: IntegrationConfigDto;
  log: IntegrationLogDto;
}
