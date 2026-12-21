import type { SupportedLanguage } from "@adulthood/shared";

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
