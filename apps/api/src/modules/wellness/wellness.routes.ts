import { Router } from "express";
import { authenticate, authorizeRoles } from "../../middlewares/auth.js";
import {
  adminUpdateReminderHandler,
  assignEscalationHandler,
  evaluateMissedCheckInsHandler,
  getAdminMonitoringHandler,
  getMyWellnessHandler,
  listPersonnelFollowUpsHandler,
  personnelFollowUpHandler,
  submitCheckInHandler,
  updateEscalationStatusHandler,
  updateMyReminderHandler,
} from "./wellness.controller.js";
import {
  validateAssignEscalation,
  validateEscalationStatus,
  validateEvaluateMissed,
  validatePersonnelFollowUp,
  validateSubmitCheckIn,
  validateUpdateReminderConfig,
} from "./wellness.validation.js";

const wellnessRouter = Router();

wellnessRouter.use(authenticate);

// Senior endpoints
wellnessRouter.post(
  "/check-ins",
  authorizeRoles("senior"),
  validateSubmitCheckIn,
  submitCheckInHandler
);
wellnessRouter.get("/my", authorizeRoles("senior"), getMyWellnessHandler);
wellnessRouter.put(
  "/reminders/me",
  authorizeRoles("senior"),
  validateUpdateReminderConfig,
  updateMyReminderHandler
);

// Admin monitoring & escalation endpoints
wellnessRouter.get(
  "/monitoring",
  authorizeRoles("admin"),
  getAdminMonitoringHandler
);
wellnessRouter.post(
  "/evaluate",
  authorizeRoles("admin"),
  validateEvaluateMissed,
  evaluateMissedCheckInsHandler
);
wellnessRouter.put(
  "/reminders/:seniorId",
  authorizeRoles("admin"),
  validateUpdateReminderConfig,
  adminUpdateReminderHandler
);
wellnessRouter.patch(
  "/escalations/:id/assign",
  authorizeRoles("admin"),
  validateAssignEscalation,
  assignEscalationHandler
);
wellnessRouter.patch(
  "/escalations/:id/status",
  authorizeRoles("admin"),
  validateEscalationStatus,
  updateEscalationStatusHandler
);

// Personnel follow-up endpoints
wellnessRouter.get(
  "/follow-ups",
  authorizeRoles("personnel"),
  listPersonnelFollowUpsHandler
);
wellnessRouter.patch(
  "/escalations/:id/follow-up",
  authorizeRoles("personnel"),
  validatePersonnelFollowUp,
  personnelFollowUpHandler
);

export default wellnessRouter;
