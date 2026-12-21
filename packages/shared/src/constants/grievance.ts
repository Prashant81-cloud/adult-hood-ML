export const GRIEVANCE_STATUSES = [
  "submitted",
  "under_review",
  "assigned",
  "accepted",
  "in_progress",
  "resolved",
  "closed",
  "rejected",
] as const;

export const GRIEVANCE_STATUS_LABELS: Record<
  (typeof GRIEVANCE_STATUSES)[number],
  string
> = {
  submitted: "Submitted",
  under_review: "Under Review",
  assigned: "Assigned",
  accepted: "Accepted",
  in_progress: "In Progress",
  resolved: "Resolved",
  closed: "Closed",
  rejected: "Rejected",
};

export const GRIEVANCE_CATEGORIES = [
  "healthcare",
  "pension_benefits",
  "housing_safety",
  "utilities",
  "legal_aid",
  "transport",
  "abuse_neglect",
  "other",
] as const;

export const GRIEVANCE_CATEGORY_LABELS: Record<
  (typeof GRIEVANCE_CATEGORIES)[number],
  string
> = {
  healthcare: "Healthcare & Medicine",
  pension_benefits: "Pension & Benefits",
  housing_safety: "Housing & Home Safety",
  utilities: "Water, Electricity & Utilities",
  legal_aid: "Legal Aid & Documentation",
  transport: "Transport & Mobility",
  abuse_neglect: "Elder Abuse or Neglect",
  other: "Other Assistance",
};

export const GRIEVANCE_PRIORITIES = [
  "low",
  "medium",
  "high",
  "urgent",
] as const;

export const GRIEVANCE_PRIORITY_LABELS: Record<
  (typeof GRIEVANCE_PRIORITIES)[number],
  string
> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};
