import { z } from "zod";
import {
  WELFARE_APPLICATION_STATUSES,
  WELFARE_DOCUMENT_TYPES,
  WELFARE_SCHEME_CATEGORIES,
} from "../constants/welfare.js";

export const welfareSchemeCategorySchema = z.enum(WELFARE_SCHEME_CATEGORIES);
export const welfareApplicationStatusSchema = z.enum(
  WELFARE_APPLICATION_STATUSES
);
export const welfareDocumentTypeSchema = z.enum(WELFARE_DOCUMENT_TYPES);

const nonEmptyLinesSchema = z
  .array(z.string().trim().min(2).max(400))
  .min(1, "At least one item is required")
  .max(25);

export const welfareGeographicAvailabilitySchema = z.object({
  level: z.enum(["central", "state"]),
  state: z.string().trim().min(2, "State/scope is required").max(80),
  districts: z.array(z.string().trim().min(2).max(80)).max(60).default([]),
});

export const createWelfareSchemeSchema = z.object({
  name: z.string().trim().min(3, "Scheme name is required").max(160),
  category: welfareSchemeCategorySchema,
  description: z.string().trim().min(10, "Description is required").max(2000),
  governmentDepartment: z
    .string()
    .trim()
    .min(3, "Government department is required")
    .max(200),
  eligibilityCriteria: nonEmptyLinesSchema,
  minimumAge: z.number().int().min(0).max(120).nullable().optional(),
  benefits: nonEmptyLinesSchema,
  requiredDocuments: nonEmptyLinesSchema,
  applicationProcedure: nonEmptyLinesSchema,
  officialUrl: z
    .string()
    .trim()
    .url("Official portal URL must be valid")
    .refine(
      (url) => url.startsWith("https://") || url.startsWith("http://"),
      "Official URL must start with http:// or https://"
    ),
  sourcePortalName: z
    .string()
    .trim()
    .min(2, "Source portal name is required")
    .max(140),
  geographicAvailability: welfareGeographicAvailabilitySchema,
  lastVerifiedDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format"),
  isActive: z.boolean().default(true),
});

export const updateWelfareSchemeSchema = createWelfareSchemeSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one scheme field must be updated",
  });

export const welfareSchemesQuerySchema = z.object({
  category: welfareSchemeCategorySchema.optional(),
  search: z.string().trim().max(100).optional(),
  state: z.string().trim().max(80).optional(),
  district: z.string().trim().max(80).optional(),
  includeInactive: z.coerce.boolean().optional(),
  useProfileConsent: z.coerce.boolean().optional(),
});

export const createWelfareRequestSchema = z.object({
  schemeId: z.string().trim().min(1, "Scheme selection is required"),
  applicantNotes: z.string().trim().max(1000).default(""),
  consentProfileGuidance: z.boolean().default(false),
});

export const uploadWelfareDocumentSchema = z.object({
  documentType: welfareDocumentTypeSchema,
  title: z
    .string()
    .trim()
    .min(2, "Document title must be at least 2 characters")
    .max(120),
  fileName: z.string().trim().min(1, "File name is required").max(160),
  mimeType: z.enum([
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ]),
  contentBase64: z.string().trim().min(8, "Document content is required"),
});

export const assignWelfareHelperSchema = z.object({
  helperId: z.string().trim().min(1, "Authorized helper ID is required"),
  note: z.string().trim().max(400).optional(),
});

export const updateWelfareRequestStatusSchema = z.object({
  status: welfareApplicationStatusSchema,
  note: z.string().trim().max(500).optional(),
  internalNote: z.string().trim().max(800).optional(),
});

export const addWelfareInternalNoteSchema = z.object({
  note: z.string().trim().min(2, "Note cannot be empty").max(800),
});

export const welfareRequestsQuerySchema = z.object({
  status: welfareApplicationStatusSchema.optional(),
  category: welfareSchemeCategorySchema.optional(),
  pendingDocuments: z.coerce.boolean().optional(),
  search: z.string().trim().max(100).optional(),
});

export type CreateWelfareSchemeInput = z.infer<
  typeof createWelfareSchemeSchema
>;
export type UpdateWelfareSchemeInput = z.infer<
  typeof updateWelfareSchemeSchema
>;
export type WelfareSchemesQueryInput = z.infer<
  typeof welfareSchemesQuerySchema
>;
export type CreateWelfareRequestInput = z.infer<
  typeof createWelfareRequestSchema
>;
export type UploadWelfareDocumentInput = z.infer<
  typeof uploadWelfareDocumentSchema
>;
export type AssignWelfareHelperInput = z.infer<
  typeof assignWelfareHelperSchema
>;
export type UpdateWelfareRequestStatusInput = z.infer<
  typeof updateWelfareRequestStatusSchema
>;
export type AddWelfareInternalNoteInput = z.infer<
  typeof addWelfareInternalNoteSchema
>;
export type WelfareRequestsQueryInput = z.infer<
  typeof welfareRequestsQuerySchema
>;
