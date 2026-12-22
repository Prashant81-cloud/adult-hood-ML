export const ASSISTANT_INTENTS = [
  "register_grievance",
  "check_status",
  "assistance_guide",
  "general_help",
] as const;

export const ASSISTANT_MODES = ["llm", "fallback"] as const;

export const ASSISTANT_MISSING_FIELDS = [
  "title",
  "description",
  "category",
  "location",
] as const;

export const INDIAN_LANGUAGE_CODES = [
  "en",
  "hi",
  "as",
  "bn",
  "brx",
  "doi",
  "gu",
  "kn",
  "ks",
  "kok",
  "mai",
  "ml",
  "mni",
  "mr",
  "ne",
  "or",
  "pa",
  "sa",
  "sat",
  "sd",
  "ta",
  "te",
  "ur",
] as const;

export type IndianLanguageCode = (typeof INDIAN_LANGUAGE_CODES)[number];

export interface IndianLanguageMeta {
  code: IndianLanguageCode;
  name: string;
  nativeName: string;
  isPrimary?: boolean;
  rtl?: boolean;
}

export const INDIAN_LANGUAGES: readonly IndianLanguageMeta[] = [
  { code: "en", name: "English", nativeName: "English", isPrimary: true },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी", isPrimary: true },
  { code: "as", name: "Assamese", nativeName: "অসমীয়া" },
  { code: "bn", name: "Bengali", nativeName: "বাংলা" },
  { code: "brx", name: "Bodo", nativeName: "बड़ो" },
  { code: "doi", name: "Dogri", nativeName: "डोगरी" },
  { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી" },
  { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ" },
  { code: "ks", name: "Kashmiri", nativeName: "कॉशुर / کٲشُر" },
  { code: "kok", name: "Konkani", nativeName: "कोंकणी" },
  { code: "mai", name: "Maithili", nativeName: "मैथिली" },
  { code: "ml", name: "Malayalam", nativeName: "മലയാളം" },
  { code: "mni", name: "Manipuri (Meitei)", nativeName: "মৈতৈলোন্" },
  { code: "mr", name: "Marathi", nativeName: "मराठी" },
  { code: "ne", name: "Nepali", nativeName: "नेपाली" },
  { code: "or", name: "Odia", nativeName: "ଓଡ଼ିଆ" },
  { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ" },
  { code: "sa", name: "Sanskrit", nativeName: "संस्कृतम्" },
  { code: "sat", name: "Santali", nativeName: "ᱥᱟᱱᱛᱟᱲᱤ" },
  { code: "sd", name: "Sindhi", nativeName: "सिन्धी / سنڌي" },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்" },
  { code: "te", name: "Telugu", nativeName: "తెలుగు" },
  { code: "ur", name: "Urdu", nativeName: "اردو", rtl: true },
] as const;

export const INDIAN_LANGUAGE_NAMES: Record<IndianLanguageCode, string> =
  Object.fromEntries(
    INDIAN_LANGUAGES.map((lang) => [lang.code, lang.name])
  ) as Record<IndianLanguageCode, string>;
