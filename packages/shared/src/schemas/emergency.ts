import { z } from "zod";
import {
  EMERGENCY_STATUSES,
  EMERGENCY_TYPES,
} from "../constants/emergency.js";

export const emergencyStatusSchema = z.enum(EMERGENCY_STATUSES);
export const emergencyTypeSchema = z.enum(EMERGENCY_TYPES);

export const emergencyLocationSchema = z.object({
  latitude: z.number().min(-90).max(90).nullable().default(null),
  longitude: z.number().min(-180).max(180).nullable().default(null),
  accuracyMeters: z.number().min(0).max(100000).nullable().default(null),
  addressLabel: z.string().trim().max(250).default(""),
  locationSource: z.enum(["gps", "manual", "unavailable"]).default("unavailable"),
  permissionState: z
    .enum(["granted", "denied", "prompt", "unsupported", "unavailable"])
    .default("unavailable"),
});

export const createEmergencySchema = z.object({
  emergencyType: emergencyTypeSchema.default("urgent_help"),
  description: z.string().trim().max(1000).default(""),
  location: emergencyLocationSchema.default({
    latitude: null,
    longitude: null,
    accuracyMeters: null,
    addressLabel: "",
    locationSource: "unavailable",
    permissionState: "unavailable",
  }),
  confirmed: z.literal(true, {
    error: "Explicit SOS confirmation is required",
  }),
});

export const assignEmergencySchema = z.object({
  personnelId: z.string().trim().min(1, "Please select a personnel member"),
  note: z
    .string()
    .trim()
    .max(500, "Assignment note must be at most 500 characters")
    .optional(),
});

export const emergencyPersonnelRespondSchema = z
  .object({
    decision: z.enum(["accept", "reject"]),
    note: z
      .string()
      .trim()
      .max(500, "Note must be at most 500 characters")
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (
      val.decision === "reject" &&
      (!val.note || val.note.trim().length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["note"],
        message:
          "Please provide a reason of at least 5 characters when declining",
      });
    }
  });

export const emergencyPersonnelProgressSchema = z.object({
  status: z.enum(["responding", "assistance_provided"]),
  note: z
    .string()
    .trim()
    .min(3, "Update note must be at least 3 characters")
    .max(1000, "Update note must be at most 1000 characters"),
});

export const emergencyAdminStatusSchema = z.object({
  status: z.enum(["acknowledged", "resolved", "cancelled"]),
  note: z
    .string()
    .trim()
    .max(1000, "Note must be at most 1000 characters")
    .optional(),
  resolutionNote: z
    .string()
    .trim()
    .max(1000, "Resolution note must be at most 1000 characters")
    .optional(),
});

export const emergencySeniorCancelSchema = z.object({
  note: z
    .string()
    .trim()
    .max(500, "Cancellation note must be at most 500 characters")
    .optional(),
});

export const emergencyFilterQuerySchema = z.object({
  status: emergencyStatusSchema.optional(),
  activeOnly: z.enum(["true", "false"]).optional(),
});

export type CreateEmergencyInput = z.infer<typeof createEmergencySchema>;
export type AssignEmergencyInput = z.infer<typeof assignEmergencySchema>;
export type EmergencyPersonnelRespondInput = z.infer<
  typeof emergencyPersonnelRespondSchema
>;
export type EmergencyPersonnelProgressInput = z.infer<
  typeof emergencyPersonnelProgressSchema
>;
export type EmergencyAdminStatusInput = z.infer<
  typeof emergencyAdminStatusSchema
>;
export type EmergencySeniorCancelInput = z.infer<
  typeof emergencySeniorCancelSchema
>;
export type EmergencyFilterQuery = z.infer<typeof emergencyFilterQuerySchema>;
