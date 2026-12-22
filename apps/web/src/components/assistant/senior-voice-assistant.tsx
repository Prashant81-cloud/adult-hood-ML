"use client";

import * as React from "react";
import {
  CheckCircle2,
  Languages,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import {
  GRIEVANCE_CATEGORY_LABELS,
  GRIEVANCE_PRIORITY_LABELS,
  type AssistantConfirmResponseData,
  type AssistantGrievanceDraft,
  type AssistantHistoryTurn,
  type AssistantMissingField,
  type AssistantTurnResponseData,
  type Grievance,
  type IndianLanguageCode,
} from "@adulthood/shared";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useAuth } from "@/components/auth/auth-provider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { GrievanceStatusBadge } from "@/components/grievances/grievance-badges";

interface SpeechRecognitionResultAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionResultAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  language: IndianLanguageCode;
  providerMode?: "llm" | "fallback";
  grievanceStatusResult?: Grievance | null;
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

const subscribeNoop = () => () => {};

const QUICK_PROMPTS: Record<"en" | "hi", string[]> = {
  en: [
    "What assistance can you help me with?",
    "I need medicine delivery in Sector 14",
    "Check my latest grievance status",
  ],
  hi: [
    "आप किस प्रकार की सहायता कर सकते हैं?",
    "मुझे सेक्टर 14 में दवाई डिलीवरी चाहिए",
    "मेरी शिकायत की स्थिति बताओ",
  ],
};

