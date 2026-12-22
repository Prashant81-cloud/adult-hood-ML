import type { IndianLanguageCode, SupportedLanguage } from "@adulthood/shared";

const DEVANAGARI_REGEX = /[\u0900-\u097F]/;

const ROMANIZED_HINDI_TOKENS = new Set([
  "mujhe",
  "mujhko",
  "mera",
  "meri",
  "mere",
  "madad",
  "sahayata",
  "shikayat",
  "karni",
  "karna",
  "karo",
  "kijiye",
  "hai",
  "hain",
  "nahi",
  "nahin",
  "dawai",
  "dava",
  "dawa",
  "paani",
  "pani",
  "bijli",
  "namaste",
  "namaskar",
  "kripya",
  "kripaya",
  "batao",
  "bataiye",
  "kya",
  "haan",
  "chahiye",
  "samasya",
  "stithi",
  "sthiti",
  "kahan",
  "ghar",
  "pareshaani",
  "pareshani",
  "seva",
  "sevaen",
]);

export function detectLanguage(
  text: string,
  hint?: SupportedLanguage
): SupportedLanguage {
  if (DEVANAGARI_REGEX.test(text)) {
    return "hi";
  }

  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  let hindiMatches = 0;
  for (const word of words) {
    if (ROMANIZED_HINDI_TOKENS.has(word)) {
      hindiMatches += 1;
    }
  }

  if (hindiMatches >= 2) {
    return "hi";
  }

  if (hindiMatches === 1 && words.length <= 4) {
    return "hi";
  }

  // If the user only typed a tracking ID or short numeric/code input, respect their UI language hint.
  const onlyCodeOrNumbers = /^[A-Z0-9\-\s.,]+$/i.test(text.trim()) && words.length <= 3;
  if (onlyCodeOrNumbers && hint) {
    return hint;
  }

  return "en";
}

export function detectIndianLanguage(
  text: string,
  hint?: IndianLanguageCode
): IndianLanguageCode {
  if (/[\u0980-\u09FF]/.test(text)) {
    return hint === "as" || hint === "mni" ? hint : "bn";
  }
  if (/[\u0A00-\u0A7F]/.test(text)) return "pa";
  if (/[\u0A80-\u0AFF]/.test(text)) return "gu";
  if (/[\u0B00-\u0B7F]/.test(text)) return "or";
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta";
  if (/[\u0C00-\u0C7F]/.test(text)) return "te";
  if (/[\u0C80-\u0CFF]/.test(text)) return "kn";
  if (/[\u0D00-\u0D7F]/.test(text)) return "ml";
  if (/[\u1C50-\u1C7F]/.test(text)) return "sat";
  if (/[\u0600-\u06FF]/.test(text)) {
    return hint === "ks" || hint === "sd" ? hint : "ur";
  }
  if (DEVANAGARI_REGEX.test(text)) {
    if (
      hint === "mr" ||
      hint === "ne" ||
      hint === "sa" ||
      hint === "mai" ||
      hint === "kok" ||
      hint === "doi" ||
      hint === "brx" ||
      hint === "ks" ||
      hint === "sd"
    ) {
      return hint;
    }
    return "hi";
  }

  const fallbackHint: SupportedLanguage | undefined =
    hint === "hi" ? "hi" : hint === "en" ? "en" : undefined;
  const enOrHi = detectLanguage(text, fallbackHint);
  if (enOrHi === "hi") return "hi";

  return hint ?? "en";
}
