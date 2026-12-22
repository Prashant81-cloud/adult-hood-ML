"use client";

import * as React from "react";
import { Check, Languages, Loader2, Search, X } from "lucide-react";
import {
  INDIAN_LANGUAGES,
  INDIAN_LANGUAGE_CODES,
  type AssistantTranslateResponseData,
  type IndianLanguageCode,
} from "@adulthood/shared";
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function storageKeyForUser(userId: string): string {
  return `adulthood:senior-language:v2:${userId}`;
}

function legacyStorageKeyForUser(userId: string): string {
  return `adulthood:senior-language-onboarding:v1:${userId}`;
}

function cacheKeyForLanguage(lang: IndianLanguageCode): string {
  return `adulthood:senior-i18n-cache:v1:${lang}`;
}

function isValidLang(value: string | null | undefined): value is IndianLanguageCode {
  if (!value) return false;
  return (INDIAN_LANGUAGE_CODES as readonly string[]).includes(value);
}

const SKIP_TEXT_REGEX =
  /^(\s*|[\d\s.,:/+\-()•%]+|[A-Z]{2,5}-\d{8}-[A-F0-9]{4,}|AHID-[A-Z0-9-]+|[^\s@]+@[^\s@]+\.[^\s@]+|https?:\/\/\S+|adultHOOD)$/i;

function shouldSkipText(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 2) return true;
  if (SKIP_TEXT_REGEX.test(trimmed)) return true;
  return false;
}

function readSavedLanguage(
  userId: string | null
): { code: IndianLanguageCode; completed: boolean } {
  if (!userId || typeof window === "undefined") {
    return { code: "en", completed: true };
  }
  try {
    const v2 = window.localStorage.getItem(storageKeyForUser(userId));
    if (isValidLang(v2)) {
      return { code: v2, completed: true };
    }
    const v1 = window.localStorage.getItem(legacyStorageKeyForUser(userId));
    if (v1) {
      const parsed = JSON.parse(v1) as unknown;
      if (Array.isArray(parsed) && typeof parsed[0] === "string" && isValidLang(parsed[0])) {
        return { code: parsed[0], completed: true };
      }
      return { code: "en", completed: true };
    }
  } catch {
    // Ignore storage read errors
  }
  return { code: "en", completed: false };
}

function readCache(lang: IndianLanguageCode): Record<string, string> {
  if (typeof window === "undefined" || lang === "en") return {};
  try {
    const raw = window.localStorage.getItem(cacheKeyForLanguage(lang));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
  } catch {
    // Ignore corrupted cache
  }
  return {};
}

