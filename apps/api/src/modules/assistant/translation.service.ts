import { z } from "zod";
import {
  INDIAN_LANGUAGE_NAMES,
  type IndianLanguageCode,
} from "@adulthood/shared";
import { env } from "../../config/env.js";

const SERVICE_ID_INDICTRANS = "ai4bharat/indictrans-v2-all-gpu--t4";

// Tokens that should stay untouched when translating UI strings / replies.
const SKIP_TRANSLATE_REGEX =
  /^(\s*|[\d\s.,:/+\-()•%]+|[A-Z]{2,5}-\d{8}-[A-F0-9]{4,}|AHID-[A-Z0-9-]+|[^\s@]+@[^\s@]+\.[^\s@]+|https?:\/\/\S+)$/i;

export interface TranslateBatchResult {
  translations: string[];
  providerMode: "bhashini" | "llm" | "identity";
}

function shouldSkipTranslation(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (SKIP_TRANSLATE_REGEX.test(trimmed)) return true;
  return false;
}

async function translateWithBhashini(
  texts: string[],
  sourceLanguage: IndianLanguageCode,
  targetLanguage: IndianLanguageCode
): Promise<string[]> {
  if (!env.BHASHINI_API_KEY) {
    throw new Error("BHASHINI_API_KEY not configured");
  }

  const response = await fetch(env.BHASHINI_API_URL, {
    method: "POST",
    headers: {
      Accept: "*/*",
      "Content-Type": "application/json",
      Authorization: env.BHASHINI_API_KEY,
    },
    signal: AbortSignal.timeout(12000),
    body: JSON.stringify({
      pipelineTasks: [
        {
          taskType: "translation",
          config: {
            language: {
              sourceLanguage,
              targetLanguage,
            },
            serviceId: SERVICE_ID_INDICTRANS,
          },
        },
      ],
      inputData: {
        input: texts.map((source) => ({ source })),
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Bhashini NMT returned status ${response.status}`);
  }

  const payload = (await response.json()) as {
    pipelineResponse?: Array<{
      taskType?: string;
      output?: Array<{ target?: string }>;
    }>;
  };

  const task =
    payload.pipelineResponse?.find((item) => item.taskType === "translation") ??
    payload.pipelineResponse?.[0];
  const outputs = task?.output;
  if (!outputs || outputs.length !== texts.length) {
    throw new Error("Bhashini NMT returned incomplete output array");
  }

  const results = outputs.map((entry, idx) => {
    const val = entry?.target?.trim();
    return val && val.length > 0 ? val : texts[idx];
  });

  // Sanity check: if non-English target returned identical English for everything, trigger LLM fallback.
  const unchangedCount = results.filter(
    (val, idx) => val.trim() === texts[idx].trim()
  ).length;
  if (
    sourceLanguage !== targetLanguage &&
    texts.length > 0 &&
    unchangedCount === texts.length
  ) {
    throw new Error("Bhashini NMT returned untranslated text");
  }

  return results;
}

async function translateWithGemini(
  texts: string[],
  sourceLanguage: IndianLanguageCode,
  targetLanguage: IndianLanguageCode
): Promise<string[]> {
  if (!env.LLM_API_KEY) {
    throw new Error("LLM_API_KEY not configured");
  }
  if (env.LLM_PROVIDER === "openai" || env.LLM_PROVIDER === "fallback") {
    throw new Error("Gemini API is not enabled for translation");
  }
  if (env.LLM_PROVIDER === "auto" && env.LLM_API_KEY.startsWith("sk-")) {
    throw new Error("Translation fallback requires a Gemini API key");
  }

  const model = env.LLM_MODEL ?? "gemini-3.1-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(env.LLM_API_KEY)}`;

  const targetName = INDIAN_LANGUAGE_NAMES[targetLanguage];
  const sourceName = INDIAN_LANGUAGE_NAMES[sourceLanguage];

  const systemPrompt = `You are a high-accuracy UI and assistant translator for the Indian senior citizen care app "adultHOOD".
Translate each string in the input JSON array from ${sourceName} (${sourceLanguage}) into natural, polite, senior-friendly ${targetName} (${targetLanguage}) using its standard native script.
Rules:
1. Return ONLY a valid JSON object: { "translations": string[] } with the EXACT SAME array length and order as the input array.
2. Keep the brand name "adultHOOD", tracking IDs (GRV-..., SOS-..., HCR-..., WLF-..., AHID-...), numbers, phone digits, emails, URLs, and emergency numbers (112, 108) unchanged.
3. Keep translations concise and natural for mobile/web UI buttons, labels, headings, and short prompts.
4. For Kashmiri (ks), Sindhi (sd), and Urdu (ur), use their standard script clearly (Urdu in Nastaliq/Arabic script; Kashmiri/Sindhi in Devanagari or Arabic script).`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(18000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [
        {
          role: "user",
          parts: [{ text: JSON.stringify({ texts }) }],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini translation returned status ${response.status}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!raw) {
    throw new Error("Gemini translation returned empty content");
  }

  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "");

  const parsed = z
    .object({
      translations: z.array(z.string()),
    })
    .parse(JSON.parse(cleaned));

  if (parsed.translations.length !== texts.length) {
    throw new Error("Gemini translation returned mismatched array length");
  }

  return parsed.translations.map((t, idx) =>
    t.trim().length > 0 ? t.trim() : texts[idx]
  );
}

/**
 * Batch-translates UI or assistant strings into any of the 23 supported languages.
 * Prefers Gemini 3.1 Flash-Lite for lesser-resourced scripts / reliability and
 * tries Bhashini IndicTrans v2 when configured. Never throws on missing keys if
 * identity fallback is requested via `allowFallbackToOriginal`.
 */
export async function translateTexts(
  texts: string[],
  targetLanguage: IndianLanguageCode,
  sourceLanguage: IndianLanguageCode = "en"
): Promise<TranslateBatchResult> {
  if (texts.length === 0 || targetLanguage === sourceLanguage) {
    return {
      translations: texts,
      providerMode: "identity",
    };
  }

  const indicesToTranslate: number[] = [];
  const filteredInputs: string[] = [];

  for (let i = 0; i < texts.length; i += 1) {
    if (!shouldSkipTranslation(texts[i])) {
      indicesToTranslate.push(i);
      filteredInputs.push(texts[i]);
    }
  }

  if (filteredInputs.length === 0) {
    return {
      translations: texts,
      providerMode: "identity",
    };
  }

  let translatedSlice: string[] | null = null;
  let providerMode: "bhashini" | "llm" | "identity" = "identity";

  // 1. Try Bhashini IndicTrans v2 first when configured.
  if (env.BHASHINI_API_KEY) {
    try {
      translatedSlice = await translateWithBhashini(
        filteredInputs,
        sourceLanguage,
        targetLanguage
      );
      providerMode = "bhashini";
    } catch {
      translatedSlice = null;
    }
  }

  // 2. Fallback to Gemini 3.1 Flash-Lite for full 23-language coverage & resilience.
  if (!translatedSlice && env.LLM_API_KEY) {
    try {
      translatedSlice = await translateWithGemini(
        filteredInputs,
        sourceLanguage,
        targetLanguage
      );
      providerMode = "llm";
    } catch {
      translatedSlice = null;
    }
  }

  if (!translatedSlice) {
    return {
      translations: texts,
      providerMode: "identity",
    };
  }

  const output = [...texts];
  for (let i = 0; i < indicesToTranslate.length; i += 1) {
    output[indicesToTranslate[i]] = translatedSlice[i];
  }

  return {
    translations: output,
    providerMode,
  };
}
