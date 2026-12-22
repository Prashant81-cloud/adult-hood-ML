import {
  GRIEVANCE_STATUS_LABELS,
  type AssistantConfirmRequest,
  type AssistantConfirmResponseData,
  type AssistantGrievanceDraft,
  type AssistantMissingField,
  type AssistantTranscribeRequest,
  type AssistantTranscribeResponseData,
  type AssistantTranslateRequest,
  type AssistantTranslateResponseData,
  type AssistantTurnRequest,
  type AssistantTurnResponseData,
  type Grievance,
  type GrievanceStatus,
  type IndianLanguageCode,
  type PublicUser,
  type SupportedLanguage,
} from "@adulthood/shared";
import {
  createGrievance,
  getGrievanceByTrackingId,
  listGrievances,
} from "../grievance/grievance.service.js";
import { synthesizeSpeechWithBhashini } from "./bhashini.tts.js";
import { runDeterministicFallback } from "./fallback.provider.js";
import { detectIndianLanguage } from "./language.util.js";
import {
  createConfiguredLlmProvider,
  transcribeAudioWithGemini,
  type StructuredLlmOutput,
} from "./llm.provider.js";
import { translateTexts } from "./translation.service.js";
import { assertConsentPermitted } from "../privacy/privacy.service.js";

const STATUS_LABELS_HI: Record<GrievanceStatus, string> = {
  submitted: "दर्ज (Submitted)",
  under_review: "समीक्षाधीन (Under Review)",
  assigned: "कर्मचारी को सौंपा गया (Assigned)",
  accepted: "स्वीकृत (Accepted)",
  in_progress: "प्रगति पर (In Progress)",
  resolved: "समाधान हो गया (Resolved)",
  closed: "बंद (Closed)",
  rejected: "अस्वीकृत / पुनः आवंटन के लिए (Rejected)",
};

function formatStatusExplanation(
  grievance: Grievance,
  lang: SupportedLanguage
): string {
  const latest =
    grievance.statusHistory[grievance.statusHistory.length - 1] ?? null;

  if (lang === "hi") {
    const statusText = STATUS_LABELS_HI[grievance.status];
    const assignedPart = grievance.assignedPersonnel
      ? ` यह शिकायत ${grievance.assignedPersonnel.name} को सौंपी गई है।`
      : "";
    const notePart = latest ? ` अंतिम अपडेट: ${latest.note}।` : "";
    const resPart = grievance.resolutionSummary
      ? ` समाधान: ${grievance.resolutionSummary}`
      : "";
    return `शिकायत ${grievance.trackingId} ("${grievance.title}") की वर्तमान स्थिति ${statusText} है।${assignedPart}${notePart}${resPart}`;
  }

  const statusText = GRIEVANCE_STATUS_LABELS[grievance.status];
  const assignedPart = grievance.assignedPersonnel
    ? ` It is assigned to ${grievance.assignedPersonnel.name}.`
    : "";
  const notePart = latest ? ` Latest update: ${latest.note}.` : "";
  const resPart = grievance.resolutionSummary
    ? ` Resolution: ${grievance.resolutionSummary}`
    : "";
  return `Grievance ${grievance.trackingId} ("${grievance.title}") is currently ${statusText}.${assignedPart}${notePart}${resPart}`;
}

function sanitizeDraft(
  raw: StructuredLlmOutput["draft"]
): AssistantGrievanceDraft {
  const draft: AssistantGrievanceDraft = {};
  if (raw.title) draft.title = raw.title;
  if (raw.description) draft.description = raw.description;
  if (raw.category) draft.category = raw.category;
  if (raw.priority) draft.priority = raw.priority;
  if (raw.location) draft.location = raw.location;
  return draft;
}

function computeMissing(draft: AssistantGrievanceDraft): AssistantMissingField[] {
  const missing: AssistantMissingField[] = [];
  if (!draft.category) missing.push("category");
  if (!draft.description || draft.description.trim().length < 10) {
    missing.push("description");
  }
  if (!draft.location || draft.location.trim().length < 2) {
    missing.push("location");
  }
  if (!draft.title || draft.title.trim().length < 5) {
    missing.push("title");
  }
  return missing;
}

