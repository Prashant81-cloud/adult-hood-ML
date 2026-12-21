import { Router } from "express";
import {
  assignServiceRequestSchema,
  createServiceRequestSchema,
  respondServiceAssignmentSchema,
  updateServiceProgressSchema,
} from "@adulthood/shared";
import { authenticate, authorizeRoles } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validate.js";
import {
  assignServiceRequestHandler,
  cancelServiceRequestHandler,
  createServiceRequestHandler,
  getServiceRequestByIdHandler,
  listServiceRequestsHandler,
  respondServiceAssignmentHandler,
  updateServiceProgressHandler,
} from "./service.controller.js";

const serviceRouter = Router();

serviceRouter.use(authenticate);

serviceRouter.post(
  "/",
  authorizeRoles("senior"),
  validateBody(createServiceRequestSchema),
  createServiceRequestHandler
);

serviceRouter.get(
  "/",
  authorizeRoles("senior", "volunteer", "personnel", "admin"),
  listServiceRequestsHandler
);

serviceRouter.get(
  "/:id",
  authorizeRoles("senior", "volunteer", "personnel", "admin"),
  getServiceRequestByIdHandler
);

serviceRouter.patch(
  "/:id/assign",
  authorizeRoles("admin"),
  validateBody(assignServiceRequestSchema),
  assignServiceRequestHandler
);

serviceRouter.patch(
  "/:id/respond",
  authorizeRoles("volunteer", "personnel"),
  validateBody(respondServiceAssignmentSchema),
  respondServiceAssignmentHandler
);

serviceRouter.patch(
  "/:id/progress",
  authorizeRoles("volunteer", "personnel"),
  validateBody(updateServiceProgressSchema),
  updateServiceProgressHandler
);

serviceRouter.patch(
  "/:id/cancel",
  authorizeRoles("senior", "admin"),
  cancelServiceRequestHandler
);

export default serviceRouter;
