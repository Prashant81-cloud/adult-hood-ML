class AppConstants {
  AppConstants._();

  static const String accessTokenCookie = 'adulthood_access_token';
  static const String refreshTokenCookie = 'adulthood_refresh_token';

  // Emergency
  static const Map<String, String> emergencyTypeLabels = {
    'medical_assistance': 'Medical Assistance',
    'fall_injury': 'Fall or Mobility Injury',
    'safety_concern': 'Home Safety Concern',
    'utility_hazard': 'Urgent Utility Hazard',
    'urgent_help': 'General Urgent Assistance',
  };

  static const Map<String, String> emergencyStatusLabels = {
    'triggered': 'Triggered',
    'acknowledged': 'Acknowledged',
    'assigned': 'Assigned',
    'accepted': 'Accepted',
    'responding': 'Responding',
    'assistance_provided': 'Assistance Provided',
    'resolved': 'Resolved',
    'cancelled': 'Cancelled',
  };

  static const Set<String> emergencyActiveStatuses = {
    'triggered',
    'acknowledged',
    'assigned',
    'accepted',
    'responding',
    'assistance_provided',
  };

  // Wellness
  static const Map<String, String> wellnessMoodLabels = {
    'good': 'Feeling Good',
    'okay': 'Doing Okay',
    'unwell': 'Not Feeling Well',
  };

  static const Map<String, String> medicinesTakenLabels = {
    'yes': 'Yes, taken',
    'no': 'No, missed / not yet',
    'not_applicable': 'Not applicable',
  };

  static const Map<String, String> wellnessOverallLabels = {
    'checked_in': 'Checked In Today',
    'pending': 'Pending Check-In',
    'missed': 'Missed Check-In',
    'escalated': 'Escalated for Follow-Up',
    'attention_needed': 'Needs Attention',
  };

  static const Map<String, String> wellnessEscalationStatusLabels = {
    'open': 'Open Alert',
    'acknowledged': 'Acknowledged',
    'assigned': 'Assigned for Follow-Up',
    'in_progress': 'Follow-Up In Progress',
    'resolved': 'Resolved',
  };

  // Services
  static const Map<String, String> serviceTypeLabels = {
    'healthcare_assistance': 'Healthcare Assistance',
    'medicine_delivery': 'Medicine Delivery',
    'home_assistance': 'Household Assistance',
    'grocery_assistance': 'Grocery Assistance',
    'transportation_assistance': 'Transportation Assistance',
    'hospital_visits': 'Hospital Visits',
    'companionship': 'Companionship',
    'general_support': 'Other Approved Community Support',
  };

  static const Map<String, String> serviceStatusLabels = {
    'requested': 'Requested',
    'assigned': 'Assigned',
    'accepted': 'Accepted',
    'in_progress': 'In Progress',
    'completed': 'Completed',
    'cancelled': 'Cancelled',
  };

  // Grievances
  static const Map<String, String> grievanceCategoryLabels = {
    'healthcare': 'Healthcare & Medicine',
    'pension_benefits': 'Pension & Benefits',
    'housing_safety': 'Housing & Home Safety',
    'utilities': 'Water, Electricity & Utilities',
    'legal_aid': 'Legal Aid & Documentation',
    'transport': 'Transport & Mobility',
    'abuse_neglect': 'Elder Abuse or Neglect',
    'other': 'Other Assistance',
  };

  static const Map<String, String> grievancePriorityLabels = {
    'low': 'Low',
    'medium': 'Medium',
    'high': 'High',
    'urgent': 'Urgent',
  };

  static const Map<String, String> grievanceStatusLabels = {
    'submitted': 'Submitted',
    'under_review': 'Under Review',
    'assigned': 'Assigned',
    'accepted': 'Accepted',
    'in_progress': 'In Progress',
    'resolved': 'Resolved',
    'closed': 'Closed',
    'rejected': 'Rejected',
  };

  // Safety Reports
  static const Map<String, String> safetyReportCategoryLabels = {
    'physical_abuse': 'Physical Abuse',
    'emotional_abuse': 'Emotional Abuse',
    'neglect_abandonment': 'Neglect or Abandonment',
    'financial_fraud': 'Financial Fraud',
    'suspicious_activity': 'Suspicious Activity',
  };

  static const Map<String, String> safetyReportStatusLabels = {
    'submitted': 'Submitted',
    'under_investigation': 'Under Investigation',
    'action_taken': 'Action Taken',
    'resolved': 'Resolved',
    'closed': 'Closed',
  };

  // Welfare
  static const Map<String, String> welfareCategoryLabels = {
    'old_age_pension': 'Old-Age Pension',
    'healthcare_assistance': 'Healthcare Assistance',
    'financial_assistance': 'Financial Assistance',
    'food_ration_assistance': 'Food & Ration Assistance',
    'housing_assistance': 'Housing Assistance',
    'disability_assistance': 'Disability Assistance',
    'other_welfare': 'Other Senior Citizen Welfare',
  };

  static const Map<String, String> welfareStatusLabels = {
    'requested': 'Requested',
    'under_review': 'Under Review',
    'documents_pending': 'Documents Pending',
    'assistance_assigned': 'Assistance Assigned',
    'application_in_progress': 'Application In Progress',
    'submitted_by_user': 'Submitted by Applicant',
    'completed': 'Assistance Completed',
    'rejected': 'Rejected',
  };

  static const Map<String, String> welfareDocTypeLabels = {
    'identity_document': 'Identity Document',
    'age_proof': 'Age Proof',
    'address_proof': 'Address Proof',
    'income_certificate': 'Income Certificate',
    'pension_document': 'Pension Document',
    'other': 'Other Supporting Document',
  };

  static const String welfareEligibilityDisclaimer =
      'Indicative guidance only. Official eligibility, benefit amounts, and approval are determined solely by the respective government department.';

  static const String welfareSubmissionDisclaimer =
      'adultHOOD coordinates application preparation and guidance only and does not submit applications directly to government portals.';

  // Healthcare
  static const Map<String, String> healthcareProviderTypeLabels = {
    'doctor': 'Doctor',
    'hospital': 'Hospital',
    'clinic': 'Clinic',
    'home_care': 'Home Healthcare Provider',
    'diagnostic': 'Diagnostic Center',
    'pharmacy': 'Licensed Pharmacy Partner',
  };

  static const Map<String, String> healthcareRequestKindLabels = {
    'appointment_assistance': 'Appointment Assistance',
    'home_healthcare': 'Home Healthcare Visit',
    'doctor_consultation': 'Doctor Consultation Support',
    'medicine_delivery': 'Medicine Delivery Assistance',
  };

  static const Map<String, String> healthcareRequestStatusLabels = {
    'requested': 'Requested',
    'under_review': 'Under Review',
    'provider_assigned': 'Provider / Coordinator Assigned',
    'scheduled': 'Scheduled',
    'in_progress': 'In Progress',
    'awaiting_partner_integration': 'Awaiting Authorized Pharmacy Partner',
    'completed': 'Completed',
    'cancelled': 'Cancelled',
    'rejected': 'Rejected',
  };

  static const String medicineDeliveryDisclaimer =
      'adultHOOD does not automatically approve prescriptions, sell prescription medicines, or treat volunteers as licensed pharmacists. Actual medicine ordering and fulfillment require an authorized licensed pharmacy integration.';

  static const String providerVerificationDisclaimer =
      'Provider verification status reflects explicit administrative credential checks completed on adultHOOD; unverified providers have not completed formal verification.';

  // Identity
  static const Map<String, String> identityGenderLabels = {
    'female': 'Female',
    'male': 'Male',
    'non_binary': 'Non-binary',
    'prefer_not_to_say': 'Prefer not to say',
  };

  static const Map<String, String> identityVerificationLabels = {
    'unverified': 'Unverified',
    'pending': 'Pending Verification',
    'verified': 'adultHOOD Verified',
    'rejected': 'Verification Rejected',
  };

  static const String identityVerificationDisclaimer =
      'adultHOOD identity verification reflects an internal platform review only and is NOT an official government-issued identity verification.';
}
