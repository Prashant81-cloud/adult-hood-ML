import { z } from "zod";
import {
  IDENTITY_DOCUMENT_REVIEW_STATUSES,
  IDENTITY_DOCUMENT_TYPES,
  IDENTITY_GENDER_OPTIONS,
  IDENTITY_VERIFICATION_STATUSES,
} from "../constants/identity.js";

export const identityVerificationStatusSchema = z.enum(
  IDENTITY_VERIFICATION_STATUSES
);

export const identityDocumentTypeSchema = z.enum(IDENTITY_DOCUMENT_TYPES);

export const identityDocumentReviewStatusSchema = z.enum(
  IDENTITY_DOCUMENT_REVIEW_STATUSES
);

export const identityGenderSchema = z.enum(IDENTITY_GENDER_OPTIONS);

export const identityAddressSchema = z.object({
  line1: z.string().trim().min(3, "Address line 1 is required").max(160),
  line2: z.string().trim().max(120).nullable().optional(),
  city: z.string().trim().min(2, "City is required").max(80),
  state: z.string().trim().min(2, "State is required").max(80),
  postalCode: z.string().trim().min(3, "Postal code is required").max(20),
});

export const identityContactInfoSchema = z.object({
  phone: z.string().trim().min(7, "Phone number is required").max(30),
  alternatePhone: z.string().trim().max(30).nullable().optional(),
  email: z.string().trim().email("Invalid contact email").nullable().optional(),
});

export const identityEmergencyContactSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Emergency contact name is required")
    .max(100),
  relationship: z
    .string()
    .trim()
    .min(2, "Relationship is required")
    .max(60),
  phone: z
    .string()
    .trim()
    .min(7, "Emergency contact phone is required")
    .max(30),
});

export const updateSeniorIdentityProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(100)
      .optional(),
    dateOfBirth: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
      .nullable()
      .optional(),
    gender: identityGenderSchema.nullable().optional(),
    address: identityAddressSchema.nullable().optional(),
    contactInfo: identityContactInfoSchema.optional(),
    emergencyContact: identityEmergencyContactSchema.nullable().optional(),
  })
  .refine(
    (payload) =>
      payload.fullName !== undefined ||
      payload.dateOfBirth !== undefined ||
      payload.gender !== undefined ||
      payload.address !== undefined ||
      payload.contactInfo !== undefined ||
      payload.emergencyContact !== undefined,
    { message: "At least one identity field must be provided" }
  );

export const uploadIdentityPhotoSchema = z.object({
  photoDataUrl: z
    .string()
    .trim()
    .min(20, "Valid photo data URL is required")
    .nullable(),
});

export const uploadIdentityDocumentSchema = z.object({
  documentType: identityDocumentTypeSchema,
  title: z
    .string()
    .trim()
    .min(2, "Document title must be at least 2 characters")
    .max(100),
  fileName: z.string().trim().min(1, "File name is required").max(160),
  mimeType: z.enum([
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ]),
  contentBase64: z.string().trim().min(8, "Document content is required"),
});

export const submitIdentityVerificationSchema = z.object({
  note: z.string().trim().max(400).optional(),
});

export const adminReviewIdentitySchema = z
  .object({
    status: identityVerificationStatusSchema,
    reason: z.string().trim().max(500).optional(),
    note: z.string().trim().max(600).optional(),
    documentReviews: z
      .array(
        z.object({
          documentId: z.string().trim().min(1),
          reviewStatus: identityDocumentReviewStatusSchema,
          reviewNote: z.string().trim().max(300).optional(),
        })
      )
      .max(25)
      .optional(),
  })
  .refine(
    (data) =>
      data.status !== "rejected" ||
      (typeof data.reason === "string" && data.reason.trim().length >= 5),
    {
      message: "A rejection reason (at least 5 characters) is required",
      path: ["reason"],
    }
  );

export const adminIdentitiesQuerySchema = z.object({
  status: identityVerificationStatusSchema.optional(),
  search: z.string().trim().max(100).optional(),
});

export type UpdateSeniorIdentityProfileInput = z.infer<
  typeof updateSeniorIdentityProfileSchema
>;
export type UploadIdentityPhotoInput = z.infer<
  typeof uploadIdentityPhotoSchema
>;
export type UploadIdentityDocumentInput = z.infer<
  typeof uploadIdentityDocumentSchema
>;
export type SubmitIdentityVerificationInput = z.infer<
  typeof submitIdentityVerificationSchema
>;
export type AdminReviewIdentityInput = z.infer<
  typeof adminReviewIdentitySchema
>;
export type AdminIdentitiesQueryInput = z.infer<
  typeof adminIdentitiesQuerySchema
>;
