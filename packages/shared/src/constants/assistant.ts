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
