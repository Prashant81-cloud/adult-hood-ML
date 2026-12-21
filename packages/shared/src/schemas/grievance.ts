import { z } from "zod";
import {
  GRIEVANCE_CATEGORIES,
  GRIEVANCE_PRIORITIES,
  GRIEVANCE_STATUSES,
} from "../constants/grievance.js";

export const grievanceStatusSchema = z.enum(GRIEVANCE_STATUSES);
export const grievanceCategorySchema = z.enum(GRIEVANCE_CATEGORIES);
export const grievancePrioritySchema = z.enum(GRIEVANCE_PRIORITIES);

const createGrievanceBaseFields = {
  title: z
    .string()
    .trim()
    .min(5, "Title must be at least 5 characters")
    .max(150, "Title must be at most 150 characters"),
  description: z
    .string()
    .trim()
    .min(10, "Please describe the issue in at least 10 characters")
    .max(3000, "Description must be at most 3000 characters"),
  location: z
    .string()
    .trim()
    .max(200, "Location must be at most 200 characters"),
};

export const createGrievanceFormSchema = z.object({
  ...createGrievanceBaseFields,
  category: grievanceCategorySchema,
  priority: grievancePrioritySchema,
});

export const createGrievanceSchema = z.object({
  ...createGrievanceBaseFields,
  location: createGrievanceBaseFields.location.default(""),
  category: grievanceCategorySchema,
  priority: grievancePrioritySchema.default("medium"),
});

export const assignGrievanceSchema = z.object({
  personnelId: z
    .string()
    .trim()
    .min(1, "Please select a personnel member"),
  note: z
    .string()
    .trim()
    .max(500, "Assignment note must be at most 500 characters")
    .optional(),
});

export const personnelResponseSchema = z
  .object({
    decision: z.enum(["accept", "reject"]),
    note: z
      .string()
      .trim()
      .max(500, "Note must be at most 500 characters")
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (val.decision === "reject" && (!val.note || val.note.trim().length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["note"],
        message: "Please provide a reason of at least 5 characters when rejecting",
      });
    }
  });

export const personnelProgressSchema = z.object({
  status: z.enum(["in_progress", "resolved"]),
  note: z
    .string()
    .trim()
    .min(3, "Progress note must be at least 3 characters")
    .max(1000, "Progress note must be at most 1000 characters"),
  resolutionSummary: z
    .string()
    .trim()
    .max(1000, "Resolution summary must be at most 1000 characters")
    .optional(),
});

export const adminStatusUpdateSchema = z
  .object({
    status: z.enum(["under_review", "resolved", "closed", "rejected"]),
    note: z
      .string()
      .trim()
      .max(1000, "Note must be at most 1000 characters")
      .optional(),
    resolutionSummary: z
      .string()
      .trim()
      .max(1000, "Resolution summary must be at most 1000 characters")
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (val.status === "rejected" && (!val.note || val.note.trim().length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["note"],
        message: "Please provide a reason of at least 5 characters when rejecting",
      });
    }
  });

export const grievanceFilterQuerySchema = z.object({
  status: grievanceStatusSchema.optional(),
  category: grievanceCategorySchema.optional(),
  priority: grievancePrioritySchema.optional(),
  search: z.string().trim().max(100).optional(),
});

export type CreateGrievanceFormInput = z.infer<typeof createGrievanceFormSchema>;
export type CreateGrievanceInput = z.infer<typeof createGrievanceSchema>;
export type AssignGrievanceInput = z.infer<typeof assignGrievanceSchema>;
export type PersonnelResponseInput = z.infer<typeof personnelResponseSchema>;
export type PersonnelProgressInput = z.infer<typeof personnelProgressSchema>;
export type AdminStatusUpdateInput = z.infer<typeof adminStatusUpdateSchema>;
export type GrievanceFilterQuery = z.infer<typeof grievanceFilterQuerySchema>;
