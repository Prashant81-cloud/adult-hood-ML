import { z } from "zod";
import {
  ACCOUNT_STATUSES,
  ADMIN_AUDIT_ACTIONS,
  SUPPORTED_LANGUAGES,
  USER_ROLES,
} from "../constants/index.js";

export const strongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters")
  .regex(/[A-Za-z]/, "Password must contain at least one letter")
  .regex(/[0-9]/, "Password must contain at least one number");

const optionalContactPhoneSchema = z
  .string()
  .trim()
  .max(30, "Phone number must be at most 30 characters")
  .optional();

const optionalLocalitySchema = z
  .string()
  .trim()
  .max(150, "Locality must be at most 150 characters")
  .optional();

export const adminCreateUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name must be at most 100 characters"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address"),
  role: z.enum(USER_ROLES),
  initialPassword: strongPasswordSchema,
  preferredLanguage: z.enum(SUPPORTED_LANGUAGES).default("en"),
  phone: optionalContactPhoneSchema,
  locality: optionalLocalitySchema,
  volunteerSkills: z.array(z.string().trim().min(1).max(60)).max(15).optional(),
  volunteerBio: z.string().trim().max(500).optional(),
  approveVolunteer: z.boolean().optional(),
});

export const adminCreateUserFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name must be at most 100 characters"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address"),
  role: z.enum(USER_ROLES),
  initialPassword: strongPasswordSchema,
  preferredLanguage: z.enum(SUPPORTED_LANGUAGES),
  phone: z.string().trim().max(30),
  locality: z.string().trim().max(150),
  volunteerSkillsText: z.string().trim().max(400),
  volunteerBio: z.string().trim().max(500),
  approveVolunteer: z.boolean(),
});

export const adminUpdateUserSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(100, "Name must be at most 100 characters")
      .optional(),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Please enter a valid email address")
      .optional(),
    role: z.enum(USER_ROLES).optional(),
    status: z.enum(ACCOUNT_STATUSES).optional(),
    preferredLanguage: z.enum(SUPPORTED_LANGUAGES).optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    locality: z.string().trim().max(150).nullable().optional(),
  })
  .refine(
    (payload) =>
      payload.name !== undefined ||
      payload.email !== undefined ||
      payload.role !== undefined ||
      payload.status !== undefined ||
      payload.preferredLanguage !== undefined ||
      payload.phone !== undefined ||
      payload.locality !== undefined,
    { message: "At least one field must be updated" }
  );

export const adminResetPasswordSchema = z.object({
  newPassword: strongPasswordSchema,
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "New password and confirmation do not match",
    path: ["confirmPassword"],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "New password must be different from your current password",
    path: ["newPassword"],
  });

export const adminAuditActionSchema = z.enum(ADMIN_AUDIT_ACTIONS);

export const adminUsersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  role: z.enum(USER_ROLES).optional(),
  status: z.enum(ACCOUNT_STATUSES).optional(),
});

export const adminAuditLogsQuerySchema = z.object({
  action: adminAuditActionSchema.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export type AdminCreateUserInput = z.infer<typeof adminCreateUserSchema>;
export type AdminCreateUserFormInput = z.infer<typeof adminCreateUserFormSchema>;
export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;
export type AdminResetPasswordInput = z.infer<typeof adminResetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type AdminUsersQueryInput = z.infer<typeof adminUsersQuerySchema>;
export type AdminAuditLogsQueryInput = z.infer<typeof adminAuditLogsQuerySchema>;
