import { z } from "zod";
import {
  ACCOUNT_STATUSES,
  API_HEALTH_STATUS,
  SUPPORTED_LANGUAGES,
  USER_ROLES,
} from "../constants/index.js";

export const supportedLanguageSchema = z.enum(SUPPORTED_LANGUAGES);

export const apiHealthResponseSchema = z.object({
  status: z.enum([API_HEALTH_STATUS.OK, API_HEALTH_STATUS.ERROR]),
  message: z.string(),
});

export const userRoleSchema = z.enum(USER_ROLES);

export const accountStatusSchema = z.enum(ACCOUNT_STATUSES);

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export * from "./grievance.js";
export * from "./assistant.js";
export * from "./emergency.js";
export * from "./wellness.js";
export * from "./community.js";
export * from "./notifications.js";
export * from "./admin-users.js";
export * from "./identity.js";
export * from "./welfare.js";
export * from "./healthcare.js";
export * from "./integrations.js";
export * from "./privacy.js";
