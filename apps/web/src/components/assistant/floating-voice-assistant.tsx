"use client";

import * as React from "react";
import {
  CheckCircle2,
  Loader2,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";
import {
  GRIEVANCE_CATEGORY_LABELS,
  GRIEVANCE_PRIORITY_LABELS,
  INDIAN_LANGUAGES,
  type AssistantConfirmResponseData,
  type AssistantGrievanceDraft,
  type AssistantHistoryTurn,
  type AssistantMissingField,
  type AssistantTranscribeResponseData,
  type AssistantTtsResponseData,
  type AssistantTurnResponseData,
  type Grievance,
  type IndianLanguageCode,
} from "@adulthood/shared";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useSeniorLanguage } from "@/components/onboarding/senior-language-onboarding";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GrievanceStatusBadge } from "@/components/grievances/grievance-badges";

export const ASSISTANT_GRIEVANCE_CREATED_EVENT = "adulthood:grievance-created";

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  language: IndianLanguageCode;
  providerMode?: "llm" | "fallback";
  grievanceStatusResult?: Grievance | null;
}

const MAX_RECORDING_MS = 25_000;

function pickRecorderMimeType(): string {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return "audio/webm";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/ogg",
  ];
  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return "audio/webm";
}

function normalizeMimeForApi(
  mimeType: string
): "audio/webm" | "audio/mp4" | "audio/ogg" | "audio/wav" | "audio/mpeg" | "audio/aac" {
  const base = mimeType.split(";")[0]?.trim().toLowerCase() ?? "audio/webm";
  if (base === "audio/mp4" || base === "audio/x-m4a" || base === "audio/m4a") {
    return "audio/mp4";
  }
  if (base === "audio/ogg") return "audio/ogg";
  if (base === "audio/wav") return "audio/wav";
  if (base === "audio/mpeg") return "audio/mpeg";
  if (base === "audio/aac") return "audio/aac";
  return "audio/webm";
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read recorded audio"));
    reader.readAsDataURL(blob);
  });
}

const subscribeNoop = () => () => {};

const QUICK_PROMPTS: Record<"en" | "hi", string[]> = {
  en: [
    "What help can you give?",
    "Medicine delivery in Sector 14",
    "Check latest grievance status",
  ],
  hi: [
    "आप क्या मदद कर सकते हैं?",
    "सेक्टर 14 में दवाई डिलीवरी चाहिए",
    "मेरी शिकायत की स्थिति बताओ",
  ],
};

function createWelcomeMessage(lang: IndianLanguageCode): ChatEntry {
  return {
    id: "welcome-msg",
    role: "assistant",
    language: lang,
    text:
      lang === "hi"
        ? "नमस्ते! मैं आपका adultHOOD वॉइस सहायक हूँ। बोलकर या लिखकर शिकायत दर्ज करें या स्थिति पूछें।"
        : "Hello! I am your adultHOOD Voice Assistant. Speak in any Indian language or type to file a grievance, check status, or ask for help.",
  };
}

