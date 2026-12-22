import {
  GRIEVANCE_CATEGORY_LABELS,
  GRIEVANCE_PRIORITY_LABELS,
  type AssistantGrievanceDraft,
  type AssistantMissingField,
  type GrievanceCategory,
  type GrievancePriority,
  type SupportedLanguage,
} from "@adulthood/shared";
import type { LlmTurnInput, StructuredLlmOutput } from "./llm.provider.js";

const TRACKING_ID_REGEX = /GRV-\d{8}-[A-F0-9]{6}/i;

const CATEGORY_KEYWORDS: Array<{
  category: GrievanceCategory;
  keywords: string[];
}> = [
  {
    category: "healthcare",
    keywords: [
      "medicine",
      "medicines",
      "doctor",
      "clinic",
      "hospital",
      "health",
      "blood pressure",
      "diabetes",
      "bp",
      "tablet",
      "pharmacy",
      "medical",
      "दवा",
      "दवाई",
      "दवाइयां",
      "डॉक्टर",
      "अस्पताल",
      "स्वास्थ्य",
      "इलाज",
      "बीमार",
      "dawai",
      "dawa",
    ],
  },
  {
    category: "pension_benefits",
    keywords: [
      "pension",
      "benefit",
      "benefits",
      "bank",
      "allowance",
      "ration",
      "fund",
      "पेंशन",
      "राशन",
      "बैंक",
      "भत्ता",
      "पैसा",
      "paisa",
    ],
  },
  {
    category: "utilities",
    keywords: [
      "water",
      "electricity",
      "power",
      "light",
      "outage",
      "bill",
      "tap",
      "पानी",
      "बिजली",
      "लाइट",
      "बिल",
      "नल",
      "paani",
      "bijli",
    ],
  },
  {
    category: "housing_safety",
    keywords: [
      "house",
      "home",
      "roof",
      "leak",
      "repair",
      "lock",
      "door",
      "railing",
      "ramp",
      "घर",
      "छत",
      "मरम्मत",
      "ताला",
      "दरवाजा",
      "सुरक्षा",
    ],
  },
  {
    category: "legal_aid",
    keywords: [
      "legal",
      "lawyer",
      "document",
      "documents",
      "aadhaar",
      "certificate",
      "property",
      "will",
      "कानूनी",
      "वकील",
      "कागज",
      "दस्तावेज",
      "आधार",
      "प्रमाणपत्र",
    ],
  },
  {
    category: "transport",
    keywords: [
      "transport",
      "bus",
      "cab",
      "auto",
      "ride",
      "travel",
      "wheelchair",
      "यात्रा",
      "बस",
      "गाड़ी",
      "रिक्शा",
      "आने जाने",
    ],
  },
  {
    category: "abuse_neglect",
    keywords: [
      "abuse",
      "harass",
      "harassment",
      "neglect",
      "threat",
      "misbehave",
      "दुर्व्यवहार",
      "परेशान",
      "धमकी",
      "उपेक्षा",
    ],
  },
];

const CATEGORY_LABELS_HI: Record<GrievanceCategory, string> = {
  healthcare: "स्वास्थ्य और दवाई",
  pension_benefits: "पेंशन और सरकारी लाभ",
  housing_safety: "आवास और घर सुरक्षा",
  utilities: "पानी, बिजली और उपयोगिताएँ",
  legal_aid: "कानूनी सहायता और दस्तावेज़",
  transport: "यातायात सहायता",
  abuse_neglect: "दुर्व्यवहार या उपेक्षा",
  other: "अन्य सहायता",
};

const PRIORITY_LABELS_HI: Record<GrievancePriority, string> = {
  low: "कम",
  medium: "मध्यम",
  high: "उच्च",
  urgent: "अत्यावश्यक",
};

function inferCategory(text: string): GrievanceCategory | undefined {
  const lower = text.toLowerCase();
  for (const entry of CATEGORY_KEYWORDS) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      return entry.category;
    }
  }
  return undefined;
}

