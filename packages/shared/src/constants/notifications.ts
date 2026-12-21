export const NOTIFICATION_CATEGORIES = [
  "emergency",
  "wellness",
  "grievance",
  "service",
  "volunteer",
  "safety_report",
  "identity",
  "welfare",
  "healthcare",
] as const;

export const NOTIFICATION_SOCKET_EVENTS = {
  NEW: "notification:new",
  READ_UPDATED: "notification:read_updated",
} as const;

export const ADMIN_DATE_RANGES = [
  "all",
  "today",
  "7d",
  "30d",
  "custom",
] as const;
