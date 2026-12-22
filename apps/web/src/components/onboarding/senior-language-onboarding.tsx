"use client";

import * as React from "react";
import { Check, Languages, Search, X } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface IndianLanguageOption {
  code: string;
  name: string;
  nativeName: string;
  isPrimary?: boolean;
}

// English + all 22 Eighth Schedule languages of India (UI-only selection).
const SENIOR_ONBOARDING_LANGUAGES: IndianLanguageOption[] = [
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
  { code: "ur", name: "Urdu", nativeName: "اردو" },
];

function storageKeyForUser(userId: string): string {
  return `adulthood:senior-language-onboarding:v1:${userId}`;
}

const listeners = new Set<() => void>();

function subscribeOnboarding(callback: () => void) {
  listeners.add(callback);
  const onStorage = () => callback();
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function notifyOnboarding() {
  listeners.forEach((fn) => fn());
}

export function SeniorLanguageOnboarding() {
  const { user } = useAuth();
  const userId = user?.role === "senior" ? user.id : null;
  const storageKey = userId ? storageKeyForUser(userId) : null;

  const isCompleted = React.useSyncExternalStore(
    subscribeOnboarding,
    () => {
      if (!storageKey || typeof window === "undefined") return true;
      try {
        return Boolean(window.localStorage.getItem(storageKey));
      } catch {
        return true;
      }
    },
    () => true
  );

  const [selectedCodes, setSelectedCodes] = React.useState<string[]>(() => [
    user?.preferredLanguage === "hi" ? "hi" : "en",
  ]);
  const [query, setQuery] = React.useState("");

  if (!userId || !storageKey || isCompleted) {
    return null;
  }

  const trimmed = query.trim().toLowerCase();
  const filtered = SENIOR_ONBOARDING_LANGUAGES.filter((lang) => {
    if (!trimmed) return true;
    return (
      lang.name.toLowerCase().includes(trimmed) ||
      lang.nativeName.toLowerCase().includes(trimmed) ||
      lang.code.toLowerCase().includes(trimmed)
    );
  });

  const toggleLanguage = (code: string) => {
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleFinish = (skipped = false) => {
    const payload = skipped
      ? [user?.preferredLanguage === "hi" ? "hi" : "en"]
      : selectedCodes;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // UI-only preference; ignore storage errors silently.
    }
    notifyOnboarding();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="senior-lang-onboarding-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-foreground/35 p-4 backdrop-blur-[2px]"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-border bg-background shadow-2xl">
        {/* Header */}
        <div className="bg-gradient-to-b from-[#f6eade] to-background px-6 pt-6 pb-4">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              <Languages className="h-3.5 w-3.5" />
              Welcome • First-Time Setup
            </span>
            <button
              type="button"
              onClick={() => handleFinish(true)}
              className="rounded-full px-3 py-1 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
            >
              Skip
            </button>
          </div>

          <h2
            id="senior-lang-onboarding-title"
            className="mt-4 text-2xl font-bold tracking-tight text-foreground"
          >
            Choose your preferred languages
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Tick one or more languages you are comfortable with — English,
            Hindi, and all 22 scheduled languages of India.
          </p>

          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search language (e.g. Tamil, मराठी, Hindi)"
              aria-label="Search preferred languages"
              className="pl-10 pr-9"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          <p className="mt-2.5 text-xs font-medium text-muted-foreground">
            <span className="font-semibold text-primary">
              {selectedCodes.length} selected
            </span>{" "}
            • UI preference only
          </p>
        </div>

        {/* Language Grid */}
        <div className="flex-1 overflow-y-auto px-6 py-3">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No matching language found.
            </div>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {filtered.map((lang) => {
                const selected = selectedCodes.includes(lang.code);
                return (
                  <button
                    key={lang.code}
                    type="button"
                    role="checkbox"
                    aria-checked={selected}
                    onClick={() => toggleLanguage(lang.code)}
                    className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-all cursor-pointer ${
                      selected
                        ? "border-primary bg-primary/10 shadow-sm"
                        : "border-border bg-card hover:border-primary/40 hover:bg-secondary/40"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`truncate text-base font-bold ${
                            selected ? "text-primary" : "text-foreground"
                          }`}
                        >
                          {lang.nativeName}
                        </span>
                        {lang.isPrimary ? (
                          <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                            Popular
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs font-medium text-muted-foreground">
                        {lang.name}
                      </p>
                    </div>
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-muted-foreground/40 bg-transparent"
                      }`}
                    >
                      {selected ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-border bg-card px-6 py-4">
          <p className="hidden text-xs text-muted-foreground sm:block">
            English + 22 scheduled Indian languages
          </p>
          <Button
            type="button"
            disabled={selectedCodes.length === 0}
            onClick={() => handleFinish(false)}
            className="w-full sm:w-auto sm:min-w-[200px]"
          >
            {selectedCodes.length === 0
              ? "Select at least 1 language"
              : `Continue (${selectedCodes.length} selected)`}
          </Button>
        </div>
      </div>
    </div>
  );
}
