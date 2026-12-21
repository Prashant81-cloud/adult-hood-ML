import { z } from "zod";
import {
  CONSENT_CAPACITY_TYPES,
  CONSENT_CATEGORIES,
  DATA_SUBJECT_REQUEST_STATUSES,
  DATA_SUBJECT_REQUEST_TYPES,
} from "../constants/privacy.js";

export const consentCategorySchema = z.enum(CONSENT_CATEGORIES);
export const consentCapacitySchema = z.enum(CONSENT_CAPACITY_TYPES);
export const dataSubjectRequestTypeSchema = z.enum(DATA_SUBJECT_REQUEST_TYPES);
export const dataSubjectRequestStatusSchema = z.enum(
  DATA_SUBJECT_REQUEST_STATUSES
);

export const updateConsentsSchema = z
  .object({
    version: z.string().trim().min(2).max(40).default("2026-12-v1"),
    capacity: consentCapacitySchema.default("self"),
    representativeName: z.string().trim().max(120).nullable().optional(),
    representativeRelationship: z.string().trim().max(80).nullable().optional(),
    representativeAuthorityBasis: z
      .string()
      .trim()
      .max(200)
      .nullable()
      .optional(),
    decisions: z
      .array(
        z.object({
          category: consentCategorySchema,
          granted: z.boolean(),
        })
      )
      .min(1, "Provide at least one consent decision"),
  })
  .refine(
    (data) =>
      data.capacity !== "legal_representative" ||
      (Boolean(data.representativeName?.trim()) &&
        Boolean(data.representativeRelationship?.trim()) &&
        Boolean(data.representativeAuthorityBasis?.trim())),
    {
      message:
        "Legal representative name, relationship, and authority basis are required when consenting on behalf of a legally represented user",
      path: ["representativeName"],
    }
  );

export const createDataSubjectRequestSchema = z.object({
  requestType: dataSubjectRequestTypeSchema,
  targetArea: z
    .string()
    .trim()
    .min(2, "Specify target profile/record area")
    .max(100),
  details: z
    .string()
    .trim()
    .min(10, "Provide at least 10 characters describing your request")
    .max(1500),
});

export const adminReviewDataSubjectRequestSchema = z.object({
  status: dataSubjectRequestStatusSchema,
  resolutionNote: z.string().trim().max(800).optional(),
  legalHoldReason: z.string().trim().max(500).optional(),
});

export const updateRetentionPolicySchema = z.object({
  notificationsDays: z.number().int().min(1).max(3650).optional(),
  integrationLogsDays: z.number().int().min(7).max(3650).optional(),
  resolvedGrievancesDays: z.number().int().min(30).max(3650).optional(),
  closedEmergenciesDays: z.number().int().min(30).max(3650).optional(),
  auditLogsMinRetentionDays: z.number().int().min(365).max(3650).optional(),
  safetyReportsMinRetentionDays: z.number().int().min(365).max(3650).optional(),
  inactiveAccountGraceDays: z.number().int().min(30).max(3650).optional(),
});

export type UpdateConsentsInput = z.infer<typeof updateConsentsSchema>;
export type CreateDataSubjectRequestInput = z.infer<
  typeof createDataSubjectRequestSchema
>;
export type AdminReviewDataSubjectRequestInput = z.infer<
  typeof adminReviewDataSubjectRequestSchema
>;
export type UpdateRetentionPolicyInput = z.infer<
  typeof updateRetentionPolicySchema
>;
