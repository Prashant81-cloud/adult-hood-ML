import { env } from "../../config/env.js";
import { AppError } from "../../utils/errors.js";

const SERVICE_ID_MISC = "ai4bharat/indic-tts-coqui-misc-gpu--t4";
const SERVICE_ID_INDO_ARYAN = "ai4bharat/indic-tts-coqui-indo_aryan-gpu--t4";
const SERVICE_ID_DRAVIDIAN = "ai4bharat/indic-tts-coqui-dravidian-gpu--t4";

const INDO_ARYAN_DEVANAGARI_HINTS = new Set(["hi", "mr", "ne", "sa", "brx"]);

export interface BhashiniTtsRoute {
  language: string;
  serviceId: string;
}

/**
 * Picks Bhashini `sourceLanguage` and `serviceId` from the actual Unicode script
 * of the text. Bhashini itself does NOT auto-detect language.
 *
 * Latin-script text (English or Romanized Hinglish) routes to the English
 * `indic-tts-coqui-misc-gpu--t4` voice because the Indo-Aryan model expects
 * native Indic scripts.
 */
export function resolveBhashiniTtsRoute(
  text: string,
  hint?: string
): BhashiniTtsRoute {
  const normalizedHint = hint?.trim().toLowerCase();

  if (/[\u0900-\u097F]/.test(text)) {
    const lang =
      normalizedHint && INDO_ARYAN_DEVANAGARI_HINTS.has(normalizedHint)
        ? normalizedHint
        : "hi";
    return { language: lang, serviceId: SERVICE_ID_INDO_ARYAN };
  }
  if (/[\u0980-\u09FF]/.test(text)) {
    return {
      language: normalizedHint === "as" ? "as" : "bn",
      serviceId: SERVICE_ID_INDO_ARYAN,
    };
  }
  if (/[\u0A00-\u0A7F]/.test(text)) {
    return { language: "pa", serviceId: SERVICE_ID_INDO_ARYAN };
  }
  if (/[\u0A80-\u0AFF]/.test(text)) {
    return { language: "gu", serviceId: SERVICE_ID_INDO_ARYAN };
  }
  if (/[\u0B00-\u0B7F]/.test(text)) {
    return { language: "or", serviceId: SERVICE_ID_INDO_ARYAN };
  }
  if (/[\u0B80-\u0BFF]/.test(text)) {
    return { language: "ta", serviceId: SERVICE_ID_DRAVIDIAN };
  }
  if (/[\u0C00-\u0C7F]/.test(text)) {
    return { language: "te", serviceId: SERVICE_ID_DRAVIDIAN };
  }
  if (/[\u0C80-\u0CFF]/.test(text)) {
    return { language: "kn", serviceId: SERVICE_ID_DRAVIDIAN };
  }
  if (/[\u0D00-\u0D7F]/.test(text)) {
    return { language: "ml", serviceId: SERVICE_ID_DRAVIDIAN };
  }
  if (/[\u0600-\u06FF]/.test(text)) {
    const lang = normalizedHint === "ks" || normalizedHint === "sd"
      ? normalizedHint
      : "ur";
    return { language: lang, serviceId: SERVICE_ID_INDO_ARYAN };
  }

  return { language: "en", serviceId: SERVICE_ID_MISC };
}

export interface BhashiniTtsInput {
  text: string;
  language?: string;
  gender?: "female" | "male";
}

export interface BhashiniTtsResult {
  audioBase64: string;
  mimeType: string;
  language: string;
  serviceId: string;
}

export async function synthesizeSpeechWithBhashini(
  input: BhashiniTtsInput
): Promise<BhashiniTtsResult> {
  if (!env.BHASHINI_API_KEY) {
    throw new AppError(
      503,
      "Bhashini TTS is not configured on the server",
      "BHASHINI_NOT_CONFIGURED"
    );
  }

  const route = resolveBhashiniTtsRoute(input.text, input.language);
  const gender = input.gender ?? env.BHASHINI_TTS_GENDER;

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
          taskType: "tts",
          config: {
            language: {
              sourceLanguage: route.language,
            },
            serviceId: route.serviceId,
            gender,
            samplingRate: 22050,
          },
        },
      ],
      inputData: {
        input: [{ source: input.text }],
        audio: [{ audioContent: null }],
      },
    }),
  });

  if (!response.ok) {
    throw new AppError(
      502,
      `Bhashini TTS returned status ${response.status}`,
      "BHASHINI_TTS_ERROR"
    );
  }

  const payload = (await response.json()) as {
    pipelineResponse?: Array<{
      taskType?: string;
      audio?: Array<{
        audioContent?: string | null;
      }>;
      config?: {
        audioFormat?: string;
      };
    }>;
  };

  const task =
    payload.pipelineResponse?.find((item) => item.taskType === "tts") ??
    payload.pipelineResponse?.[0];
  const audioContent = task?.audio?.[0]?.audioContent?.trim();

  if (!audioContent) {
    throw new AppError(
      502,
      "Bhashini TTS returned empty audio",
      "BHASHINI_TTS_EMPTY"
    );
  }

  const rawFormat = task?.config?.audioFormat?.toLowerCase();
  const mimeType =
    rawFormat === "mp3"
      ? "audio/mpeg"
      : rawFormat === "ogg"
        ? "audio/ogg"
        : "audio/wav";

  return {
    audioBase64: audioContent,
    mimeType,
    language: route.language,
    serviceId: route.serviceId,
  };
}
