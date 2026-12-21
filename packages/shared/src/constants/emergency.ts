export const EMERGENCY_STATUSES = [
  "triggered",
  "acknowledged",
  "assigned",
  "accepted",
  "responding",
  "assistance_provided",
  "resolved",
  "cancelled",
] as const;

export const EMERGENCY_STATUS_LABELS: Record<
  (typeof EMERGENCY_STATUSES)[number],
  string
> = {
  triggered: "Triggered",
  acknowledged: "Acknowledged",
  assigned: "Assigned",
  accepted: "Accepted",
  responding: "Responding",
  assistance_provided: "Assistance Provided",
  resolved: "Resolved",
  cancelled: "Cancelled",
};

export const EMERGENCY_ACTIVE_STATUSES = [
  "triggered",
  "acknowledged",
  "assigned",
  "accepted",
  "responding",
  "assistance_provided",
] as const;

export const EMERGENCY_TYPES = [
  "medical_assistance",
  "fall_injury",
  "safety_concern",
  "utility_hazard",
  "urgent_help",
] as const;

export const EMERGENCY_TYPE_LABELS: Record<
  (typeof EMERGENCY_TYPES)[number],
  string
> = {
  medical_assistance: "Medical Assistance",
  fall_injury: "Fall or Mobility Injury",
  safety_concern: "Home Safety Concern",
  utility_hazard: "Urgent Utility Hazard",
  urgent_help: "General Urgent Assistance",
};

export const SOCKET_EVENTS = {
  EMERGENCY_CREATED: "emergency:created",
  EMERGENCY_ASSIGNED: "emergency:assigned",
  EMERGENCY_UPDATED: "emergency:updated",
  EMERGENCY_NOTIFICATION: "emergency:notification",
} as const;
