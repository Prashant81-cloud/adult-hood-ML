import { Router } from "express";
import {
  assignHealthcareRequestSchema,
  createHealthcareProviderSchema,
  createHealthcareRequestSchema,
  updateHealthcareProviderSchema,
  updateHealthcareRequestStatusSchema,
  uploadPrescriptionSchema,
} from "@adulthood/shared";
import { authenticate, authorizeRoles } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validate.js";
import {
  assignHealthcareRequestHandler,
  createHealthcareProviderHandler,
  createHealthcareRequestHandler,
  downloadPrescriptionHandler,
  listHealthcareProvidersHandler,
  listHealthcareRequestsHandler,
  updateHealthcareProviderHandler,
  updateHealthcareRequestStatusHandler,
  uploadPrescriptionHandler,
} from "./healthcare.controller.js";

const healthcareRouter = Router();

healthcareRouter.use(authenticate);

// Provider Directory & Admin Management
healthcareRouter.get("/providers", listHealthcareProvidersHandler);
healthcareRouter.post(
  "/providers",
  authorizeRoles("admin"),
  validateBody(createHealthcareProviderSchema),
  createHealthcareProviderHandler
);
healthcareRouter.patch(
  "/providers/:id",
  authorizeRoles("admin"),
  validateBody(updateHealthcareProviderSchema),
  updateHealthcareProviderHandler
);

// Healthcare & Medicine Delivery Assistance Requests
healthcareRouter.post(
  "/requests",
  authorizeRoles("senior"),
  validateBody(createHealthcareRequestSchema),
  createHealthcareRequestHandler
);
healthcareRouter.get(
  "/requests",
  authorizeRoles("senior", "personnel", "admin"),
  listHealthcareRequestsHandler
);
healthcareRouter.patch(
  "/requests/:id/assign",
  authorizeRoles("admin"),
  validateBody(assignHealthcareRequestSchema),
  assignHealthcareRequestHandler
);
healthcareRouter.patch(
  "/requests/:id/status",
  authorizeRoles("senior", "personnel", "admin"),
  validateBody(updateHealthcareRequestStatusSchema),
  updateHealthcareRequestStatusHandler
);

// Protected Prescription Uploads & Retrieval (owning senior or admin only)
healthcareRouter.post(
  "/requests/:id/prescriptions",
  authorizeRoles("senior", "admin"),
  validateBody(uploadPrescriptionSchema),
  uploadPrescriptionHandler
);
healthcareRouter.get(
  "/requests/:requestId/prescriptions/:docId",
  authorizeRoles("senior", "admin"),
  downloadPrescriptionHandler
);

export default healthcareRouter;
