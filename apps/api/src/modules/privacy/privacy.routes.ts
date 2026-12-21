import { Router } from "express";
import {
  adminReviewDataSubjectRequestSchema,
  createDataSubjectRequestSchema,
  updateConsentsSchema,
  updateRetentionPolicySchema,
} from "@adulthood/shared";
import { authenticate, authorizeRoles } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validate.js";
import {
  createPrivacyRequestHandler,
  deleteOwnDocumentHandler,
  exportMyDataHandler,
  getAdminPrivacyOverviewHandler,
  getMyPrivacyHandler,
  processOwnDeletionHandler,
  reviewDataSubjectRequestHandler,
  runRetentionCleanupHandler,
  updateMyConsentsHandler,
  updateRetentionPolicyHandler,
} from "./privacy.controller.js";

const privacyRouter = Router();

privacyRouter.use(authenticate);

// User Consent & Data Subject Rights
privacyRouter.get("/overview", getMyPrivacyHandler);
privacyRouter.put(
  "/consents",
  validateBody(updateConsentsSchema),
  updateMyConsentsHandler
);
privacyRouter.get("/export", exportMyDataHandler);
privacyRouter.post(
  "/requests",
  validateBody(createDataSubjectRequestSchema),
  createPrivacyRequestHandler
);
privacyRouter.delete("/documents/:scope/:docId", deleteOwnDocumentHandler);
privacyRouter.post("/delete-account", processOwnDeletionHandler);

// Admin Governance, Retention Policy & Request Review
privacyRouter.get(
  "/admin/overview",
  authorizeRoles("admin"),
  getAdminPrivacyOverviewHandler
);
privacyRouter.patch(
  "/admin/retention",
  authorizeRoles("admin"),
  validateBody(updateRetentionPolicySchema),
  updateRetentionPolicyHandler
);
privacyRouter.post(
  "/admin/retention/run",
  authorizeRoles("admin"),
  runRetentionCleanupHandler
);
privacyRouter.patch(
  "/admin/requests/:id",
  authorizeRoles("admin"),
  validateBody(adminReviewDataSubjectRequestSchema),
  reviewDataSubjectRequestHandler
);

export default privacyRouter;
