import { z } from "zod";
import {
  MEDICINES_TAKEN_OPTIONS,
  WELLNESS_MOODS,
} from "../constants/wellness.js";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const wellnessMoodSchema = z.enum(WELLNESS_MOODS);
export const medicinesTakenSchema = z.enum(MEDICINES_TAKEN_OPTIONS);

export const submitWellnessCheckInSchema = z.object({
  mood: wellnessMoodSchema,
  medicinesTaken: medicinesTakenSchema,
  needsAssistance: z.boolean(),
  wantsContact: z.boolean(),
  notes: z
    .string()
    .trim()
    .max(500, "Notes must be at most 500 characters")
    .default(""),
  checkInDate: z
    .string()
    .regex(DATE_REGEX, "Date must be in YYYY-MM-DD format")
    .optional(),
});

export const updateReminderConfigSchema = z.object({
  enabled: z.boolean().optional(),
  reminderTime: z
    .string()
    .regex(TIME_REGEX, "Reminder time must be in HH:MM (24-hour) format")
    .optional(),
  graceHours: z.coerce.number().int().min(1).max(24).optional(),
  escalationThresholdDays: z.coerce.number().int().min(1).max(14).optional(),
});

export const evaluateMissedCheckInsSchema = z.object({
  referenceDate: z
    .string()
    .regex(DATE_REGEX, "referenceDate must be in YYYY-MM-DD format")
    .optional(),
});

export const assignWellnessEscalationSchema = z.object({
  personnelId: z.string().trim().min(1, "Please select a personnel member"),
  note: z
    .string()
    .trim()
    .max(500, "Assignment note must be at most 500 characters")
    .optional(),
});

export const updateWellnessEscalationStatusSchema = z.object({
  status: z.enum(["acknowledged", "resolved"]),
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

export const personnelWellnessFollowUpSchema = z.object({
  status: z.enum(["in_progress", "resolved"]),
  note: z
    .string()
    .trim()
    .min(3, "Follow-up note must be at least 3 characters")
    .max(1000, "Follow-up note must be at most 1000 characters"),
});

export type SubmitWellnessCheckInInput = z.infer<
  typeof submitWellnessCheckInSchema
>;
export type UpdateReminderConfigInput = z.infer<
  typeof updateReminderConfigSchema
>;
export type EvaluateMissedCheckInsInput = z.infer<
  typeof evaluateMissedCheckInsSchema
>;
export type AssignWellnessEscalationInput = z.infer<
  typeof assignWellnessEscalationSchema
>;
export type UpdateWellnessEscalationStatusInput = z.infer<
  typeof updateWellnessEscalationStatusSchema
>;
export type PersonnelWellnessFollowUpInput = z.infer<
  typeof personnelWellnessFollowUpSchema
>;
