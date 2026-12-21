import {
  ACCOUNT_STATUSES,
  API_HEALTH_STATUS,
  SUPPORTED_LANGUAGES,
  USER_ROLES,
} from "../constants/index.js";

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export type ApiHealthStatus =
  (typeof API_HEALTH_STATUS)[keyof typeof API_HEALTH_STATUS];

export interface ApiHealthResponse {
  status: ApiHealthStatus;
  message: string;
}

export type UserRole = (typeof USER_ROLES)[number];

export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  preferredLanguage: SupportedLanguage;
  phone: string | null;
  locality: string | null;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSessionData {
  user: PublicUser;
}

export interface PortalVerificationData {
  portal: UserRole;
  user: PublicUser;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message?: string;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  code?: string;
  errors?: Record<string, string[]>;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export * from "./grievance.js";
export * from "./assistant.js";
export * from "./emergency.js";
export * from "./wellness.js";
export * from "./community.js";
export * from "./notifications.js";
export * from "./admin-users.js";
export * from "./identity.js";
export * from "./welfare.js";
export * from "./healthcare.js";
export * from "./integrations.js";
export * from "./privacy.js";
