import { z } from "zod";
import {
  SAFETY_REPORT_CATEGORIES,
  SERVICE_STATUSES,
  SERVICE_TYPES,
  VOLUNTEER_APPROVAL_STATUSES,
  VOLUNTEER_AVAILABILITY_STATUSES,
} from "../constants/community.js";

export const serviceTypeSchema = z.enum(SERVICE_TYPES);
export const serviceStatusSchema = z.enum(SERVICE_STATUSES);
export const volunteerApprovalStatusSchema = z.enum(
  VOLUNTEER_APPROVAL_STATUSES
);
export const volunteerAvailabilityStatusSchema = z.enum(
  VOLUNTEER_AVAILABILITY_STATUSES
);
export const safetyReportCategorySchema = z.enum(SAFETY_REPORT_CATEGORIES);

const serviceRequestBaseFields = {
  serviceType: serviceTypeSchema,
  title: z
    .string()
    .trim()
    .min(5, "Title must be at least 5 characters")
    .max(150, "Title must be at most 150 characters"),
  description: z
    .string()
    .trim()
    .min(10, "Please describe the support needed (min 10 characters)")
    .max(2000, "Description must be at most 2000 characters"),
  location: z
    .string()
    .trim()
    .min(2, "Please enter a locality or address")
    .max(200, "Location must be at most 200 characters"),
  preferredSchedule: z
    .string()
    .trim()
    .max(150, "Schedule must be at most 150 characters"),
};

export const createServiceRequestFormSchema = z.object(serviceRequestBaseFields);

export const createServiceRequestSchema = z.object({
  ...serviceRequestBaseFields,
  preferredSchedule: serviceRequestBaseFields.preferredSchedule.default(""),
});

export const assignServiceRequestSchema = z.object({
  assigneeId: z.string().trim().min(1, "Please select a volunteer or personnel"),
  note: z.string().trim().max(500).optional(),
});

export const respondServiceAssignmentSchema = z
  .object({
    decision: z.enum(["accept", "decline"]),
    note: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    if (
      val.decision === "decline" &&
      (!val.note || val.note.trim().length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["note"],
        message: "Please provide a reason (at least 5 characters) when declining",
      });
    }
  });

export const updateServiceProgressSchema = z.object({
  status: z.enum(["in_progress", "completed"]),
  note: z
    .string()
    .trim()
    .min(3, "Progress note must be at least 3 characters")
    .max(1000),
  completionNote: z.string().trim().max(1000).optional(),
});

export const updateVolunteerProfileFormSchema = z.object({
  phone: z.string().trim().max(30),
  locality: z
    .string()
    .trim()
    .min(2, "Locality must be at least 2 characters")
    .max(150),
  bio: z.string().trim().max(1000),
  skills: z.array(serviceTypeSchema).min(1, "Select at least one service skill"),
  availabilityStatus: volunteerAvailabilityStatusSchema,
  availabilitySchedule: z.string().trim().max(150),
});

export const updateVolunteerProfileSchema = z.object({
  phone: z.string().trim().max(30).default(""),
  locality: z
    .string()
    .trim()
    .min(2, "Locality must be at least 2 characters")
    .max(150),
  bio: z.string().trim().max(1000).default(""),
  skills: z.array(serviceTypeSchema).min(1, "Select at least one service skill"),
  availabilityStatus: volunteerAvailabilityStatusSchema.default("available"),
  availabilitySchedule: z.string().trim().max(150).default(""),
});

export const volunteerApprovalSchema = z.object({
  approvalStatus: z.enum(["approved", "rejected", "suspended"]),
  reviewNote: z.string().trim().max(500).optional(),
});

const safetyReportBaseFields = {
  category: safetyReportCategorySchema,
  subject: z
    .string()
    .trim()
    .min(5, "Subject must be at least 5 characters")
    .max(150),
  description: z
    .string()
    .trim()
    .min(10, "Please describe the incident in at least 10 characters")
    .max(3000),
  incidentLocation: z.string().trim().max(200),
  suspectedParty: z.string().trim().max(200),
  confidential: z.boolean(),
};

export const createSafetyReportFormSchema = z.object(safetyReportBaseFields);

export const createSafetyReportSchema = z.object({
  ...safetyReportBaseFields,
  incidentLocation: safetyReportBaseFields.incidentLocation.default(""),
  suspectedParty: safetyReportBaseFields.suspectedParty.default(""),
  confidential: safetyReportBaseFields.confidential.default(true),
});

export const investigateSafetyReportSchema = z.object({
  status: z.enum([
    "under_investigation",
    "action_taken",
    "resolved",
    "closed",
  ]),
  note: z
    .string()
    .trim()
    .min(3, "Audit note must be at least 3 characters")
    .max(1000),
  assignedInvestigatorId: z.string().trim().optional().nullable(),
  investigationNotes: z.string().trim().max(2000).optional(),
  resolutionSummary: z.string().trim().max(1000).optional(),
});

export type CreateServiceRequestFormInput = z.infer<
  typeof createServiceRequestFormSchema
>;
export type CreateServiceRequestInput = z.infer<
  typeof createServiceRequestSchema
>;
export type AssignServiceRequestInput = z.infer<
  typeof assignServiceRequestSchema
>;
export type RespondServiceAssignmentInput = z.infer<
  typeof respondServiceAssignmentSchema
>;
export type UpdateServiceProgressInput = z.infer<
  typeof updateServiceProgressSchema
>;
export type UpdateVolunteerProfileFormInput = z.infer<
  typeof updateVolunteerProfileFormSchema
>;
export type UpdateVolunteerProfileInput = z.infer<
  typeof updateVolunteerProfileSchema
>;
export type VolunteerApprovalInput = z.infer<typeof volunteerApprovalSchema>;
export type CreateSafetyReportFormInput = z.infer<
  typeof createSafetyReportFormSchema
>;
export type CreateSafetyReportInput = z.infer<typeof createSafetyReportSchema>;
export type InvestigateSafetyReportInput = z.infer<
  typeof investigateSafetyReportSchema
>;
