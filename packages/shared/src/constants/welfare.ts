export const WELFARE_SCHEME_CATEGORIES = [
  "old_age_pension",
  "healthcare_assistance",
  "financial_assistance",
  "food_ration_assistance",
  "housing_assistance",
  "disability_assistance",
  "other_welfare",
] as const;

export const WELFARE_SCHEME_CATEGORY_LABELS: Record<
  (typeof WELFARE_SCHEME_CATEGORIES)[number],
  string
> = {
  old_age_pension: "Old-Age Pension",
  healthcare_assistance: "Healthcare Assistance",
  financial_assistance: "Financial Assistance",
  food_ration_assistance: "Food & Ration Assistance",
  housing_assistance: "Housing Assistance",
  disability_assistance: "Disability Assistance",
  other_welfare: "Other Senior Citizen Welfare",
};

export const WELFARE_APPLICATION_STATUSES = [
  "requested",
  "under_review",
  "documents_pending",
  "assistance_assigned",
  "application_in_progress",
  "submitted_by_user",
  "completed",
  "rejected",
] as const;

export const WELFARE_APPLICATION_STATUS_LABELS: Record<
  (typeof WELFARE_APPLICATION_STATUSES)[number],
  string
> = {
  requested: "Requested",
  under_review: "Under Review",
  documents_pending: "Documents Pending",
  assistance_assigned: "Assistance Assigned",
  application_in_progress: "Application In Progress",
  submitted_by_user: "Submitted by Applicant",
  completed: "Assistance Completed",
  rejected: "Rejected",
};

export const WELFARE_DOCUMENT_TYPES = [
  "identity_document",
  "age_proof",
  "address_proof",
  "income_certificate",
  "pension_document",
  "other",
] as const;

export const WELFARE_DOCUMENT_TYPE_LABELS: Record<
  (typeof WELFARE_DOCUMENT_TYPES)[number],
  string
> = {
  identity_document: "Identity Document",
  age_proof: "Age Proof",
  address_proof: "Address Proof",
  income_certificate: "Income Certificate",
  pension_document: "Pension Document",
  other: "Other Supporting Document",
};

export const WELFARE_ELIGIBILITY_DISCLAIMER =
  "Indicative guidance only. Official eligibility, benefit amounts, and approval are determined solely by the respective government department.";

export const WELFARE_SUBMISSION_DISCLAIMER =
  "adultHOOD coordinates application preparation and guidance only and does not submit applications directly to government portals.";
