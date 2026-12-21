import { z } from "zod";
import {
  HEALTHCARE_PROVIDER_APPROVAL_STATUSES,
  HEALTHCARE_PROVIDER_TYPES,
  HEALTHCARE_PROVIDER_VERIFICATION_STATUSES,
  HEALTHCARE_REQUEST_KINDS,
  HEALTHCARE_REQUEST_STATUSES,
} from "../constants/healthcare.js";

export const healthcareProviderTypeSchema = z.enum(HEALTHCARE_PROVIDER_TYPES);
export const healthcareProviderApprovalSchema = z.enum(
  HEALTHCARE_PROVIDER_APPROVAL_STATUSES
);
export const healthcareProviderVerificationSchema = z.enum(
  HEALTHCARE_PROVIDER_VERIFICATION_STATUSES
);
export const healthcareRequestKindSchema = z.enum(HEALTHCARE_REQUEST_KINDS);
export const healthcareRequestStatusSchema = z.enum(
  HEALTHCARE_REQUEST_STATUSES
);

export const createHealthcareProviderSchema = z.object({
  name: z.string().trim().min(2, "Provider name is required").max(150),
  providerType: healthcareProviderTypeSchema,
  specialty: z.string().trim().min(2, "Specialty is required").max(120),
  servicesOffered: z
    .array(z.string().trim().min(2).max(100))
    .min(1, "Add at least one offered service")
    .max(20),
  address: z.object({
    line1: z.string().trim().min(3, "Address is required").max(160),
    city: z.string().trim().min(2, "City is required").max(80),
    state: z.string().trim().min(2, "State is required").max(80),
    postalCode: z.string().trim().min(3, "Postal code is required").max(20),
  }),
  phone: z.string().trim().min(7, "Phone number is required").max(30),
  operatingHours: z.string().trim().min(2).max(120).default("09:00 - 18:00"),
  coordinates: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .nullable()
    .optional(),
});

export const updateHealthcareProviderSchema = createHealthcareProviderSchema
  .partial()
  .extend({
    approvalStatus: healthcareProviderApprovalSchema.optional(),
    verificationStatus: healthcareProviderVerificationSchema.optional(),
    verificationNote: z.string().trim().max(400).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one provider field must be provided",
  });

export const healthcareProvidersQuerySchema = z.object({
  providerType: healthcareProviderTypeSchema.optional(),
  city: z.string().trim().max(80).optional(),
  search: z.string().trim().max(100).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  includeAll: z.coerce.boolean().optional(),
});

export const createHealthcareRequestSchema = z
  .object({
    requestKind: healthcareRequestKindSchema,
    title: z.string().trim().min(4, "Title is required").max(150),
    description: z
      .string()
      .trim()
      .min(8, "Please provide clear request details")
      .max(2000),
    preferredDateTime: z.string().trim().max(120).default(""),
    deliveryOrVisitAddress: z
      .string()
      .trim()
      .min(5, "Address is required")
      .max(240),
    contactPhone: z
      .string()
      .trim()
      .min(7, "Contact phone is required")
      .max(30),
    preferredProviderId: z.string().trim().optional(),
    medicineDetails: z
      .object({
        medicineNames: z.array(z.string().trim().min(1).max(100)).max(25),
        dosageNotes: z.string().trim().max(600).default(""),
        requiresPrescription: z.boolean().default(true),
      })
      .optional(),
  })
  .refine(
    (d) =>
      d.requestKind !== "medicine_delivery" ||
      (d.medicineDetails && d.medicineDetails.medicineNames.length > 0),
    {
      message: "Medicine list is required for medicine delivery requests",
      path: ["medicineDetails"],
    }
  );

export const uploadPrescriptionSchema = z.object({
  title: z.string().trim().min(2, "Title is required").max(120),
  fileName: z.string().trim().min(1, "File name is required").max(160),
  mimeType: z.enum([
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ]),
  contentBase64: z.string().trim().min(8, "File content is required"),
});

export const assignHealthcareRequestSchema = z.object({
  providerId: z.string().trim().optional(),
  coordinatorId: z.string().trim().optional(),
  note: z.string().trim().max(400).optional(),
});

export const updateHealthcareRequestStatusSchema = z.object({
  status: healthcareRequestStatusSchema,
  note: z.string().trim().max(500).optional(),
});

export const healthcareRequestsQuerySchema = z.object({
  requestKind: healthcareRequestKindSchema.optional(),
  status: healthcareRequestStatusSchema.optional(),
});

export type CreateHealthcareProviderInput = z.infer<
  typeof createHealthcareProviderSchema
>;
export type UpdateHealthcareProviderInput = z.infer<
  typeof updateHealthcareProviderSchema
>;
export type HealthcareProvidersQueryInput = z.infer<
  typeof healthcareProvidersQuerySchema
>;
export type CreateHealthcareRequestInput = z.infer<
  typeof createHealthcareRequestSchema
>;
export type UploadPrescriptionInput = z.infer<typeof uploadPrescriptionSchema>;
export type AssignHealthcareRequestInput = z.infer<
  typeof assignHealthcareRequestSchema
>;
export type UpdateHealthcareRequestStatusInput = z.infer<
  typeof updateHealthcareRequestStatusSchema
>;
export type HealthcareRequestsQueryInput = z.infer<
  typeof healthcareRequestsQuerySchema
>;
