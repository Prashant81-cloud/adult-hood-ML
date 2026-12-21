export const APP_NAME = "adultHOOD";

export const SUPPORTED_LANGUAGES = ["en", "hi"] as const;

export const LANGUAGE_LABELS: Record<(typeof SUPPORTED_LANGUAGES)[number], string> = {
  en: "English",
  hi: "Hindi (हिन्दी)",
};

export const API_HEALTH_STATUS = {
  OK: "ok",
  ERROR: "error",
} as const;

export const USER_ROLES = [
  "senior",
  "personnel",
  "volunteer",
  "admin",
] as const;

export const ROLE_LABELS: Record<(typeof USER_ROLES)[number], string> = {
  senior: "Senior Citizen",
  personnel: "Support Personnel",
  volunteer: "Community Volunteer",
  admin: "Administrator",
};

export const ROLE_DESCRIPTIONS: Record<(typeof USER_ROLES)[number], string> = {
  senior: "Access assistance requests, health & community support",
  personnel: "Coordinate service delivery and respond to assigned cases",
  volunteer: "Offer local assistance and community companionship",
  admin: "Oversee platform operations, accounts, and safety",
};

export const ROLE_PORTAL_PATHS: Record<(typeof USER_ROLES)[number], string> = {
  senior: "/senior",
  personnel: "/personnel",
  volunteer: "/volunteer",
  admin: "/admin",
};

export const ACCOUNT_STATUSES = [
  "active",
  "suspended",
  "inactive",
] as const;

export const ADMIN_AUDIT_ACTIONS = [
  "account_created",
  "admin_created",
  "account_updated",
  "account_deactivated",
  "account_reactivated",
  "password_reset",
  "role_changed",
  "password_changed",
  "identity_created",
  "identity_updated",
  "identity_document_submitted",
  "identity_submitted_for_verification",
  "identity_verified",
  "identity_rejected",
  "identity_verification_updated",
  "identity_qr_rotated",
  "identity_qr_revoked",
  "identity_document_accessed",
  "welfare_scheme_created",
  "welfare_scheme_updated",
  "welfare_request_created",
  "welfare_request_assigned",
  "welfare_request_status_updated",
  "welfare_document_uploaded",
  "welfare_document_accessed",
  "healthcare_provider_created",
  "healthcare_provider_updated",
  "healthcare_request_created",
  "healthcare_request_assigned",
  "healthcare_request_updated",
  "prescription_uploaded",
  "prescription_accessed",
  "integration_config_updated",
  "integration_executed",
  "login_success",
  "login_failed",
  "consent_updated",
  "consent_withdrawn",
  "data_export_requested",
  "data_correction_requested",
  "data_deletion_requested",
  "document_deleted",
  "retention_policy_updated",
  "retention_cleanup_run",
] as const;

export const AUTH_COOKIE_NAMES = {
  ACCESS_TOKEN: "adulthood_access_token",
  REFRESH_TOKEN: "adulthood_refresh_token",
} as const;

export * from "./grievance.js";
export * from "./assistant.js";
export * from "./emergency.js";
export * from "./wellness.js";
export * from "./community.js";
export * from "./notifications.js";
export * from "./identity.js";
export * from "./welfare.js";
export * from "./healthcare.js";
export * from "./integrations.js";
export * from "./privacy.js";