export function FloatingVoiceAssistant() {
  const { language: appLanguage, openPicker } = useSeniorLanguage();

  const [isOpen, setIsOpen] = React.useState(false);
  const [spokenLanguage, setSpokenLanguage] =
    React.useState<IndianLanguageCode | null>(null);
  const language: IndianLanguageCode = spokenLanguage ?? appLanguage;
  const langMeta =
    INDIAN_LANGUAGES.find((l) => l.code === language) ?? INDIAN_LANGUAGES[0];
  const recorderSupported = React.useSyncExternalStore(
    subscribeNoop,
    () =>
      typeof window !== "undefined" &&
      typeof MediaRecorder !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia),
    () => false
  );
  const ttsSupported = React.useSyncExternalStore(
    subscribeNoop,
    () => typeof window !== "undefined",
    () => false
  );

  const [voiceEnabled, setVoiceEnabled] = React.useState(true);
  const [isListening, setIsListening] = React.useState(false);
  const [isTranscribing, setIsTranscribing] = React.useState(false);
  const [micError, setMicError] = React.useState<string | null>(null);

  const [textInput, setTextInput] = React.useState("");
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [isConfirming, setIsConfirming] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [messages, setMessages] = React.useState<ChatEntry[]>(() => [
    createWelcomeMessage(appLanguage),
  ]);
  const [draft, setDraft] = React.useState<AssistantGrievanceDraft>({});
  const [pendingMissingField, setPendingMissingField] = React.useState<
    AssistantMissingField | undefined
  >(undefined);
  const [needsConfirmation, setNeedsConfirmation] = React.useState(false);
  const [confirmationSummary, setConfirmationSummary] = React.useState<
    string | null
  >(null);

  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const mediaStreamRef = React.useRef<MediaStream | null>(null);
  const audioChunksRef = React.useRef<Blob[]>([]);
  const maxRecordTimerRef = React.useRef<number | null>(null);
  const recordingStartedAtRef = React.useRef<number>(0);
  const ttsAudioRef = React.useRef<HTMLAudioElement | null>(null);
  const speakSeqRef = React.useRef(0);
  const abortedRef = React.useRef(false);
  const chatEndRef = React.useRef<HTMLDivElement | null>(null);

  const stopTtsPlayback = React.useCallback(() => {
    speakSeqRef.current += 1;
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.currentTime = 0;
      ttsAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const clearRecordTimer = React.useCallback(() => {
    if (maxRecordTimerRef.current !== null) {
      window.clearTimeout(maxRecordTimerRef.current);
      maxRecordTimerRef.current = null;
    }
  }, []);

  const releaseMediaStream = React.useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    if (isOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [isOpen, messages, needsConfirmation, isListening, isTranscribing]);

  React.useEffect(() => {
    return () => {
      abortedRef.current = true;
      clearRecordTimer();
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
      releaseMediaStream();
      stopTtsPlayback();
    };
  }, [clearRecordTimer, releaseMediaStream, stopTtsPlayback]);

  const stopAudioActivity = React.useCallback(() => {
    abortedRef.current = true;
    clearRecordTimer();
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
    releaseMediaStream();
    setIsListening(false);
    setIsTranscribing(false);
    stopTtsPlayback();
  }, [clearRecordTimer, releaseMediaStream, stopTtsPlayback]);

  const closeWidget = React.useCallback(() => {
    stopAudioActivity();
    setIsOpen(false);
  }, [stopAudioActivity]);

  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeWidget();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, closeWidget]);

  const speakWithBrowserFallback = React.useCallback(
    (text: string, targetLang: IndianLanguageCode) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = targetLang === "en" ? "en-IN" : `${targetLang}-IN`;
        utterance.rate = 0.95;

        const voices = window.speechSynthesis.getVoices();
        const matchingVoice =
          voices.find((v) =>
            v.lang.toLowerCase().startsWith(`${targetLang}-in`)
          ) ??
          voices.find((v) =>
            v.lang.toLowerCase().startsWith(targetLang)
          );
        if (matchingVoice) {
          utterance.voice = matchingVoice;
        }

        window.speechSynthesis.speak(utterance);
      } catch {
        // Ignore TTS failure; text response remains visible.
      }
    },
    []
  );

  const speakText = React.useCallback(
    (text: string, targetLang: IndianLanguageCode) => {
      if (!voiceEnabled || typeof window === "undefined") return;
      const trimmed = text.trim();
      if (!trimmed) return;

      stopTtsPlayback();
      const seq = speakSeqRef.current;

      void (async () => {
        try {
          const res = await apiFetch<AssistantTtsResponseData>(
            "/api/assistant/tts",
            {
              method: "POST",
              body: JSON.stringify({
                text: trimmed.slice(0, 1200),
                language: targetLang,
              }),
            }
          );
          if (seq !== speakSeqRef.current) return;

          const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
          ttsAudioRef.current = audio;
          audio.onended = () => {
            if (ttsAudioRef.current === audio) {
              ttsAudioRef.current = null;
            }
          };
          audio.onerror = () => {
            if (ttsAudioRef.current === audio) {
              ttsAudioRef.current = null;
            }
            if (seq === speakSeqRef.current) {
              speakWithBrowserFallback(trimmed, targetLang);
            }
          };
          await audio.play();
        } catch {
          if (seq === speakSeqRef.current) {
            speakWithBrowserFallback(trimmed, targetLang);
          }
        }
      })();
    },
    [speakWithBrowserFallback, stopTtsPlayback, voiceEnabled]
  );

  const sendMessageToAssistant = React.useCallback(
    async (rawText: string, languageOverride?: IndianLanguageCode) => {
      const trimmed = rawText.trim();
      if (!trimmed || isProcessing) return;

      const activeLang = languageOverride ?? language;
      setErrorMessage(null);
      setMicError(null);
      setTextInput("");
      setIsProcessing(true);

      const userEntry: ChatEntry = {
        id: `user-${Date.now()}`,
        role: "user",
        text: trimmed,
        language: activeLang,
      };
      setMessages((prev) => [...prev, userEntry]);

      const historyPayload: AssistantHistoryTurn[] = messages
        .slice(-8)
        .map((m) => ({ role: m.role, text: m.text }));

      try {
        const data = await apiFetch<AssistantTurnResponseData>(
          "/api/assistant/turn",
          {
            method: "POST",
            body: JSON.stringify({
              message: trimmed,
              preferredLanguage: activeLang,
              history: historyPayload,
              draft,
              pendingMissingField,
            }),
          }
        );

        setSpokenLanguage(data.language);
        setDraft(data.draft);
        setPendingMissingField(data.missingFields[0]);
        setNeedsConfirmation(data.needsConfirmation);
        setConfirmationSummary(data.summary);

        const assistantEntry: ChatEntry = {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          text: data.reply,
          language: data.language,
          providerMode: data.providerMode,
          grievanceStatusResult: data.grievanceStatusResult,
        };
        setMessages((prev) => [...prev, assistantEntry]);

        speakText(data.reply, data.language);
      } catch (err) {
        setErrorMessage(
          err instanceof ApiClientError
            ? err.message
            : "Assistant could not process your request. Please try again."
        );
      } finally {
        setIsProcessing(false);
      }
    },
    [draft, isProcessing, language, messages, pendingMissingField, speakText]
  );

  const stopListeningAndTranscribe = React.useCallback(() => {
    clearRecordTimer();
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    setIsListening(false);
    setIsTranscribing(true);
    recorder.stop();
  }, [clearRecordTimer]);

  const startListening = React.useCallback(async () => {
    setMicError(null);
    abortedRef.current = false;

    if (
      typeof window === "undefined" ||
      typeof MediaRecorder === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setMicError(
        language === "hi"
          ? "इस ब्राउज़र में वॉइस रिकॉर्डिंग उपलब्ध नहीं है। कृपया नीचे टाइप करें।"
          : "Voice recording is unavailable in this browser. You can type below."
      );
      return;
    }

    stopTtsPlayback();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (abortedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      const chosenMime = pickRecorderMimeType();
      const recorder = new MediaRecorder(stream, { mimeType: chosenMime });
      mediaRecorderRef.current = recorder;
      recordingStartedAtRef.current = Date.now();

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        clearRecordTimer();
        releaseMediaStream();
        mediaRecorderRef.current = null;
        audioChunksRef.current = [];
        setIsListening(false);
        setIsTranscribing(false);
        if (!abortedRef.current) {
          setMicError(
            language === "hi"
              ? "ऑडियो रिकॉर्ड करने में समस्या आई। कृपया नीचे टाइप करें।"
              : "Could not record audio. Please try again or type below."
          );
        }
      };

      recorder.onstop = () => {
        clearRecordTimer();
        const elapsedMs = Date.now() - recordingStartedAtRef.current;
        const chunks = audioChunksRef.current;
        const actualMime = recorder.mimeType || chosenMime;
        audioChunksRef.current = [];
        mediaRecorderRef.current = null;
        releaseMediaStream();
        setIsListening(false);

        if (abortedRef.current) {
          setIsTranscribing(false);
          return;
        }

        const blob = new Blob(chunks, { type: actualMime });
        if (elapsedMs < 350 || blob.size < 512) {
          setIsTranscribing(false);
          setMicError(
            language === "hi"
              ? "आवाज़ बहुत छोटी थी। माइक दबाएँ, बोलें, फिर स्टॉप दबाएँ।"
              : "Recording was too short. Tap mic, speak clearly, then tap stop."
          );
          return;
        }

        setIsTranscribing(true);
        void (async () => {
          try {
            const audioBase64 = await blobToBase64(blob);
            if (abortedRef.current) return;
            const res = await apiFetch<AssistantTranscribeResponseData>(
              "/api/assistant/transcribe",
              {
                method: "POST",
                body: JSON.stringify({
                  audioBase64,
                  mimeType: normalizeMimeForApi(actualMime),
                  preferredLanguage: language,
                }),
              }
            );
            if (abortedRef.current) return;

            const transcript = res.transcript.trim();
            if (!transcript) {
              setIsTranscribing(false);
              setMicError(
                language === "hi"
                  ? "कोई आवाज़ सुनाई नहीं दी। दोबारा बोलें या टाइप करें।"
                  : "No speech detected. Tap the mic to try again or type below."
              );
              return;
            }

            setSpokenLanguage(res.language);
            setIsTranscribing(false);
            await sendMessageToAssistant(transcript, res.language);
          } catch (err) {
            if (abortedRef.current) return;
            setIsTranscribing(false);
            setMicError(
              err instanceof ApiClientError
                ? err.message
                : language === "hi"
                  ? "आवाज़ समझने में समस्या आई। कृपया नीचे टाइप करें।"
                  : "Could not transcribe audio. Please try again or type below."
            );
          }
        })();
      };

      recorder.start();
      setIsListening(true);
      maxRecordTimerRef.current = window.setTimeout(() => {
        if (
          mediaRecorderRef.current &&
          mediaRecorderRef.current.state === "recording"
        ) {
          stopListeningAndTranscribe();
        }
      }, MAX_RECORDING_MS);
    } catch (err) {
      releaseMediaStream();
      setIsListening(false);
      setIsTranscribing(false);
      const isDenied =
        err instanceof DOMException &&
        (err.name === "NotAllowedError" || err.name === "PermissionDeniedError");
      setMicError(
        isDenied
          ? language === "hi"
            ? "माइक की अनुमति नहीं मिली। कृपया अनुमति दें या नीचे टाइप करें।"
            : "Microphone permission was denied. Allow mic access or type below."
          : language === "hi"
            ? "माइक्रोफ़ोन शुरू नहीं हो सका। कृपया नीचे टाइप करें।"
            : "Could not start the microphone. You can type below."
      );
    }
  }, [
    clearRecordTimer,
    language,
    releaseMediaStream,
    sendMessageToAssistant,
    stopListeningAndTranscribe,
    stopTtsPlayback,
  ]);

  const handleFloatingMicToggle = () => {
    if (isOpen) {
      closeWidget();
      return;
    }
    setIsOpen(true);
    setErrorMessage(null);
    if (!isProcessing && !isTranscribing) {
      void startListening();
    }
  };

  const handleInlineMicToggle = () => {
    if (isListening) {
      stopListeningAndTranscribe();
      return;
    }
    if (!isProcessing && !isTranscribing) {
      void startListening();
    }
  };

  const handleConfirmGrievance = async () => {
    if (
      !draft.title ||
      !draft.description ||
      !draft.category ||
      isConfirming
    ) {
      return;
    }

    setErrorMessage(null);
    setIsConfirming(true);
    try {
      const data = await apiFetch<AssistantConfirmResponseData>(
        "/api/assistant/confirm",
        {
          method: "POST",
          body: JSON.stringify({
            draft: {
              title: draft.title,
              description: draft.description,
              category: draft.category,
              priority: draft.priority ?? "medium",
              location: draft.location ?? "",
            },
            language,
          }),
        }
      );

      setNeedsConfirmation(false);
      setConfirmationSummary(null);
      setDraft({});
      setPendingMissingField(undefined);

      setMessages((prev) => [
        ...prev,
        {
          id: `confirm-${Date.now()}`,
          role: "assistant",
          text: data.reply,
          language: data.language,
          grievanceStatusResult: data.grievance,
        },
      ]);

      window.dispatchEvent(
        new CustomEvent<Grievance>(ASSISTANT_GRIEVANCE_CREATED_EVENT, {
          detail: data.grievance,
        })
      );
      speakText(data.reply, data.language);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : "Failed to register grievance after confirmation."
      );
    } finally {
      setIsConfirming(false);
    }
  };

  const handleCancelDraft = () => {
    setNeedsConfirmation(false);
    setConfirmationSummary(null);
    setDraft({});
    setPendingMissingField(undefined);
    setMessages((prev) => [
      ...prev,
      {
        id: `cancel-${Date.now()}`,
        role: "assistant",
        language,
        text:
          language === "hi"
            ? "ठीक है, मैंने यह ड्राफ्ट रद्द कर दिया है।"
            : "Okay, I cancelled that draft without submitting it.",
      },
    ]);
  };

  const handleResetConversation = () => {
    stopAudioActivity();
    setSpokenLanguage(null);
    setDraft({});
    setPendingMissingField(undefined);
    setNeedsConfirmation(false);
    setConfirmationSummary(null);
    setMicError(null);
    setErrorMessage(null);
    setMessages([
      {
        id: `reset-${Date.now()}`,
        role: "assistant",
        language,
        text:
          language === "hi"
            ? "नई बातचीत शुरू हो गई है। बताइए, मैं आपकी क्या मदद कर सकता हूँ?"
            : "Started a fresh conversation. How can I help you?",
      },
    ]);
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3 print:hidden">
      {/* Floating Mini Chat Popup */}
      {isOpen ? (
        <div
          role="dialog"
          aria-label="AI Voice Assistant"
          className="flex max-h-[75vh] w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl sm:w-[390px]"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-border bg-primary px-4 py-3 text-primary-foreground">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0" />
              <div className="leading-tight">
                <p className="text-sm font-semibold">
                  {language === "hi" ? "AI वॉइस सहायक" : "AI Voice Assistant"}
                </p>
                <p className="text-[11px] opacity-85">
                  {isListening
                    ? language === "hi"
                      ? "सुन रहा हूँ..."
                      : "Listening..."
                    : isTranscribing
                      ? language === "hi"
                        ? "आवाज़ समझ रहा हूँ..."
                        : "Transcribing..."
                      : isProcessing
                        ? language === "hi"
                          ? "सोच रहा हूँ..."
                          : "Thinking..."
                        : language === "hi"
                          ? "हिन्दी / English"
                          : "English / हिन्दी"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                data-no-translate="true"
                onClick={openPicker}
                aria-label="Choose app language"
                title="Choose Language (23 Indian Languages)"
                className="rounded-md px-2 py-1 text-[11px] font-semibold hover:bg-primary-foreground/15 cursor-pointer"
              >
                {langMeta.nativeName}
              </button>
              {ttsSupported ? (
                <button
                  type="button"
                  onClick={() => {
                    if (voiceEnabled) {
                      stopTtsPlayback();
                    }
                    setVoiceEnabled((v) => !v);
                  }}
                  aria-label={voiceEnabled ? "Mute voice replies" : "Enable voice replies"}
                  title={voiceEnabled ? "Voice On" : "Muted"}
                  className="rounded-md p-1.5 hover:bg-primary-foreground/15 cursor-pointer"
                >
                  {voiceEnabled ? (
                    <Volume2 className="h-4 w-4" />
                  ) : (
                    <VolumeX className="h-4 w-4" />
                  )}
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleResetConversation}
                aria-label="Start new chat"
                title="New Chat"
                className="rounded-md p-1.5 hover:bg-primary-foreground/15 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={closeWidget}
                aria-label="Close voice assistant"
                title="Close"
                className="rounded-md p-1.5 hover:bg-primary-foreground/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages Area */}
          <div
            className="flex-1 space-y-2.5 overflow-y-auto bg-background p-3"
            aria-live="polite"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-card text-foreground"
                  }`}
                >
                  <p
                    data-no-translate={msg.id === "welcome-msg" ? undefined : "true"}
                    className="whitespace-pre-wrap"
                  >
                    {msg.text}
                  </p>

                  {msg.grievanceStatusResult ? (
                    <div className="mt-2 rounded-lg border border-border bg-secondary/40 p-2.5 text-xs text-foreground">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-mono font-semibold">
                          {msg.grievanceStatusResult.trackingId}
                        </span>
                        <GrievanceStatusBadge
                          status={msg.grievanceStatusResult.status}
                        />
                      </div>
                      <p className="mt-1 font-medium">
                        {msg.grievanceStatusResult.title}
                      </p>
                    </div>
                  ) : null}

                  {msg.role === "assistant" && ttsSupported ? (
                    <button
                      type="button"
                      onClick={() => speakText(msg.text, msg.language)}
                      className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                    >
                      <Volume2 className="h-3 w-3" />
                      {msg.language === "hi" ? "सुनें" : "Listen"}
                    </button>
                  ) : null}
                </div>
              </div>
            ))}

            {/* Quick prompts when conversation is just starting */}
            {messages.length === 1 && !needsConfirmation ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_PROMPTS[language === "hi" ? "hi" : "en"].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isProcessing}
                    onClick={() => void sendMessageToAssistant(prompt)}
                    className="rounded-full border border-border bg-card px-3 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-secondary cursor-pointer disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            ) : null}

            {/* Listening / Transcribing indicator */}
            {isListening || isTranscribing ? (
              <div className="rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-primary">
                  {isTranscribing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {language === "hi"
                        ? "आपकी आवाज़ समझ रहा हूँ..."
                        : "Transcribing with AI..."}
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5 animate-pulse" />
                      {language === "hi"
                        ? "सुन रहा हूँ... बोलकर स्टॉप दबाएँ"
                        : "Listening... tap stop when done"}
                    </>
                  )}
                </div>
              </div>
            ) : null}

            {/* Confirmation card inside mini chat */}
            {needsConfirmation ? (
              <div className="space-y-2.5 rounded-xl border-2 border-primary bg-primary/5 p-3 text-xs">
                <p className="font-semibold text-foreground">
                  {language === "hi"
                    ? "शिकायत दर्ज करने की पुष्टि करें"
                    : "Confirm Grievance Before Submitting"}
                </p>
                {confirmationSummary ? (
                  <p className="text-muted-foreground">{confirmationSummary}</p>
                ) : null}
                <div className="space-y-1 rounded-lg border border-border bg-card p-2.5">
                  <p>
                    <span className="font-semibold">Title:</span> {draft.title}
                  </p>
                  <p>
                    <span className="font-semibold">Category:</span>{" "}
                    {draft.category
                      ? GRIEVANCE_CATEGORY_LABELS[draft.category]
                      : "-"}
                  </p>
                  <p>
                    <span className="font-semibold">Priority:</span>{" "}
                    {draft.priority
                      ? GRIEVANCE_PRIORITY_LABELS[draft.priority]
                      : "Medium"}
                  </p>
                  <p>
                    <span className="font-semibold">Location:</span>{" "}
                    {draft.location || "Not specified"}
                  </p>
                  <p>
                    <span className="font-semibold">Details:</span>{" "}
                    {draft.description}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={isConfirming}
                    onClick={() => void handleConfirmGrievance()}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {isConfirming
                      ? language === "hi"
                        ? "दर्ज हो रहा है..."
                        : "Submitting..."
                      : language === "hi"
                        ? "पुष्टि करें"
                        : "Confirm"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isConfirming}
                    onClick={handleCancelDraft}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    {language === "hi" ? "रद्द करें" : "Cancel"}
                  </Button>
                </div>
              </div>
            ) : null}

            {micError ? (
              <Alert variant="destructive" className="py-2">
                <AlertDescription className="text-xs">
                  {micError}
                </AlertDescription>
              </Alert>
            ) : null}

            {errorMessage ? (
              <Alert variant="destructive" className="py-2">
                <AlertDescription className="text-xs">
                  {errorMessage}
                </AlertDescription>
              </Alert>
            ) : null}

            <div ref={chatEndRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessageToAssistant(textInput);
            }}
            className="flex items-center gap-2 border-t border-border bg-card p-2.5"
          >
            <Button
              type="button"
              size="sm"
              variant={isListening ? "destructive" : "outline"}
              onClick={handleInlineMicToggle}
              disabled={isProcessing || isTranscribing || !recorderSupported}
              aria-label={isListening ? "Stop and send" : "Start listening"}
              title={isListening ? "Stop & Send" : "Tap to Speak"}
              className="h-10 w-10 shrink-0 rounded-full p-0"
            >
              {isTranscribing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isListening ? (
                <Square className="h-4 w-4 fill-current" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </Button>
            <Input
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={
                language === "hi"
                  ? "यहाँ लिखें या बोलें..."
                  : "Type or tap mic to speak..."
              }
              aria-label="Assistant message input"
              className="h-10 text-sm"
              disabled={isProcessing}
            />
            <Button
              type="submit"
              size="sm"
              disabled={isProcessing || !textInput.trim()}
              aria-label="Send message"
              className="h-10 w-10 shrink-0 rounded-full p-0"
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>

          {!recorderSupported ? (
            <div className="border-t border-border bg-secondary/40 px-3 py-1.5 text-center text-[11px] text-muted-foreground">
              {language === "hi"
                ? "इस ब्राउज़र में माइक उपलब्ध नहीं है — टाइप करके उपयोग करें।"
                : "Mic unsupported in this browser — type to chat."}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Always-visible Floating Mic Toggle Button */}
      <button
        type="button"
        onClick={handleFloatingMicToggle}
        aria-label={
          isOpen
            ? "Close voice assistant"
            : "Open voice assistant and start listening"
        }
        aria-expanded={isOpen}
        title={
          isOpen
            ? language === "hi"
              ? "सहायक बंद करें"
              : "Close Voice Assistant"
            : language === "hi"
              ? "बोलने के लिए दबाएँ"
              : "Tap to Speak"
        }
        className={`relative flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 cursor-pointer ${
          isListening
            ? "bg-destructive text-destructive-foreground"
            : "bg-primary text-primary-foreground hover:bg-primary/90"
        }`}
      >
        {isListening ? (
          <span
            aria-hidden="true"
            className="absolute inset-0 animate-ping rounded-full bg-destructive/40"
          />
        ) : null}
        {isOpen && isListening ? (
          <Square className="relative h-5 w-5 fill-current" />
        ) : (
          <Mic className="relative h-6 w-6" />
        )}
      </button>
    </div>
  );
}
