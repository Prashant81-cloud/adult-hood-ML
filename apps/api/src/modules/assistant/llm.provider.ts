import { z } from "zod";
import {
  ASSISTANT_INTENTS,
  GRIEVANCE_CATEGORIES,
  GRIEVANCE_PRIORITIES,
  INDIAN_LANGUAGE_CODES,
  INDIAN_LANGUAGE_NAMES,
  type AssistantGrievanceDraft,
  type AssistantHistoryTurn,
  type AssistantMissingField,
  type IndianLanguageCode,
} from "@adulthood/shared";
import { env } from "../../config/env.js";

export const structuredLlmOutputSchema = z.object({
  intent: z.enum(ASSISTANT_INTENTS),
  language: z.enum(INDIAN_LANGUAGE_CODES),
  reply: z.string().trim().min(1),
  trackingId: z.string().trim().optional().nullable(),
  draft: z
    .object({
      title: z.string().trim().max(150).optional().nullable(),
      description: z.string().trim().max(3000).optional().nullable(),
      category: z.enum(GRIEVANCE_CATEGORIES).optional().nullable(),
      priority: z.enum(GRIEVANCE_PRIORITIES).optional().nullable(),
      location: z.string().trim().max(200).optional().nullable(),
    })
    .default({}),
  missingFields: z
    .array(z.enum(["title", "description", "category", "location"]))
    .default([]),
  needsConfirmation: z.boolean().default(false),
  summary: z.string().trim().optional().nullable(),
});

export type StructuredLlmOutput = z.infer<typeof structuredLlmOutputSchema>;

export interface LlmTurnInput {
  message: string;
  detectedLanguage: IndianLanguageCode;
  history: AssistantHistoryTurn[];
  draft: AssistantGrievanceDraft;
  pendingMissingField?: AssistantMissingField;
}

export interface AssistantLlmProvider {
  readonly name: string;
  extractStructuredTurn(input: LlmTurnInput): Promise<StructuredLlmOutput>;
}

const SYSTEM_PROMPT = `You are the adultHOOD Senior Citizen Voice Assistant.
You must respond ONLY with a single valid JSON object matching this schema:
{
  "intent": "register_grievance" | "check_status" | "assistance_guide" | "general_help",
  "language": one of ${INDIAN_LANGUAGE_CODES.map((c) => `"${c}"`).join(" | ")},
  "reply": string (warm, clear, concise senior-friendly response written strictly in the targetLanguage using its standard native script; for English use clear simple English),
  "trackingId": string | null (extract GRV-YYYYMMDD-XXXXXX if mentioned),
  "draft": {
    "title": string | null,
    "description": string | null,
    "category": "healthcare" | "pension_benefits" | "housing_safety" | "utilities" | "legal_aid" | "transport" | "abuse_neglect" | "other" | null,
    "priority": "low" | "medium" | "high" | "urgent" | null,
    "location": string | null
  },
  "missingFields": ("title" | "description" | "category" | "location")[],
  "needsConfirmation": boolean,
  "summary": string | null
}

Language rules:
- Always match the language the user just spoke or wrote in ("targetLanguage" is provided as a hint, e.g. bn=Bengali, ta=Tamil, mr=Marathi, gu=Gujarati, hi=Hindi, te=Telugu, kn=Kannada, ml=Malayalam, pa=Punjabi, or=Odia, as=Assamese, ur=Urdu, etc.).
- Write "reply" and "summary" strictly in that language's native script. Never switch back to English unless the user spoke English.
- Keep tracking IDs (GRV-...), phone numbers, and emergency numbers (112, 108) unchanged.

Safety & behavioral rules:
1. NEVER claim a grievance has already been submitted or registered; only the backend after explicit user confirmation does that.
2. NEVER invent emergency dispatches, ambulance bookings, or tracking IDs. If the user describes a medical/life emergency, instruct them to call local emergency services (112 or 108) immediately.
3. For register_grievance, merge any existing draft details with new details from the user's message.
4. Require title (>=5 chars), description (>=10 chars), category, and location (>=2 chars) before setting needsConfirmation=true.
5. If any required field is missing, set needsConfirmation=false, list missingFields, and ask ONE clear follow-up question for the next missing field.
6. When all required fields are collected, set needsConfirmation=true, summarize the draft clearly in "summary", and ask the user to confirm in "reply".`;

function buildUserPrompt(input: LlmTurnInput): string {
  return JSON.stringify({
    targetLanguage: input.detectedLanguage,
    targetLanguageName: INDIAN_LANGUAGE_NAMES[input.detectedLanguage],
    pendingMissingField: input.pendingMissingField ?? null,
    existingDraft: input.draft,
    recentHistory: input.history.slice(-6),
    userMessage: input.message,
  });
}

function parseJsonFromText(raw: string): StructuredLlmOutput {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "");
  const parsed = JSON.parse(cleaned) as unknown;
  return structuredLlmOutputSchema.parse(parsed);
}

class GeminiAssistantProvider implements AssistantLlmProvider {
  public readonly name = "gemini";

  constructor(
    private readonly apiKey: string,
    private readonly model: string
  ) {}

  async extractStructuredTurn(
    input: LlmTurnInput
  ): Promise<StructuredLlmOutput> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.model
    )}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts: [{ text: buildUserPrompt(input) }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini API returned status ${response.status}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error("Gemini API returned empty content");
    }

    return parseJsonFromText(text);
  }
}

