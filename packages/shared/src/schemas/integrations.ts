import { z } from "zod";
import {
  INTEGRATION_AUTH_TYPES,
  INTEGRATION_CATEGORIES,
  INTEGRATION_MODES,
} from "../constants/integrations.js";

export const integrationCategorySchema = z.enum(INTEGRATION_CATEGORIES);
export const integrationModeSchema = z.enum(INTEGRATION_MODES);
export const integrationAuthTypeSchema = z.enum(INTEGRATION_AUTH_TYPES);

export const updateIntegrationConfigSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().min(4).max(500).optional(),
    mode: integrationModeSchema.optional(),
    baseUrl: z
      .string()
      .trim()
      .url("Must be a valid http(s) endpoint URL")
      .refine(
        (val) => val.startsWith("https://") || val.startsWith("http://"),
        "URL must use http:// or https://"
      )
      .nullable()
      .optional(),
    authType: integrationAuthTypeSchema.optional(),
    authCredential: z.string().trim().min(4).max(1000).nullable().optional(),
    authHeaderName: z.string().trim().max(80).optional(),
    retryPolicy: z
      .object({
        maxRetries: z.number().int().min(0).max(5),
        backoffMs: z.number().int().min(50).max(10_000),
        timeoutMs: z.number().int().min(500).max(30_000),
      })
      .optional(),
    isEnabled: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one configuration field must be provided",
  });

export const createIntegrationConfigSchema = z.object({
  integrationKey: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens")
    .min(3)
    .max(60),
  name: z.string().trim().min(2).max(120),
  category: integrationCategorySchema,
  description: z.string().trim().min(4).max(500),
  mode: integrationModeSchema.default("demo_fallback"),
  baseUrl: z
    .string()
    .trim()
    .url("Must be a valid http(s) endpoint URL")
    .nullable()
    .optional(),
  authType: integrationAuthTypeSchema.default("none"),
  authCredential: z.string().trim().min(4).max(1000).nullable().optional(),
  isEnabled: z.boolean().default(true),
});

export const executeIntegrationActionSchema = z.object({
  action: z.string().trim().min(2).max(80).default("health_check"),
  entityReference: z.string().trim().max(120).optional(),
  payloadSummary: z.record(z.string(), z.unknown()).optional(),
});

export type CreateIntegrationConfigInput = z.infer<
  typeof createIntegrationConfigSchema
>;
export type UpdateIntegrationConfigInput = z.infer<
  typeof updateIntegrationConfigSchema
>;
export type ExecuteIntegrationActionInput = z.infer<
  typeof executeIntegrationActionSchema
>;