function writeCache(lang: IndianLanguageCode, cache: Record<string, string>) {
  if (typeof window === "undefined" || lang === "en") return;
  try {
    window.localStorage.setItem(cacheKeyForLanguage(lang), JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

interface SeniorLanguageContextValue {
  language: IndianLanguageCode;
  isRtl: boolean;
  isTranslating: boolean;
  hasCompletedOnboarding: boolean;
  isPickerOpen: boolean;
  openPicker: () => void;
  closePicker: () => void;
  selectLanguage: (code: IndianLanguageCode) => void;
  translateText: (text: string, targetLang?: IndianLanguageCode) => Promise<string>;
}

const SeniorLanguageContext = React.createContext<SeniorLanguageContextValue>({
  language: "en",
  isRtl: false,
  isTranslating: false,
  hasCompletedOnboarding: true,
  isPickerOpen: false,
  openPicker: () => {},
  closePicker: () => {},
  selectLanguage: () => {},
  translateText: async (text) => text,
});

export function useSeniorLanguage() {
  return React.useContext(SeniorLanguageContext);
}

const listeners = new Set<() => void>();
function emitChange() {
  listeners.forEach((fn) => fn());
}

function subscribeStorage(cb: () => void) {
  listeners.add(cb);
  if (typeof window !== "undefined") {
    window.addEventListener("storage", cb);
  }
  return () => {
    listeners.delete(cb);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", cb);
    }
  };
}

export function SeniorLanguageProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const savedSnapshot = React.useSyncExternalStore(
    subscribeStorage,
    () => {
      const s = readSavedLanguage(userId);
      return `${s.completed ? "1" : "0"}:${s.code}`;
    },
    () => "1:en"
  );

  const [completedFlag, codePart] = savedSnapshot.split(":");
  const hasCompletedOnboarding = completedFlag === "1";
  const language: IndianLanguageCode = isValidLang(codePart) ? codePart : "en";
  const langMeta = INDIAN_LANGUAGES.find((l) => l.code === language);
  const isRtl = Boolean(langMeta?.rtl);

  const [isPickerOpen, setIsPickerOpen] = React.useState(false);
  const [isTranslating, setIsTranslating] = React.useState(false);

  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const cacheRef = React.useRef<Map<IndianLanguageCode, Record<string, string>>>(
    new Map()
  );
  const origTextRef = React.useRef<WeakMap<Text, string>>(new WeakMap());
  const origAttrRef = React.useRef<
    WeakMap<Element, Partial<Record<"placeholder" | "aria-label" | "title", string>>>
  >(new WeakMap());
  const inFlightRef = React.useRef<Set<string>>(new Set());
  const failedUntilRef = React.useRef<Map<string, number>>(new Map());
  const applyingRef = React.useRef(false);

  const getLangCache = React.useCallback((lang: IndianLanguageCode) => {
    let existing = cacheRef.current.get(lang);
    if (!existing) {
      existing = readCache(lang);
      cacheRef.current.set(lang, existing);
    }
    return existing;
  }, []);

  const translateText = React.useCallback(
    async (text: string, targetLang?: IndianLanguageCode): Promise<string> => {
      const target = targetLang ?? language;
      const trimmed = text.trim();
      if (!trimmed || target === "en" || shouldSkipText(trimmed)) {
        return text;
      }
      const cache = getLangCache(target);
      if (cache[trimmed]) {
        return cache[trimmed];
      }
      try {
        const res = await apiFetch<AssistantTranslateResponseData>(
          "/api/assistant/translate",
          {
            method: "POST",
            body: JSON.stringify({
              targetLanguage: target,
              sourceLanguage: "en",
              texts: [trimmed],
            }),
          }
        );
        const translated = res.translations[0]?.trim() || trimmed;
        if (translated !== trimmed) {
          cache[trimmed] = translated;
          writeCache(target, cache);
        }
        return translated;
      } catch {
        return text;
      }
    },
    [getLangCache, language]
  );

  const selectLanguage = React.useCallback(
    (code: IndianLanguageCode) => {
      if (userId && typeof window !== "undefined") {
        try {
          window.localStorage.setItem(storageKeyForUser(userId), code);
        } catch {
          // Ignore storage error
        }
      }
      setIsPickerOpen(false);
      emitChange();
    },
    [userId]
  );

  // Scoped DOM translator for the entire senior portal UI.
  React.useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const attrs: Array<"placeholder" | "aria-label" | "title"> = [
      "placeholder",
      "aria-label",
      "title",
    ];

    const isIgnoredElement = (el: Element | null): boolean => {
      if (!el) return true;
      if (el.closest("[data-no-translate='true']")) return true;
      const tag = el.tagName;
      return tag === "SCRIPT" || tag === "STYLE" || tag === "CODE" || tag === "TEXTAREA";
    };

    const restoreEnglish = () => {
      applyingRef.current = true;
      try {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode() as Text | null;
        while (node) {
          const orig = origTextRef.current.get(node);
          if (orig !== undefined && node.nodeValue !== orig) {
            node.nodeValue = orig;
          }
          node = walker.nextNode() as Text | null;
        }
        const elements = root.querySelectorAll("[placeholder], [aria-label], [title]");
        elements.forEach((el) => {
          const saved = origAttrRef.current.get(el);
          if (!saved) return;
          attrs.forEach((attr) => {
            if (saved[attr] !== undefined && el.getAttribute(attr) !== saved[attr]) {
              el.setAttribute(attr, saved[attr]!);
            }
          });
        });
      } finally {
        applyingRef.current = false;
      }
    };

    if (language === "en") {
      restoreEnglish();
      return;
    }

    let cancelled = false;
    let timer: number | null = null;

    const applyAndCollect = () => {
      if (cancelled || applyingRef.current) return;
      const cache = getLangCache(language);
      const missingSet = new Set<string>();

      applyingRef.current = true;
      try {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode() as Text | null;
        while (node) {
          const parent = node.parentElement;
          if (!isIgnoredElement(parent)) {
            let orig = origTextRef.current.get(node);
            const current = node.nodeValue ?? "";
            if (orig === undefined) {
              orig = current;
              origTextRef.current.set(node, orig);
            } else if (
              current !== orig &&
              current.trim() !== (cache[orig.trim()] ?? "").trim()
            ) {
              // React updated this node's text dynamically.
              orig = current;
              origTextRef.current.set(node, orig);
            }

            const key = orig.trim();
            if (key && !shouldSkipText(key)) {
              const cached = cache[key];
              if (cached) {
                const leading = orig.match(/^\s*/)?.[0] ?? "";
                const trailing = orig.match(/\s*$/)?.[0] ?? "";
                const nextVal = `${leading}${cached}${trailing}`;
                if (node.nodeValue !== nextVal) {
                  node.nodeValue = nextVal;
                }
              } else {
                const flightKey = `${language}:${key}`;
                const retryAt = failedUntilRef.current.get(flightKey) ?? 0;
                if (
                  !inFlightRef.current.has(flightKey) &&
                  Date.now() >= retryAt
                ) {
                  missingSet.add(key);
                }
              }
            }
          }
          node = walker.nextNode() as Text | null;
        }

        const elements = root.querySelectorAll("[placeholder], [aria-label], [title]");
        elements.forEach((el) => {
          if (isIgnoredElement(el)) return;
          let saved = origAttrRef.current.get(el);
          if (!saved) {
            saved = {};
            origAttrRef.current.set(el, saved);
          }
          attrs.forEach((attr) => {
            const val = el.getAttribute(attr);
            if (!val) return;
            if (saved![attr] === undefined) {
              saved![attr] = val;
            }
            const origVal = saved![attr]!;
            const key = origVal.trim();
            if (!key || shouldSkipText(key)) return;
            const cached = cache[key];
            if (cached) {
              if (el.getAttribute(attr) !== cached) {
                el.setAttribute(attr, cached);
              }
            } else {
              const flightKey = `${language}:${key}`;
              const retryAt = failedUntilRef.current.get(flightKey) ?? 0;
              if (
                !inFlightRef.current.has(flightKey) &&
                Date.now() >= retryAt
              ) {
                missingSet.add(key);
              }
            }
          });
        });
      } finally {
        applyingRef.current = false;
      }

      if (missingSet.size === 0) return;

      const allMissing = Array.from(missingSet);
      const chunks: string[][] = [];
      for (let i = 0; i < allMissing.length; i += 60) {
        chunks.push(allMissing.slice(i, i + 60));
      }

      void (async () => {
        setIsTranslating(true);
        try {
          for (const chunk of chunks) {
            if (cancelled) break;
            chunk.forEach((t) => inFlightRef.current.add(`${language}:${t}`));
            try {
              const res = await apiFetch<AssistantTranslateResponseData>(
                "/api/assistant/translate",
                {
                  method: "POST",
                  body: JSON.stringify({
                    targetLanguage: language,
                    sourceLanguage: "en",
                    texts: chunk,
                  }),
                }
              );
              if (cancelled) break;
              const targetCache = getLangCache(language);
              chunk.forEach((src, idx) => {
                const translated = res.translations[idx]?.trim();
                if (translated) {
                  targetCache[src] = translated;
                  failedUntilRef.current.delete(`${language}:${src}`);
                }
              });
              writeCache(language, targetCache);
              applyAndCollect();
            } catch {
              // Back off for 30s on failure so we never hammer an offline/missing endpoint.
              const retryAt = Date.now() + 30_000;
              chunk.forEach((src) => {
                failedUntilRef.current.set(`${language}:${src}`, retryAt);
              });
            } finally {
              chunk.forEach((t) => inFlightRef.current.delete(`${language}:${t}`));
            }
          }
        } finally {
          if (!cancelled) {
            setIsTranslating(false);
          }
        }
      })();
    };

    const scheduleScan = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(applyAndCollect, 90);
    };

    applyAndCollect();

    const observer = new MutationObserver(() => {
      if (!applyingRef.current) {
        scheduleScan();
      }
    });
    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [getLangCache, language]);

  const contextValue = React.useMemo<SeniorLanguageContextValue>(
    () => ({
      language,
      isRtl,
      isTranslating,
      hasCompletedOnboarding,
      isPickerOpen,
      openPicker: () => setIsPickerOpen(true),
      closePicker: () => setIsPickerOpen(false),
      selectLanguage,
      translateText,
    }),
    [
      language,
      isRtl,
      isTranslating,
      hasCompletedOnboarding,
      isPickerOpen,
      selectLanguage,
      translateText,
    ]
  );

  return (
    <SeniorLanguageContext.Provider value={contextValue}>
      <div
        ref={rootRef}
        dir={isRtl ? "rtl" : "ltr"}
        className="flex flex-1 flex-col"
      >
        {children}
      </div>
    </SeniorLanguageContext.Provider>
  );
}

