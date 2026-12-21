import { Router } from "express";
import { authenticate, authorizeRoles } from "../../middlewares/auth.js";
import {
  assignGrievanceHandler,
  createGrievanceHandler,
  getGrievanceByIdHandler,
  listGrievancesHandler,
  listPersonnelHandler,
  respondAssignmentHandler,
  trackGrievanceHandler,
  updateAdminStatusHandler,
  updateProgressHandler,
} from "./grievance.controller.js";
import {
  validateAdminStatusUpdate,
  validateAssignGrievance,
  validateCreateGrievance,
  validatePersonnelProgress,
  validatePersonnelResponse,
} from "./grievance.validation.js";

const grievanceRouter = Router();

grievanceRouter.use(authenticate);

grievanceRouter.post(
  "/",
  authorizeRoles("senior"),
  validateCreateGrievance,
  createGrievanceHandler
);

grievanceRouter.get(
  "/",
  authorizeRoles("senior", "personnel", "admin"),
  listGrievancesHandler
);

grievanceRouter.get(
  "/personnel",
  authorizeRoles("admin"),
  listPersonnelHandler
);

grievanceRouter.get(
  "/track/:trackingId",
  authorizeRoles("senior", "personnel", "admin"),
  trackGrievanceHandler
);

grievanceRouter.get(
  "/:id",
  authorizeRoles("senior", "personnel", "admin"),
  getGrievanceByIdHandler
);

grievanceRouter.patch(
  "/:id/assign",
  authorizeRoles("admin"),
  validateAssignGrievance,
  assignGrievanceHandler
);

grievanceRouter.patch(
  "/:id/respond",
  authorizeRoles("personnel"),
  validatePersonnelResponse,
  respondAssignmentHandler
);

grievanceRouter.patch(
  "/:id/progress",
  authorizeRoles("personnel"),
  validatePersonnelProgress,
  updateProgressHandler
);

grievanceRouter.patch(
  "/:id/status",
  authorizeRoles("admin"),
  validateAdminStatusUpdate,
  updateAdminStatusHandler
);

export default grievanceRouter;
