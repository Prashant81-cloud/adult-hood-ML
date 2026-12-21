export const INTEGRATION_CATEGORIES = [
  "government_pension_welfare",
  "government_identity",
  "senior_helpline",
  "police_control_room",
  "emergency_response",
  "healthcare_provider",
  "pharmacy_delivery",
] as const;

export const INTEGRATION_CATEGORY_LABELS: Record<
  (typeof INTEGRATION_CATEGORIES)[number],
  string
> = {
  government_pension_welfare: "Government Pension & Welfare",
  government_identity: "Government Identity Verification",
  senior_helpline: "Senior Citizen Helpline",
  police_control_room: "Police Control Room",
  emergency_response: "Emergency Medical Response",
  healthcare_provider: "Healthcare Provider Systems",
  pharmacy_delivery: "Authorized Pharmacy & Medicine Delivery",
};

export const INTEGRATION_MODES = ["demo_fallback", "live_http"] as const;

export const INTEGRATION_AUTH_TYPES = [
  "none",
  "api_key",
  "bearer_token",
  "basic",
  "oauth2_client_credentials",
] as const;

export const INTEGRATION_CONNECTION_STATUSES = [
  "unconfigured",
  "demo_mode",
  "connected",
  "error",
  "disabled",
] as const;

export const INTEGRATION_LOG_STATUSES = [
  "demo_fallback",
  "success",
  "failed",
  "rejected_no_integration",
] as const;