export function SeniorVoiceAssistant({
  onGrievanceCreated,
  onSelectGrievance,
}: {
  onGrievanceCreated?: (grievance: Grievance) => void;
  onSelectGrievance?: (grievance: Grievance) => void;
}) {
  const { user } = useAuth();
  const [language, setLanguage] = React.useState<IndianLanguageCode>(
    user?.preferredLanguage ?? "en"
  );
  const speechSupported = React.useSyncExternalStore(
    subscribeNoop,
    () => Boolean(getSpeechRecognitionCtor()),
    () => false
  );
  const ttsSupported = React.useSyncExternalStore(
    subscribeNoop,
    () => typeof window !== "undefined" && "speechSynthesis" in window,
    () => false
  );
  const [voiceEnabled, setVoiceEnabled] = React.useState(true);
  const [isListening, setIsListening] = React.useState(false);
  const [interimTranscript, setInterimTranscript] = React.useState("");
  const [micError, setMicError] = React.useState<string | null>(null);

  const [textInput, setTextInput] = React.useState("");
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [isConfirming, setIsConfirming] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [messages, setMessages] = React.useState<ChatEntry[]>([
    {
      id: "welcome-msg",
      role: "assistant",
      language: user?.preferredLanguage ?? "en",
      text:
        user?.preferredLanguage === "hi"
          ? "नमस्ते! मैं आपका adultHOOD वॉइस सहायक हूँ। आप बोलकर या लिखकर शिकायत दर्ज कर सकते हैं या अपनी शिकायत की स्थिति पूछ सकते हैं।"
          : "Hello! I am your adultHOOD Voice Assistant. Speak or type to register a grievance, check tracking status, or learn about available support.",
    },
  ]);

  const [draft, setDraft] = React.useState<AssistantGrievanceDraft>({});
  const [pendingMissingField, setPendingMissingField] = React.useState<
    AssistantMissingField | undefined
  >(undefined);
  const [needsConfirmation, setNeedsConfirmation] = React.useState(false);
  const [confirmationSummary, setConfirmationSummary] = React.useState<
    string | null
  >(null);

  const recognitionRef = React.useRef<SpeechRecognitionInstance | null>(null);
  const chatEndRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, needsConfirmation]);

  React.useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakText = React.useCallback(
    (text: string, targetLang: IndianLanguageCode) => {
      if (!voiceEnabled || typeof window === "undefined") return;
      if (!("speechSynthesis" in window)) return;

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = targetLang === "hi" ? "hi-IN" : "en-IN";
        utterance.rate = 0.95;

        const voices = window.speechSynthesis.getVoices();
        const matchingVoice =
          voices.find((v) =>
            v.lang.toLowerCase().startsWith(targetLang === "hi" ? "hi" : "en-in")
          ) ??
          voices.find((v) =>
            v.lang.toLowerCase().startsWith(targetLang === "hi" ? "hi" : "en")
          );
        if (matchingVoice) {
          utterance.voice = matchingVoice;
        }

        window.speechSynthesis.speak(utterance);
      } catch {
        // Ignore TTS failure; text response remains visible.
      }
    },
    [voiceEnabled]
  );

  const sendMessageToAssistant = React.useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isProcessing) return;

      setErrorMessage(null);
      setMicError(null);
      setTextInput("");
      setInterimTranscript("");
      setIsProcessing(true);

      const userEntry: ChatEntry = {
        id: `user-${Date.now()}`,
        role: "user",
        text: trimmed,
        language,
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
              preferredLanguage: language,
              history: historyPayload,
              draft,
              pendingMissingField,
            }),
          }
        );

        setLanguage(data.language);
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

        if (data.grievanceStatusResult && onSelectGrievance) {
          onSelectGrievance(data.grievanceStatusResult);
        }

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
    [
      draft,
      isProcessing,
      language,
      messages,
      onSelectGrievance,
      pendingMissingField,
      speakText,
    ]
  );

  const handleToggleListening = () => {
    setMicError(null);

    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }

    const RecognitionCtor = getSpeechRecognitionCtor();
    if (!RecognitionCtor) {
      setMicError(
        language === "hi"
          ? "इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है। कृपया नीचे टेक्स्ट बॉक्स में टाइप करें।"
          : "Voice recognition is not supported in this browser. Please use the text input below."
      );
      return;
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    const recognition = new RecognitionCtor();
    recognition.lang = language === "hi" ? "hi-IN" : "en-IN";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let finalText = "";

    recognition.onstart = () => {
      setIsListening(true);
      setInterimTranscript("");
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript ?? "";
        if (result.isFinal) {
          finalText += `${transcript} `;
        } else {
          interim += transcript;
        }
      }
      setInterimTranscript((finalText + interim).trim());
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      setIsListening(false);
      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed"
      ) {
        setMicError(
          language === "hi"
            ? "माइक्रोफ़ोन की अनुमति नहीं मिली। कृपया ब्राउज़र में माइक की अनुमति दें या नीचे टाइप करें।"
            : "Microphone permission was denied. Please allow microphone access or type your request below."
        );
      } else if (event.error === "no-speech") {
        setMicError(
          language === "hi"
            ? "कोई आवाज़ सुनाई नहीं दी। कृपया दोबारा बोलें या नीचे टाइप करें।"
            : "No speech was detected. Please try speaking again or type below."
        );
      } else if (event.error === "audio-capture") {
        setMicError(
          language === "hi"
            ? "माइक्रोफ़ोन उपलब्ध नहीं है। कृपया नीचे टाइप करें।"
            : "No microphone was found. Please use the text input below."
        );
      } else {
        setMicError(
          language === "hi"
            ? "वॉइस पहचान में समस्या आई। कृपया नीचे टाइप करें।"
            : "Speech recognition encountered an issue. Please type your message below."
        );
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      const captured = finalText.trim();
      if (captured.length > 0) {
        void sendMessageToAssistant(captured);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setMicError(
        language === "hi"
          ? "माइक्रोफ़ोन शुरू नहीं हो सका। कृपया नीचे टाइप करें।"
          : "Could not start the microphone. Please type your request below."
      );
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

      const confirmEntry: ChatEntry = {
        id: `confirm-${Date.now()}`,
        role: "assistant",
        text: data.reply,
        language: data.language,
        grievanceStatusResult: data.grievance,
      };
      setMessages((prev) => [...prev, confirmEntry]);

      onGrievanceCreated?.(data.grievance);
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
            ? "ठीक है, मैंने यह ड्राफ्ट रद्द कर दिया है। जब चाहें, आप नई जानकारी बोलकर या लिखकर बता सकते हैं।"
            : "Okay, I have cancelled that draft without submitting it. Tell me whenever you want to start over or change any detail.",
      },
    ]);
  };

  const handleResetConversation = () => {
    recognitionRef.current?.abort();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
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
            : "Started a fresh conversation. How can I assist you today?",
      },
    ]);
  };

  return (
    <Card className="border-primary/25 shadow-sm">
      <CardHeader className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-6 w-6 text-primary" />
            <div>
              <CardTitle className="text-2xl">
                {language === "hi"
                  ? "AI वॉइस सहायक (Voice Assistant)"
                  : "AI Voice Assistant"}
              </CardTitle>
              <CardDescription className="text-base">
                {language === "hi"
                  ? "हिन्दी या अंग्रेज़ी में बोलें या लिखें — शिकायत दर्ज करें और स्थिति जानें"
                  : "Speak or type in English or Hindi to file a grievance or check status"}
              </CardDescription>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-lg border border-border bg-secondary p-1"
              role="group"
              aria-label="Assistant language"
            >
              <button
                type="button"
                onClick={() => setLanguage("en")}
                className={`flex items-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  language === "en"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Languages className="h-4 w-4" />
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage("hi")}
                className={`flex items-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  language === "hi"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                हिन्दी
              </button>
            </div>

            {ttsSupported ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (voiceEnabled && typeof window !== "undefined") {
                    window.speechSynthesis.cancel();
                  }
                  setVoiceEnabled((v) => !v);
                }}
              >
                {voiceEnabled ? (
                  <>
                    <Volume2 className="h-4 w-4" />
                    Voice On
                  </>
                ) : (
                  <>
                    <VolumeX className="h-4 w-4" />
                    Muted
                  </>
                )}
              </Button>
            ) : null}

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetConversation}
            >
              <RotateCcw className="h-4 w-4" />
              New Chat
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Large Accessible Voice Controls */}
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-secondary/40 p-5 text-center">
          <Button
            type="button"
            size="lg"
            variant={isListening ? "destructive" : "default"}
            onClick={handleToggleListening}
            disabled={isProcessing || !speechSupported}
            className="h-16 min-w-[240px] rounded-full px-8 text-lg font-semibold shadow-sm"
          >
            {isListening ? (
              <>
                <MicOff className="h-6 w-6 animate-pulse" />
                {language === "hi" ? "सुनना बंद करें" : "Stop Listening"}
              </>
            ) : (
              <>
                <Mic className="h-6 w-6" />
                {language === "hi" ? "बोलने के लिए दबाएँ" : "Tap to Speak"}
              </>
            )}
          </Button>

          {!speechSupported ? (
            <p className="text-sm text-muted-foreground">
              {language === "hi"
                ? "इस ब्राउज़र में माइक सपोर्ट नहीं है — आप नीचे लिखकर बात कर सकते हैं।"
                : "Microphone speech recognition is unavailable in this browser — please use the text box below."}
            </p>
          ) : isListening ? (
            <p className="text-sm font-medium text-primary">
              {language === "hi"
                ? "सुन रहा हूँ... स्पष्ट बोलें"
                : "Listening... Please speak clearly"}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {language === "hi"
                ? "या नीचे दिए बॉक्स में टाइप करें"
                : "Or type your message in the box below"}
            </p>
          )}

          {interimTranscript ? (
            <div className="w-full max-w-2xl rounded-xl border border-primary/30 bg-card px-4 py-3 text-left text-base">
              <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                Live Transcription
              </span>
              <p className="mt-1 text-foreground">{interimTranscript}</p>
            </div>
          ) : null}

          {micError ? (
            <Alert variant="destructive" className="max-w-2xl text-left">
              <AlertDescription>{micError}</AlertDescription>
            </Alert>
          ) : null}
        </div>

        {/* Conversation History */}
        <div
          className="max-h-[340px] space-y-3 overflow-y-auto rounded-xl border border-border bg-background p-4"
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
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-base leading-relaxed ${
                  msg.role === "user"
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-card text-foreground"
                }`}
              >
                <div className="mb-1 flex items-center gap-2 text-xs opacity-80">
                  <span className="font-semibold">
                    {msg.role === "user"
                      ? language === "hi"
                        ? "आप"
                        : "You"
                      : "adultHOOD Assistant"}
                  </span>
                  <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                    {msg.language.toUpperCase()}
                  </Badge>
                  {msg.providerMode ? (
                    <Badge
                      variant="secondary"
                      className="px-1.5 py-0 text-[10px]"
                    >
                      {msg.providerMode === "llm" ? "AI" : "Demo Fallback"}
                    </Badge>
                  ) : null}
                </div>
                <p className="whitespace-pre-wrap">{msg.text}</p>

                {msg.grievanceStatusResult ? (
                  <div className="mt-3 rounded-lg border border-border bg-secondary/40 p-3 text-sm text-foreground">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold">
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
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => speakText(msg.text, msg.language)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      {msg.language === "hi" ? "सुनें" : "Listen"}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>

        {/* Confirmation Screen before Grievance Registration */}
        {needsConfirmation ? (
          <Card className="border-2 border-primary bg-primary/5">
            <CardHeader className="pb-3">
              <CardTitle className="text-xl">
                {language === "hi"
                  ? "शिकायत दर्ज करने की पुष्टि करें"
                  : "Confirm Grievance Before Submitting"}
              </CardTitle>
              <CardDescription className="text-sm text-foreground/80">
                {confirmationSummary ??
                  (language === "hi"
                    ? "कृपया नीचे दी गई जानकारी जाँचें। आपकी पुष्टि के बिना शिकायत दर्ज नहीं की जाएगी।"
                    : "Please review your details below. Nothing will be submitted until you confirm.")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="grid gap-3 rounded-lg border border-border bg-card p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Title</dt>
                  <dd className="mt-0.5 font-medium">{draft.title}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Category</dt>
                  <dd className="mt-0.5 font-medium">
                    {draft.category
                      ? GRIEVANCE_CATEGORY_LABELS[draft.category]
                      : "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Priority</dt>
                  <dd className="mt-0.5 font-medium">
                    {draft.priority
                      ? GRIEVANCE_PRIORITY_LABELS[draft.priority]
                      : "Medium"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Location</dt>
                  <dd className="mt-0.5 font-medium">
                    {draft.location || "Not specified"}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Description</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap font-medium">
                    {draft.description}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  size="lg"
                  disabled={isConfirming}
                  onClick={() => void handleConfirmGrievance()}
                >
                  <CheckCircle2 className="h-5 w-5" />
                  {isConfirming
                    ? language === "hi"
                      ? "दर्ज किया जा रहा है..."
                      : "Submitting..."
                    : language === "hi"
                      ? "पुष्टि करें और शिकायत दर्ज करें"
                      : "Confirm & Submit Grievance"}
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  disabled={isConfirming}
                  onClick={handleCancelDraft}
                >
                  <XCircle className="h-5 w-5" />
                  {language === "hi" ? "रद्द करें" : "Cancel"}
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {errorMessage ? (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : null}

        {/* Text Input Fallback */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessageToAssistant(textInput);
          }}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <Input
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder={
              language === "hi"
                ? "यहाँ अपना संदेश लिखें..."
                : "Type your message or question here..."
            }
            aria-label="Assistant message input"
            disabled={isProcessing}
            className="h-12 text-base"
          />
          <Button
            type="submit"
            size="lg"
            disabled={isProcessing || textInput.trim().length === 0}
            className="h-12 px-6"
          >
            <Send className="h-5 w-5" />
            {isProcessing
              ? language === "hi"
                ? "भेज रहा हूँ..."
                : "Sending..."
              : language === "hi"
                ? "भेजें"
                : "Send"}
          </Button>
        </form>

        {/* Quick Prompts */}
        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPTS[language === "hi" ? "hi" : "en"].map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isProcessing}
              onClick={() => void sendMessageToAssistant(prompt)}
              className="rounded-full border border-border bg-secondary/60 px-3.5 py-1.5 text-sm text-foreground transition-colors hover:bg-secondary cursor-pointer disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