export async function processAssistantTurn(
  input: AssistantTurnRequest,
  seniorUser: PublicUser
): Promise<AssistantTurnResponseData> {
  await assertConsentPermitted(seniorUser.id, "ai_assistant_processing");

  const detectedLanguage = detectIndianLanguage(
    input.message,
    input.preferredLanguage
  );

  const llmTurnInput = {
    message: input.message,
    detectedLanguage,
    history: input.history ?? [],
    draft: input.draft ?? {},
    pendingMissingField: input.pendingMissingField,
  };

  let providerMode: "llm" | "fallback" = "fallback";
  let structured: StructuredLlmOutput;

  const provider = createConfiguredLlmProvider();
  if (provider) {
    try {
      structured = await provider.extractStructuredTurn(llmTurnInput);
      providerMode = "llm";
    } catch {
      structured = runDeterministicFallback(llmTurnInput);
      providerMode = "fallback";
    }
  } else {
    structured = runDeterministicFallback(llmTurnInput);
  }

  const language: IndianLanguageCode =
    providerMode === "llm" ? structured.language : detectedLanguage;
  const draft = sanitizeDraft(structured.draft);
  const missingFields = computeMissing(draft);
  const needsConfirmation =
    structured.intent === "register_grievance" && missingFields.length === 0;

  let reply = structured.reply;
  let summary = needsConfirmation ? (structured.summary ?? null) : null;
  let grievanceStatusResult: Grievance | null = null;

  // If deterministic fallback answered in English while target language is another Indian language, translate it.
  if (providerMode === "fallback" && language !== "en" && language !== "hi") {
    const toTranslate = summary ? [reply, summary] : [reply];
    const translated = await translateTexts(toTranslate, language, "en");
    reply = translated.translations[0] ?? reply;
    if (summary) {
      summary = translated.translations[1] ?? summary;
    }
  }

  // Controlled backend tool execution for checking grievance status
  if (structured.intent === "check_status") {
    const statusLang: SupportedLanguage = language === "hi" ? "hi" : "en";
    if (structured.trackingId) {
      try {
        grievanceStatusResult = await getGrievanceByTrackingId(
          structured.trackingId,
          seniorUser
        );
        reply = formatStatusExplanation(grievanceStatusResult, statusLang);
      } catch {
        reply =
          statusLang === "hi"
            ? `मुझे आपके खाते में ट्रैकिंग आईडी ${structured.trackingId} वाली कोई शिकायत नहीं मिली। कृपया आईडी दोबारा जाँचें।`
            : `I could not find a grievance with tracking ID ${structured.trackingId} under your account. Please double-check the tracking ID.`;
      }
    } else {
      const { grievances } = await listGrievances(seniorUser, {});
      if (grievances.length > 0) {
        grievanceStatusResult = grievances[0];
        reply = formatStatusExplanation(grievanceStatusResult, statusLang);
      } else {
        reply =
          statusLang === "hi"
            ? "आपके खाते में अभी कोई शिकायत दर्ज नहीं है। यदि आप नई शिकायत दर्ज करना चाहते हैं, तो कृपया अपनी समस्या बताएँ।"
            : "You do not have any grievances registered yet. If you would like to file one, please tell me what help you need.";
      }
    }
    if (language !== "en" && language !== "hi") {
      const translated = await translateTexts([reply], language, "en");
      reply = translated.translations[0] ?? reply;
    }
  }

  return {
    reply,
    language,
    intent: structured.intent,
    providerMode,
    draft,
    missingFields,
    needsConfirmation,
    summary,
    grievanceStatusResult,
  };
}

export async function confirmAssistantGrievance(
  input: AssistantConfirmRequest,
  seniorUser: PublicUser
): Promise<AssistantConfirmResponseData> {
  const grievance = await createGrievance(input.draft, seniorUser);

  let reply =
    input.language === "hi"
      ? `आपकी शिकायत सफलतापूर्वक दर्ज हो गई है। आपका ट्रैकिंग आईडी ${grievance.trackingId} है। आप इसे कभी भी ट्रैक कर सकते हैं।`
      : `Your grievance has been registered successfully. Your tracking ID is ${grievance.trackingId}. You can use it anytime to track updates.`;

  if (input.language !== "en" && input.language !== "hi") {
    const translated = await translateTexts([reply], input.language, "en");
    reply = translated.translations[0] ?? reply;
  }

  return {
    grievance,
    reply,
    language: input.language,
  };
}

export async function transcribeAssistantAudio(
  input: AssistantTranscribeRequest,
  seniorUser: PublicUser
): Promise<AssistantTranscribeResponseData> {
  await assertConsentPermitted(seniorUser.id, "ai_assistant_processing");

  const result = await transcribeAudioWithGemini({
    audioBase64: input.audioBase64,
    mimeType: input.mimeType,
    preferredLanguage: input.preferredLanguage,
  });

  return {
    transcript: result.transcript,
    language: result.language,
    englishMeaning: result.englishMeaning,
    providerMode: "llm",
  };
}

export async function synthesizeAssistantSpeech(
  input: {
    text: string;
    language?: string;
    gender?: "female" | "male";
  },
  seniorUser: PublicUser
): Promise<{
  audioBase64: string;
  mimeType: string;
  language: string;
  serviceId: string;
  providerMode: "bhashini";
}> {
  await assertConsentPermitted(seniorUser.id, "ai_assistant_processing");

  const result = await synthesizeSpeechWithBhashini({
    text: input.text,
    language: input.language,
    gender: input.gender,
  });

  return {
    audioBase64: result.audioBase64,
    mimeType: result.mimeType,
    language: result.language,
    serviceId: result.serviceId,
    providerMode: "bhashini",
  };
}

export async function translateAssistantTexts(
  input: AssistantTranslateRequest,
  user: PublicUser
): Promise<AssistantTranslateResponseData> {
  if (user.role === "senior") {
    await assertConsentPermitted(user.id, "ai_assistant_processing");
  }

  const result = await translateTexts(
    input.texts,
    input.targetLanguage,
    input.sourceLanguage ?? "en"
  );

  return {
    targetLanguage: input.targetLanguage,
    translations: result.translations,
    providerMode: result.providerMode,
  };
}
