import { z } from "zod";
import {
  ASSISTANT_INTENTS,
  GRIEVANCE_CATEGORIES,
  GRIEVANCE_PRIORITIES,
  SUPPORTED_LANGUAGES,
  type AssistantGrievanceDraft,
  type AssistantHistoryTurn,
  type AssistantMissingField,
  type SupportedLanguage,
} from "@adulthood/shared";
import { env } from "../../config/env.js";

export const structuredLlmOutputSchema = z.object({
  intent: z.enum(ASSISTANT_INTENTS),
  language: z.enum(SUPPORTED_LANGUAGES),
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
  detectedLanguage: SupportedLanguage;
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
  "language": "en" | "hi",
  "reply": string (warm, clear, concise senior-friendly response in the target language; Hindi should use Devanagari script),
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
