export const SERVICE_TYPES = [
  "healthcare_assistance",
  "medicine_delivery",
  "home_assistance",
  "grocery_assistance",
  "transportation_assistance",
  "hospital_visits",
  "companionship",
  "general_support",
] as const;

export const SERVICE_TYPE_LABELS: Record<
  (typeof SERVICE_TYPES)[number],
  string
> = {
  healthcare_assistance: "Healthcare Assistance",
  medicine_delivery: "Medicine Delivery",
  home_assistance: "Household Assistance",
  grocery_assistance: "Grocery Assistance",
  transportation_assistance: "Transportation Assistance",
  hospital_visits: "Hospital Visits",
  companionship: "Companionship",
  general_support: "Other Approved Community Support",
};

export const SERVICE_STATUSES = [
  "requested",
  "assigned",
  "accepted",
  "in_progress",
  "completed",
  "cancelled",
] as const;

export const SERVICE_STATUS_LABELS: Record<
  (typeof SERVICE_STATUSES)[number],
  string
> = {
  requested: "Requested",
  assigned: "Assigned",
  accepted: "Accepted",
  in_progress: "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const VOLUNTEER_APPROVAL_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "suspended",
] as const;

export const VOLUNTEER_APPROVAL_LABELS: Record<
  (typeof VOLUNTEER_APPROVAL_STATUSES)[number],
  string
> = {
  pending: "Pending Approval",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
};

export const VOLUNTEER_AVAILABILITY_STATUSES = [
  "available",
  "busy",
  "unavailable",
] as const;

export const VOLUNTEER_AVAILABILITY_LABELS: Record<
  (typeof VOLUNTEER_AVAILABILITY_STATUSES)[number],
  string
> = {
  available: "Available",
  busy: "Busy",
  unavailable: "Unavailable",
};

export const SAFETY_REPORT_CATEGORIES = [
  "physical_abuse",
  "emotional_abuse",
  "neglect_abandonment",
  "financial_fraud",
  "suspicious_activity",
] as const;

export const SAFETY_REPORT_CATEGORY_LABELS: Record<
  (typeof SAFETY_REPORT_CATEGORIES)[number],
  string
> = {
  physical_abuse: "Physical Abuse",
  emotional_abuse: "Emotional Abuse",
  neglect_abandonment: "Neglect or Abandonment",
  financial_fraud: "Financial Fraud",
  suspicious_activity: "Suspicious Activity",
};

export const SAFETY_REPORT_STATUSES = [
  "submitted",
  "under_investigation",
  "action_taken",
  "resolved",
  "closed",
] as const;

export const SAFETY_REPORT_STATUS_LABELS: Record<
  (typeof SAFETY_REPORT_STATUSES)[number],
  string
> = {
  submitted: "Submitted",
  under_investigation: "Under Investigation",
  action_taken: "Action Taken",
  resolved: "Resolved",
  closed: "Closed",
};

export const COMMUNITY_SOCKET_EVENTS = {
  SERVICE_CREATED: "service:created",
  SERVICE_ASSIGNED: "service:assigned",
  SERVICE_UPDATED: "service:updated",
  VOLUNTEER_APPROVAL_UPDATED: "volunteer:approval_updated",
  SAFETY_REPORT_CREATED: "safety_report:created",
  SAFETY_REPORT_UPDATED: "safety_report:updated",
  COMMUNITY_NOTIFICATION: "community:notification",
} as const;
