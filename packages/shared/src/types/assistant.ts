import {
  ASSISTANT_INTENTS,
  ASSISTANT_MISSING_FIELDS,
  ASSISTANT_MODES,
  type IndianLanguageCode,
} from "../constants/assistant.js";
import type {
  Grievance,
  GrievanceCategory,
  GrievancePriority,
} from "./grievance.js";

export type AssistantIntent = (typeof ASSISTANT_INTENTS)[number];
export type AssistantProviderMode = (typeof ASSISTANT_MODES)[number];
export type AssistantMissingField = (typeof ASSISTANT_MISSING_FIELDS)[number];

export interface AssistantGrievanceDraft {
  title?: string;
  description?: string;
  category?: GrievanceCategory;
  priority?: GrievancePriority;
  location?: string;
}

export interface AssistantHistoryTurn {
  role: "user" | "assistant";
  text: string;
}

export interface AssistantTurnResponseData {
  reply: string;
  language: IndianLanguageCode;
  intent: AssistantIntent;
  providerMode: AssistantProviderMode;
  draft: AssistantGrievanceDraft;
  missingFields: AssistantMissingField[];
  needsConfirmation: boolean;
  summary: string | null;
  grievanceStatusResult: Grievance | null;
}

export interface AssistantConfirmResponseData {
  grievance: Grievance;
  reply: string;
  language: IndianLanguageCode;
}