export function SeniorLanguagePickerButton() {
  const { language, isTranslating, openPicker } = useSeniorLanguage();
  const meta = INDIAN_LANGUAGES.find((l) => l.code === language) ?? INDIAN_LANGUAGES[0];

  return (
    <button
      type="button"
      data-no-translate="true"
      onClick={openPicker}
      title="Change language"
      aria-label={`Change language (currently ${meta.name})`}
      className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-foreground shadow-[0_2px_8px_rgba(92,64,38,0.04)] transition-colors hover:bg-secondary cursor-pointer"
    >
      {isTranslating ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
      ) : (
        <Languages className="h-3.5 w-3.5 text-primary" />
      )}
      <span>{meta.nativeName}</span>
    </button>
  );
}

export function SeniorLanguageOnboarding() {
  const { user } = useAuth();
  const {
    language,
    hasCompletedOnboarding,
    isPickerOpen,
    closePicker,
    selectLanguage,
  } = useSeniorLanguage();

  const [selectedCode, setSelectedCode] = React.useState<IndianLanguageCode>(language);
  const [query, setQuery] = React.useState("");

  const prevOpenRef = React.useRef(false);
  React.useEffect(() => {
    if (isPickerOpen && !prevOpenRef.current) {
      setSelectedCode(language);
    }
    prevOpenRef.current = isPickerOpen;
  }, [isPickerOpen, language]);

  const shouldShow =
    Boolean(user) &&
    (isPickerOpen || (user?.role === "senior" && !hasCompletedOnboarding));

  if (!shouldShow) {
    return null;
  }

  const trimmed = query.trim().toLowerCase();
  const filtered = INDIAN_LANGUAGES.filter((lang) => {
    if (!trimmed) return true;
    return (
      lang.name.toLowerCase().includes(trimmed) ||
      lang.nativeName.toLowerCase().includes(trimmed) ||
      lang.code.toLowerCase().includes(trimmed)
    );
  });

  const selectedMeta =
    INDIAN_LANGUAGES.find((l) => l.code === selectedCode) ?? INDIAN_LANGUAGES[0];

  const handleConfirm = () => {
    selectLanguage(selectedCode);
  };

  const handleSkipOrClose = () => {
    if (hasCompletedOnboarding || user?.role !== "senior") {
      closePicker();
    } else {
      selectLanguage(user?.preferredLanguage === "hi" ? "hi" : "en");
    }
  };

  return (
    <div
      data-no-translate="true"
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
              {hasCompletedOnboarding || user?.role !== "senior"
                ? "Switch App Language"
                : "Welcome • First-Time Setup"}
            </span>
            <button
              type="button"
              onClick={handleSkipOrClose}
              className="rounded-full px-3 py-1 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
            >
              {hasCompletedOnboarding || user?.role !== "senior" ? "Close" : "Skip"}
            </button>
          </div>

          <h2
            id="senior-lang-onboarding-title"
            className="mt-4 text-2xl font-bold tracking-tight text-foreground"
          >
            Choose your preferred language
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Select one language — this portal will switch to that language.
          </p>

          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search language (e.g. Bengali, Tamil, मराठी, Hindi)"
              aria-label="Search preferred language"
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
            Selected:{" "}
            <span className="font-semibold text-primary">
              {selectedMeta.nativeName} ({selectedMeta.name})
            </span>
          </p>
        </div>

        {/* Language Grid (Single Select Radio) */}
        <div className="flex-1 overflow-y-auto px-6 py-3">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No matching language found.
            </div>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup">
              {filtered.map((lang) => {
                const selected = selectedCode === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setSelectedCode(lang.code)}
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
            onClick={handleConfirm}
            className="w-full sm:w-auto sm:min-w-[220px]"
          >
            Continue in {selectedMeta.nativeName}
          </Button>
        </div>
      </div>
    </div>
  );
}