function inferPriority(text: string): GrievancePriority | undefined {
  const lower = text.toLowerCase();
  if (
    /urgent|emergency|immediately|asap|critical|तुरंत|अत्यावश्यक|आपात/.test(
      lower
    )
  ) {
    return "urgent";
  }
  if (/high|serious|severe|गंभीर|जरूरी|ज़्यादा/.test(lower)) {
    return "high";
  }
  if (/low|minor|कम|सामान्य/.test(lower)) {
    return "low";
  }
  return undefined;
}

const VAGUE_LOCATIONS = new Set([
  "home",
  "my home",
  "house",
  "my house",
  "here",
  "there",
  "place",
]);

function extractLocation(text: string): string | undefined {
  const enMatch =
    /\b(?:in|at|near|from)\s+([A-Za-z0-9][A-Za-z0-9\s,.-]{2,60}?)(?=\s+(?:and|because|since|for|please|urgent|is|are)\b|[.!?]|$)/i.exec(
      text
    );
  if (enMatch?.[1]) {
    const candidate = enMatch[1].trim();
    if (!VAGUE_LOCATIONS.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  const sectorMatch =
    /\b((?:sector|ward|block|phase|colony|nagar|vihar)\s+[A-Za-z0-9\-\s]{1,35})/i.exec(
      text
    );
  if (sectorMatch?.[1]) {
    return sectorMatch[1].trim();
  }

  const hiMatch =
    /([^\s,।]+(?:\s+[^\s,।]+){0,4})\s+(?:में|से|के पास|इलाके)\b/.exec(text);
  if (hiMatch?.[1] && hiMatch[1].trim().length >= 2) {
    return hiMatch[1].trim();
  }

  return undefined;
}

function buildTitleFromText(
  text: string,
  category: GrievanceCategory | undefined,
  lang: SupportedLanguage
): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length >= 5 && cleaned.length <= 75) {
    return cleaned;
  }
  if (cleaned.length > 75) {
    return `${cleaned.slice(0, 72).trim()}...`;
  }
  if (category) {
    return lang === "hi"
      ? `${CATEGORY_LABELS_HI[category]} सहायता अनुरोध`
      : `${GRIEVANCE_CATEGORY_LABELS[category]} assistance request`;
  }
  return "";
}

function isEmergencyQuery(text: string): boolean {
  return /\b(heart attack|chest pain|unconscious|bleeding heavily|stroke|ambulance|call 112|call 911|fire)\b|सीने में दर्द|बेहोश|दिल का दौरा|एम्बुलेंस|खून बह/i.test(
    text
  );
}

function isStatusIntent(text: string, hasDraft: boolean): boolean {
  if (TRACKING_ID_REGEX.test(text)) {
    return true;
  }
  if (hasDraft) {
    return /\b(status|track|where is my)\b|स्थिति|ट्रैक|स्टेटस/i.test(text);
  }
  return /\b(status|track|tracking|where is my complaint|where is my grievance|progress|update on my)\b|स्थिति|ट्रैक|स्टेटस|मेरी शिकायत|गया है/i.test(
    text
  );
}

function isGuideIntent(text: string, hasDraft: boolean): boolean {
  if (hasDraft) {
    return false;
  }
  const hasSpecificCategory = Boolean(inferCategory(text));
  if (hasSpecificCategory && text.trim().split(/\s+/).length > 5) {
    return false;
  }
  return /\b(help|what can you do|services|available assistance|guide|options|how does this work|hello|hi|namaste)\b|मदद|सहायता|क्या कर सकते|सेवाएं|नमस्ते|जानकारी/i.test(
    text
  );
}

function isGrievanceIntent(text: string, hasDraft: boolean): boolean {
  if (hasDraft) {
    return true;
  }
  if (inferCategory(text)) {
    return true;
  }
  return /\b(grievance|complaint|problem|issue|register|file|submit|need|broken|missing|not working|deliver|delivery)\b|शिकायत|समस्या|परेशानी|दर्ज|चाहिए|नहीं आ|खराब|डिलीवरी/i.test(
    text
  );
}