class OpenAIAssistantProvider implements AssistantLlmProvider {
  public readonly name = "openai";

  constructor(
    private readonly apiKey: string,
    private readonly model: string
  ) {}

  async extractStructuredTurn(
    input: LlmTurnInput
  ): Promise<StructuredLlmOutput> {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        model: this.model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: buildUserPrompt(input) },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI API returned status ${response.status}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const text = data.choices?.[0]?.message?.content;
    if (!text) {
      throw new Error("OpenAI API returned empty content");
    }

    return parseJsonFromText(text);
  }
}

export interface TranscribeAudioInput {
  audioBase64: string;
  mimeType: string;
  preferredLanguage?: IndianLanguageCode;
}

export interface TranscribeAudioResult {
  transcript: string;
  language: IndianLanguageCode;
  englishMeaning?: string;
}

const TRANSCRIBE_SYSTEM_PROMPT = `You are a highly accurate speech-to-text transcriber for an Indian senior citizen assistance app (adultHOOD).
The speaker may speak ANY of the 22 scheduled Indian languages, English, or mixed Hinglish (often with Indian accents, pauses, or slow speech).
Supported language codes: ${INDIAN_LANGUAGE_CODES.join(", ")}.
Return ONLY a single valid JSON object:
{
  "transcript": string,
  "language": one of the supported language codes above (matching the ACTUAL language spoken by the speaker, NOT blindly copying the hint),
  "englishMeaning": string (concise plain English translation of what the speaker said if language != "en"; otherwise same as transcript)
}
Rules:
1. Transcribe faithfully what the speaker actually said in the natural script of the spoken language (e.g. Bengali in বাংলা, Tamil in தமிழ், Marathi/Hindi in Devanagari, Urdu in اردو, English in Latin script).
2. Do not answer their question and do not invent words.
3. Preserve exact numbers, phone digits, street/sector names (e.g., "Sector 18"), tracking IDs (e.g., "GRV-..."), and medicine names clearly.
4. If the audio is mainly Hinglish (Hindi + English words mixed), return "language": "hi".
5. If the audio is silent or unintelligible, return { "transcript": "", "language": "en", "englishMeaning": "" }.`;

export async function transcribeAudioWithGemini(
  input: TranscribeAudioInput
): Promise<TranscribeAudioResult> {
  if (!env.LLM_API_KEY || env.LLM_PROVIDER === "openai" || env.LLM_PROVIDER === "fallback") {
    throw new Error("Gemini API key is not configured for audio transcription");
  }
  if (env.LLM_PROVIDER === "auto" && env.LLM_API_KEY.startsWith("sk-")) {
    throw new Error("Audio transcription requires a Gemini API key");
  }

  const model = env.LLM_MODEL ?? "gemini-3.1-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(env.LLM_API_KEY)}`;

  // Strip optional data URL prefix if caller sent a data URI
  const commaIdx = input.audioBase64.indexOf(",");
  const rawBase64 =
    commaIdx >= 0 ? input.audioBase64.slice(commaIdx + 1).trim() : input.audioBase64.trim();

  // Normalize audio/x-m4a -> audio/mp4 for best Gemini MIME compatibility
  const normalizedMime =
    input.mimeType === "audio/x-m4a" || input.mimeType === "audio/m4a"
      ? "audio/mp4"
      : input.mimeType.split(";")[0]?.trim() || "audio/webm";

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: TRANSCRIBE_SYSTEM_PROMPT }] },
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Preferred language hint: ${input.preferredLanguage ?? "auto"}. Transcribe this audio accurately.`,
            },
            {
              inlineData: {
                mimeType: normalizedMime,
                data: rawBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.0,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini audio transcription failed with status ${response.status}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error("Gemini returned empty transcription");
  }

  const cleaned = text
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "");
  const parsed = z
    .object({
      transcript: z.string().trim().max(2000),
      language: z.enum(INDIAN_LANGUAGE_CODES).default(input.preferredLanguage ?? "en"),
      englishMeaning: z.string().trim().max(2000).optional(),
    })
    .parse(JSON.parse(cleaned));

  return {
    transcript: parsed.transcript,
    language: parsed.language,
    englishMeaning: parsed.englishMeaning || parsed.transcript,
  };
}

export function createConfiguredLlmProvider(): AssistantLlmProvider | null {
  if (env.LLM_PROVIDER === "fallback" || !env.LLM_API_KEY) {
    return null;
  }

  if (env.LLM_PROVIDER === "openai") {
    return new OpenAIAssistantProvider(
      env.LLM_API_KEY,
      env.LLM_MODEL ?? "gpt-4o-mini"
    );
  }

  // Default for "gemini" or "auto" when LLM_API_KEY is supplied.
  if (env.LLM_PROVIDER === "auto" && env.LLM_API_KEY.startsWith("sk-")) {
    return new OpenAIAssistantProvider(
      env.LLM_API_KEY,
      env.LLM_MODEL ?? "gpt-4o-mini"
    );
  }

  return new GeminiAssistantProvider(
    env.LLM_API_KEY,
    env.LLM_MODEL ?? "gemini-2.5-flash"
  );
}
