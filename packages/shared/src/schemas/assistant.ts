import { z } from "zod";
import {
  ASSISTANT_INTENTS,
  SUPPORTED_LANGUAGES,
} from "../constants/index.js";
import {
  createGrievanceSchema,
  grievanceCategorySchema,
  grievancePrioritySchema,
} from "./grievance.js";

export const assistantIntentSchema = z.enum(ASSISTANT_INTENTS);

export const assistantGrievanceDraftSchema = z.object({
  title: z.string().trim().max(150).optional(),
  description: z.string().trim().max(3000).optional(),
  category: grievanceCategorySchema.optional(),
  priority: grievancePrioritySchema.optional(),
  location: z.string().trim().max(200).optional(),
});

export const assistantTurnRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Please enter or speak a message")
    .max(2000, "Message must be at most 2000 characters"),
  preferredLanguage: z.enum(SUPPORTED_LANGUAGES).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().trim().max(2000),
      })
    )
    .max(20)
    .optional(),
  draft: assistantGrievanceDraftSchema.optional(),
  pendingMissingField: z
    .enum(["title", "description", "category", "location"])
    .optional(),
});

export const assistantConfirmRequestSchema = z.object({
  draft: createGrievanceSchema,
  language: z.enum(SUPPORTED_LANGUAGES).default("en"),
});

export const assistantTranscribeRequestSchema = z.object({
  audioBase64: z.string().trim().min(20, "Audio data is required").max(5_000_000),
  mimeType: z
    .enum([
      "audio/m4a",
      "audio/mp4",
      "audio/x-m4a",
      "audio/aac",
      "audio/webm",
      "audio/ogg",
      "audio/wav",
      "audio/mpeg",
    ])
    .default("audio/m4a"),
  preferredLanguage: z.enum(SUPPORTED_LANGUAGES).optional(),
});

export interface AssistantTranscribeResponseData {
  transcript: string;
  language: "en" | "hi";
  providerMode: "llm" | "fallback";
}

export type AssistantTurnRequest = z.infer<typeof assistantTurnRequestSchema>;
export type AssistantConfirmRequest = z.infer<
  typeof assistantConfirmRequestSchema
>;
export type AssistantTranscribeRequest = z.infer<
  typeof assistantTranscribeRequestSchema
>;
