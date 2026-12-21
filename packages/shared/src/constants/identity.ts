export const IDENTITY_VERIFICATION_STATUSES = [
  "unverified",
  "pending",
  "verified",
  "rejected",
] as const;

export const IDENTITY_DOCUMENT_TYPES = [
  "address_proof",
  "age_proof",
  "community_letter",
  "medical_id",
  "other",
] as const;

export const IDENTITY_DOCUMENT_REVIEW_STATUSES = [
  "pending",
  "accepted",
  "rejected",
] as const;

export const IDENTITY_GENDER_OPTIONS = [
  "female",
  "male",
  "non_binary",
  "prefer_not_to_say",
] as const;

export const IDENTITY_VERIFICATION_LABELS: Record<
  (typeof IDENTITY_VERIFICATION_STATUSES)[number],
  string
> = {
  unverified: "Unverified",
  pending: "Pending Verification",
  verified: "adultHOOD Verified",
  rejected: "Verification Rejected",
};

export const IDENTITY_DOCUMENT_TYPE_LABELS: Record<
  (typeof IDENTITY_DOCUMENT_TYPES)[number],
  string
> = {
  address_proof: "Address Proof",
  age_proof: "Age / Birthdate Proof",
  community_letter: "Community / Coordinator Attestation",
  medical_id: "Medical Card / Summary",
  other: "Other Supporting Document",
};

export const IDENTITY_GENDER_LABELS: Record<
  (typeof IDENTITY_GENDER_OPTIONS)[number],
  string
> = {
  female: "Female",
  male: "Male",
  non_binary: "Non-binary",
  prefer_not_to_say: "Prefer not to say",
};

export const IDENTITY_VERIFICATION_DISCLAIMER =
  "adultHOOD identity verification reflects an internal platform review only and is NOT an official government-issued identity verification.";

export const IDENTITY_PHOTO_MAX_BYTES = 350_000;
export const IDENTITY_DOCUMENT_MAX_BYTES = 1_500_000;

export const IDENTITY_ALLOWED_PHOTO_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const IDENTITY_ALLOWED_DOCUMENT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;