function computeMissingFields(
  draft: AssistantGrievanceDraft
): AssistantMissingField[] {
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

function followUpPrompt(
  field: AssistantMissingField,
  lang: SupportedLanguage
): string {
  if (lang === "hi") {
    switch (field) {
      case "category":
        return "मैं आपकी शिकायत दर्ज करने में मदद कर सकता हूँ। कृपया बताएँ यह किस विषय से जुड़ी है — जैसे दवाई/स्वास्थ्य, पेंशन, बिजली-पानी, घर सुरक्षा, कानूनी सहायता, या यातायात?";
      case "description":
        return "कृपया अपनी समस्या के बारे में थोड़ा विस्तार से बताएँ ताकि मैं सही विवरण दर्ज कर सकूँ।";
      case "location":
        return "कृपया अपना मोहल्ला, सेक्टर या वार्ड (स्थान) बताएँ जहाँ सहायता चाहिए।";
      case "title":
        return "कृपया इस शिकायत के लिए एक छोटा शीर्षक या मुख्य बात बताएँ।";
    }
  }

  switch (field) {
    case "category":
      return "I can help register your grievance. Which category fits best — healthcare, pension/benefits, utilities, housing safety, legal aid, transport, or something else?";
    case "description":
      return "Could you share a few more details about the issue so I can include a clear description?";
    case "location":
      return "Please tell me your locality, sector, or address where assistance is needed.";
    case "title":
      return "Please give a short title summarizing your request.";
  }
}

function buildSummary(
  draft: Required<
    Pick<AssistantGrievanceDraft, "title" | "description" | "category" | "location">
  > & { priority: GrievancePriority },
  lang: SupportedLanguage
): string {
  if (lang === "hi") {
    return `शीर्षक: ${draft.title} | श्रेणी: ${CATEGORY_LABELS_HI[draft.category]} | प्राथमिकता: ${PRIORITY_LABELS_HI[draft.priority]} | स्थान: ${draft.location} | विवरण: ${draft.description}`;
  }
  return `Title: ${draft.title} | Category: ${GRIEVANCE_CATEGORY_LABELS[draft.category]} | Priority: ${GRIEVANCE_PRIORITY_LABELS[draft.priority]} | Location: ${draft.location} | Description: ${draft.description}`;
}

export function runDeterministicFallback(
  input: LlmTurnInput
): StructuredLlmOutput {
  const lang: SupportedLanguage = input.detectedLanguage === "hi" ? "hi" : "en";
  const text = input.message.trim();
  const hasDraft = Boolean(
    input.draft.title ||
      input.draft.description ||
      input.draft.category ||
      input.draft.location ||
      input.pendingMissingField
  );

  // 1. Emergency safety notice (never fake an emergency dispatch)
  if (isEmergencyQuery(text)) {
    return {
      intent: "general_help",
      language: lang,
      reply:
        lang === "hi"
          ? "यदि यह कोई चिकित्सीय या जीवन-संकट की आपात स्थिति है, तो कृपया तुरंत आपातकालीन सेवा 112 या एम्बुलेंस 108 पर कॉल करें। मैं यहाँ से आपातकालीन वाहन नहीं भेज सकता, लेकिन यदि आप चाहें तो सामान्य सहायता शिकायत दर्ज करने में मदद कर सकता हूँ।"
          : "If this is a medical or life-threatening emergency, please call local emergency services (112 or ambulance 108) immediately. I cannot dispatch emergency responders directly, though I can help register a support grievance once you are safe.",
      trackingId: null,
      draft: input.draft,
      missingFields: [],
      needsConfirmation: false,
      summary: null,
    };
  }

  // 2. Grievance status tracking
  if (isStatusIntent(text, hasDraft)) {
    const match = TRACKING_ID_REGEX.exec(text);
    return {
      intent: "check_status",
      language: lang,
      reply:
        lang === "hi"
          ? "मैं आपकी शिकायत की स्थिति जाँच रहा हूँ।"
          : "Let me check your grievance status.",
      trackingId: match ? match[0].toUpperCase() : null,
      draft: input.draft,
      missingFields: [],
      needsConfirmation: false,
      summary: null,
    };
  }

  // 3. Assistance guidance
  if (isGuideIntent(text, hasDraft)) {
    return {
      intent: "assistance_guide",
      language: lang,
      reply:
        lang === "hi"
          ? "नमस्ते! मैं आपकी दो भाषाओं (हिन्दी और अंग्रेज़ी) में मदद कर सकता हूँ: (1) स्वास्थ्य, पेंशन, बिजली-पानी, घर सुरक्षा, कानूनी या यातायात से जुड़ी शिकायत दर्ज करना, और (2) आपकी पुरानी शिकायतों की स्थिति बताना। शुरू करने के लिए बस अपनी समस्या बोलें या लिखें।"
          : "Hello! I can assist you in English and Hindi with: (1) registering grievances for healthcare, pension/benefits, utilities, housing safety, legal aid, or transport, and (2) checking the live status of your submitted grievances. Just tell me what you need help with.",
      trackingId: null,
      draft: input.draft,
      missingFields: [],
      needsConfirmation: false,
      summary: null,
    };
  }

  // 4. Grievance registration / multi-turn extraction
  if (isGrievanceIntent(text, hasDraft)) {
    const merged: AssistantGrievanceDraft = { ...input.draft };
    const inferredCategory = inferCategory(text);
    const inferredPriority = inferPriority(text);
    const inferredLocation = extractLocation(text);

    if (inferredCategory) {
      merged.category = inferredCategory;
    }
    if (inferredPriority) {
      merged.priority = inferredPriority;
    } else if (!merged.priority) {
      merged.priority = "medium";
    }

    if (input.pendingMissingField === "location") {
      merged.location = inferredLocation ?? text;
    } else if (inferredLocation) {
      merged.location = inferredLocation;
    }

    if (input.pendingMissingField === "category" && !merged.category) {
      merged.category = "other";
    }

    if (input.pendingMissingField === "title") {
      merged.title = text.slice(0, 150);
    }

    if (input.pendingMissingField === "description") {
      merged.description = merged.description
        ? `${merged.description}. ${text}`
        : text;
    } else if (input.pendingMissingField !== "location") {
      if (!merged.description) {
        merged.description = text;
      } else if (!merged.description.includes(text)) {
        merged.description = `${merged.description}. ${text}`;
      }
    }

    if (!merged.title) {
      const candidateTitle = buildTitleFromText(
        merged.description ?? text,
        merged.category,
        lang
      );
      if (candidateTitle.length >= 5) {
        merged.title = candidateTitle;
      }
    }

    const missingFields = computeMissingFields(merged);
    if (missingFields.length > 0) {
      return {
        intent: "register_grievance",
        language: lang,
        reply: followUpPrompt(missingFields[0], lang),
        trackingId: null,
        draft: merged,
        missingFields,
        needsConfirmation: false,
        summary: null,
      };
    }

    const finalizedDraft = {
      title: merged.title!,
      description: merged.description!,
      category: merged.category!,
      priority: merged.priority ?? ("medium" as const),
      location: merged.location!,
    };

    const summary = buildSummary(finalizedDraft, lang);
    const reply =
      lang === "hi"
        ? `मैंने आपकी शिकायत का विवरण तैयार कर लिया है। कृपया नीचे दिए गए सारांश की जाँच करें और दर्ज करने के लिए "पुष्टि करें" दबाएँ।`
        : "I have prepared your grievance summary. Please review the details below and click Confirm & Submit Grievance to register it.";

    return {
      intent: "register_grievance",
      language: lang,
      reply,
      trackingId: null,
      draft: finalizedDraft,
      missingFields: [],
      needsConfirmation: true,
      summary,
    };
  }

  // 5. General fallback prompt
  return {
    intent: "general_help",
    language: lang,
    reply:
      lang === "hi"
        ? "मैं आपकी बात समझना चाहता हूँ। क्या आप कोई नई शिकायत दर्ज करना चाहते हैं, या अपनी किसी शिकायत की स्थिति जानना चाहते हैं?"
        : "I want to make sure I help you properly. Would you like to register a new grievance, check an existing tracking ID, or hear what assistance options are available?",
    trackingId: null,
    draft: input.draft,
    missingFields: [],
    needsConfirmation: false,
    summary: null,
  };
}
