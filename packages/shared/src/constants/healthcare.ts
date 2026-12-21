export const HEALTHCARE_PROVIDER_TYPES = [
  "doctor",
  "hospital",
  "clinic",
  "home_care",
  "diagnostic",
  "pharmacy",
] as const;

export const HEALTHCARE_PROVIDER_TYPE_LABELS: Record<
  (typeof HEALTHCARE_PROVIDER_TYPES)[number],
  string
> = {
  doctor: "Doctor",
  hospital: "Hospital",
  clinic: "Clinic",
  home_care: "Home Healthcare Provider",
  diagnostic: "Diagnostic Center",
  pharmacy: "Licensed Pharmacy Partner",
};

export const HEALTHCARE_PROVIDER_APPROVAL_STATUSES = [
  "pending",
  "approved",
  "suspended",
] as const;

export const HEALTHCARE_PROVIDER_VERIFICATION_STATUSES = [
  "unverified",
  "pending",
  "verified",
] as const;

export const HEALTHCARE_REQUEST_KINDS = [
  "appointment_assistance",
  "home_healthcare",
  "doctor_consultation",
  "medicine_delivery",
] as const;

export const HEALTHCARE_REQUEST_KIND_LABELS: Record<
  (typeof HEALTHCARE_REQUEST_KINDS)[number],
  string
> = {
  appointment_assistance: "Appointment Assistance",
  home_healthcare: "Home Healthcare Visit",
  doctor_consultation: "Doctor Consultation Support",
  medicine_delivery: "Medicine Delivery Assistance",
};

export const HEALTHCARE_REQUEST_STATUSES = [
  "requested",
  "under_review",
  "provider_assigned",
  "scheduled",
  "in_progress",
  "awaiting_partner_integration",
  "completed",
  "cancelled",
  "rejected",
] as const;

export const HEALTHCARE_REQUEST_STATUS_LABELS: Record<
  (typeof HEALTHCARE_REQUEST_STATUSES)[number],
  string
> = {
  requested: "Requested",
  under_review: "Under Review",
  provider_assigned: "Provider / Coordinator Assigned",
  scheduled: "Scheduled",
  in_progress: "In Progress",
  awaiting_partner_integration: "Awaiting Authorized Pharmacy Partner",
  completed: "Completed",
  cancelled: "Cancelled",
  rejected: "Rejected",
};

export const MEDICINE_PRESCRIPTION_STATES = [
  "not_applicable",
  "pending_manual_review",
  "partner_handoff_required",
  "rejected",
] as const;

export const MEDICINE_DELIVERY_DISCLAIMER =
  "adultHOOD does not automatically approve prescriptions, sell prescription medicines, or treat volunteers as licensed pharmacists. Actual medicine ordering and fulfillment require an authorized licensed pharmacy integration.";

export const PROVIDER_VERIFICATION_DISCLAIMER =
  "Provider verification status reflects explicit administrative credential checks completed on adultHOOD; unverified providers have not completed formal verification.";
