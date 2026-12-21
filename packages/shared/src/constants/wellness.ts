export const WELLNESS_MOODS = ["good", "okay", "unwell"] as const;

export const WELLNESS_MOOD_LABELS: Record<
  (typeof WELLNESS_MOODS)[number],
  string
> = {
  good: "Feeling Good",
  okay: "Doing Okay",
  unwell: "Not Feeling Well",
};

export const MEDICINES_TAKEN_OPTIONS = [
  "yes",
  "no",
  "not_applicable",
] as const;

export const MEDICINES_TAKEN_LABELS: Record<
  (typeof MEDICINES_TAKEN_OPTIONS)[number],
  string
> = {
  yes: "Yes, taken",
  no: "No, missed / not yet",
  not_applicable: "Not applicable",
};

export const WELLNESS_STATES = [
  "well",
  "attention_needed",
  "follow_up_requested",
] as const;

export const WELLNESS_STATE_LABELS: Record<
  (typeof WELLNESS_STATES)[number],
  string
> = {
  well: "Doing Well",
  attention_needed: "Needs Attention",
  follow_up_requested: "Follow-Up Requested",
};

export const WELLNESS_ESCALATION_REASONS = [
  "missed_checkin",
  "repeated_missed_checkins",
  "assistance_requested",
] as const;

export const WELLNESS_ESCALATION_REASON_LABELS: Record<
  (typeof WELLNESS_ESCALATION_REASONS)[number],
  string
> = {
  missed_checkin: "Missed Check-In",
  repeated_missed_checkins: "Repeated Missed Check-Ins",
  assistance_requested: "Follow-Up / Assistance Requested",
};

export const WELLNESS_ESCALATION_STATUSES = [
  "open",
  "acknowledged",
  "assigned",
  "in_progress",
  "resolved",
] as const;

export const WELLNESS_ESCALATION_STATUS_LABELS: Record<
  (typeof WELLNESS_ESCALATION_STATUSES)[number],
  string
> = {
  open: "Open Alert",
  acknowledged: "Acknowledged",
  assigned: "Assigned for Follow-Up",
  in_progress: "Follow-Up In Progress",
  resolved: "Resolved",
};

export const WELLNESS_SOCKET_EVENTS = {
  ESCALATION_CREATED: "wellness:escalation_created",
  ESCALATION_UPDATED: "wellness:escalation_updated",
  NOTIFICATION: "wellness:notification",
} as const;
