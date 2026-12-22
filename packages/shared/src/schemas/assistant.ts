import { z } from "zod";
import {
  ASSISTANT_INTENTS,
  INDIAN_LANGUAGE_CODES,
  type IndianLanguageCode,
} from "../constants/index.js";
import {
  createGrievanceSchema,
  grievanceCategorySchema,
  grievancePrioritySchema,
} from "./grievance.js";

export const assistantIntentSchema = z.enum(ASSISTANT_INTENTS);

export const indianLanguageCodeSchema = z.enum(INDIAN_LANGUAGE_CODES);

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
  preferredLanguage: indianLanguageCodeSchema.optional(),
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
  language: indianLanguageCodeSchema.default("en"),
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
  preferredLanguage: indianLanguageCodeSchema.optional(),
});

export interface AssistantTranscribeResponseData {
  transcript: string;
  language: IndianLanguageCode;
  englishMeaning?: string;
  providerMode: "llm" | "fallback";
}

export const assistantTtsRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Text is required")
    .max(1200, "Text must be at most 1200 characters"),
  language: z.string().trim().min(2).max(8).optional(),
  gender: z.enum(["female", "male"]).optional(),
});

export interface AssistantTtsResponseData {
  audioBase64: string;
  mimeType: string;
  language: string;
  serviceId: string;
  providerMode: "bhashini";
}

export const assistantTranslateRequestSchema = z.object({
  targetLanguage: indianLanguageCodeSchema,
  sourceLanguage: indianLanguageCodeSchema.optional(),
  texts: z
    .array(z.string().max(1500))
    .min(1, "At least one text is required")
    .max(80, "Maximum 80 texts per batch"),
});

export interface AssistantTranslateResponseData {
  targetLanguage: IndianLanguageCode;
  translations: string[];
  providerMode: "bhashini" | "llm" | "identity";
}

export type AssistantTurnRequest = z.infer<typeof assistantTurnRequestSchema>;
export type AssistantConfirmRequest = z.infer<
  typeof assistantConfirmRequestSchema
>;
export type AssistantTranscribeRequest = z.infer<
  typeof assistantTranscribeRequestSchema
>;
export type AssistantTtsRequest = z.infer<typeof assistantTtsRequestSchema>;
export type AssistantTranslateRequest = z.infer<
  typeof assistantTranslateRequestSchema
>;
