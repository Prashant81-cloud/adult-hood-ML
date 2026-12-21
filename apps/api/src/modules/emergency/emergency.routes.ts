import { Router } from "express";
import { authenticate, authorizeRoles } from "../../middlewares/auth.js";
import {
  assignEmergencyHandler,
  cancelEmergencySeniorHandler,
  createEmergencyHandler,
  getEmergencyByIdHandler,
  listEmergenciesHandler,
  respondEmergencyHandler,
  updateEmergencyAdminStatusHandler,
  updateEmergencyProgressHandler,
} from "./emergency.controller.js";
import {
  validateAssignEmergency,
  validateCreateEmergency,
  validateEmergencyAdminStatus,
  validateEmergencyProgress,
  validateEmergencyRespond,
  validateEmergencySeniorCancel,
} from "./emergency.validation.js";

const emergencyRouter = Router();

emergencyRouter.use(authenticate);

emergencyRouter.post(
  "/",
  authorizeRoles("senior"),
  validateCreateEmergency,
  createEmergencyHandler
);

emergencyRouter.get(
  "/",
  authorizeRoles("senior", "personnel", "admin"),
  listEmergenciesHandler
);

emergencyRouter.get(
  "/:id",
  authorizeRoles("senior", "personnel", "admin"),
  getEmergencyByIdHandler
);

emergencyRouter.patch(
  "/:id/assign",
  authorizeRoles("admin"),
  validateAssignEmergency,
  assignEmergencyHandler
);

emergencyRouter.patch(
  "/:id/respond",
  authorizeRoles("personnel"),
  validateEmergencyRespond,
  respondEmergencyHandler
);

emergencyRouter.patch(
  "/:id/progress",
  authorizeRoles("personnel"),
  validateEmergencyProgress,
  updateEmergencyProgressHandler
);

emergencyRouter.patch(
  "/:id/status",
  authorizeRoles("admin"),
  validateEmergencyAdminStatus,
  updateEmergencyAdminStatusHandler
);

emergencyRouter.patch(
  "/:id/cancel",
  authorizeRoles("senior"),
  validateEmergencySeniorCancel,
  cancelEmergencySeniorHandler
);

export default emergencyRouter;
