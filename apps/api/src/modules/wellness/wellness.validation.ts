import {
  assignWellnessEscalationSchema,
  evaluateMissedCheckInsSchema,
  personnelWellnessFollowUpSchema,
  submitWellnessCheckInSchema,
  updateReminderConfigSchema,
  updateWellnessEscalationStatusSchema,
} from "@adulthood/shared";
import { validateBody } from "../../middlewares/validate.js";

export const validateSubmitCheckIn = validateBody(submitWellnessCheckInSchema);
export const validateUpdateReminderConfig = validateBody(
  updateReminderConfigSchema
);
export const validateEvaluateMissed = validateBody(
  evaluateMissedCheckInsSchema
);
export const validateAssignEscalation = validateBody(
  assignWellnessEscalationSchema
);
export const validateEscalationStatus = validateBody(
  updateWellnessEscalationStatusSchema
);
export const validatePersonnelFollowUp = validateBody(
  personnelWellnessFollowUpSchema
);
