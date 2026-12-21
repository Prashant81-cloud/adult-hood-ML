export const CONSENT_CATEGORIES = [
  "terms_and_conditions",
  "privacy_policy",
  "personal_info_processing",
  "location_access",
  "emergency_contact_sharing",
  "healthcare_info_processing",
  "document_storage",
  "optional_notifications",
  "ai_assistant_processing",
] as const;

export const CONSENT_CATEGORY_METADATA: Record<
  (typeof CONSENT_CATEGORIES)[number],
  { label: string; description: string; requiredForService: boolean }
> = {
  terms_and_conditions: {
    label: "Terms & Conditions",
    description:
      "Core platform usage terms governing adultHOOD senior citizen assistance coordination.",
    requiredForService: true,
  },
  privacy_policy: {
    label: "Privacy Policy",
    description:
      "Acknowledgement of how adultHOOD collects, protects, retains, and restricts personal data.",
    requiredForService: true,
  },
  personal_info_processing: {
    label: "Personal Profile & Welfare Guidance Processing",
    description:
      "Allow using saved Digital Senior Identity details (age, address, state) for optional welfare eligibility checks.",
    requiredForService: false,
  },
  location_access: {
    label: "Location Information Processing",
    description:
      "Allow processing browser GPS or manually entered coordinates for SOS alerts and nearby healthcare distance sorting.",
    requiredForService: false,
  },
  emergency_contact_sharing: {
    label: "Emergency Contact Processing",
    description:
      "Allow storing and surfacing designated emergency contacts on your digital ID card and during SOS coordination.",
    requiredForService: false,
  },
  healthcare_info_processing: {
    label: "Healthcare & Medicine Information",
    description:
      "Allow processing doctor appointments, home-care requests, and medicine coordination details.",
    requiredForService: false,
  },
  document_storage: {
    label: "Encrypted Document Storage",
    description:
      "Allow encrypted storage of supporting identity, welfare, and prescription files for coordinator/admin review.",
    requiredForService: false,
  },
  optional_notifications: {
    label: "Optional In-App Updates",
    description:
      "Receive non-emergency informational updates (safety & emergency alerts remain unaffected).",
    requiredForService: false,
  },
  ai_assistant_processing: {
    label: "AI Voice & Bilingual Assistant Processing",
    description:
      "Allow processing voice/text grievance conversations through adultHOOD assistant providers and deterministic fallback.",
    requiredForService: false,
  },
};

export const CONSENT_VERSION = "2026-12-v1";

export const CONSENT_CAPACITY_TYPES = ["self", "legal_representative"] as const;

export const DATA_SUBJECT_REQUEST_TYPES = ["correction", "deletion"] as const;

export const DATA_SUBJECT_REQUEST_STATUSES = [
  "submitted",
  "under_review",
  "approved",
  "completed",
  "rejected",
  "retained_legal_hold",
] as const;

export const DPDP_COMPLIANCE_NOTE =
  "adultHOOD implements technical controls aligned with the Digital Personal Data Protection Act, 2023 (granular consent, purpose limitation, withdrawal, DSAR export, correction/erasure, encryption at rest, and audit trails). Technical safeguards alone do not constitute legal certification; formal legal review, Data Protection Officer/grievance officer designation, and external partner DPAs are required before production launch.";
