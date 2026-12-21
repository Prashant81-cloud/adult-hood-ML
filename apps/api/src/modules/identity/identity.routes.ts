import { Router } from "express";
import {
  adminReviewIdentitySchema,
  submitIdentityVerificationSchema,
  updateSeniorIdentityProfileSchema,
  uploadIdentityDocumentSchema,
  uploadIdentityPhotoSchema,
} from "@adulthood/shared";
import { env } from "../../config/env.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth.js";
import { createRateLimiter } from "../../middlewares/rateLimit.js";
import { validateBody } from "../../middlewares/validate.js";
import {
  deleteMyIdentityDocumentHandler,
  downloadIdentityDocumentHandler,
  getAdminIdentityDetailHandler,
  getMyIdentityHandler,
  listAdminIdentitiesHandler,
  reviewAdminIdentityHandler,
  revokeAdminIdentityQrHandler,
  revokeMyQrTokenHandler,
  rotateAdminIdentityQrHandler,
  rotateMyQrTokenHandler,
  submitMyIdentityHandler,
  updateMyIdentityPhotoHandler,
  updateMyIdentityProfileHandler,
  uploadMyIdentityDocumentHandler,
  verifyPublicQrHandler,
} from "./identity.controller.js";

const identityRouter = Router();

const publicVerifyRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === "test" ? 1000 : 60,
  keyPrefix: "identity_verify",
});

// Public QR verification endpoint (strictly non-enumerable, minimal status data only)
identityRouter.get("/verify/:token", publicVerifyRateLimiter, verifyPublicQrHandler);

// All remaining identity routes require authentication (and completed password setup)
identityRouter.use(authenticate);

// Senior self-service digital identity routes
identityRouter.get("/me", authorizeRoles("senior"), getMyIdentityHandler);
identityRouter.put(
  "/me/profile",
  authorizeRoles("senior"),
  validateBody(updateSeniorIdentityProfileSchema),
  updateMyIdentityProfileHandler
);
identityRouter.put(
  "/me/photo",
  authorizeRoles("senior"),
  validateBody(uploadIdentityPhotoSchema),
  updateMyIdentityPhotoHandler
);
identityRouter.post(
  "/me/documents",
  authorizeRoles("senior"),
  validateBody(uploadIdentityDocumentSchema),
  uploadMyIdentityDocumentHandler
);
identityRouter.delete(
  "/me/documents/:docId",
  authorizeRoles("senior"),
  deleteMyIdentityDocumentHandler
);
identityRouter.post(
  "/me/submit",
  authorizeRoles("senior"),
  validateBody(submitIdentityVerificationSchema),
  submitMyIdentityHandler
);
identityRouter.post(
  "/me/qr/rotate",
  authorizeRoles("senior"),
  rotateMyQrTokenHandler
);
identityRouter.post(
  "/me/qr/revoke",
  authorizeRoles("senior"),
  revokeMyQrTokenHandler
);

// Administrator verification & management routes
identityRouter.get(
  "/admin/list",
  authorizeRoles("admin"),
  listAdminIdentitiesHandler
);
identityRouter.get(
  "/admin/:id",
  authorizeRoles("admin"),
  getAdminIdentityDetailHandler
);
identityRouter.patch(
  "/admin/:id/verify",
  authorizeRoles("admin"),
  validateBody(adminReviewIdentitySchema),
  reviewAdminIdentityHandler
);
identityRouter.post(
  "/admin/:id/qr/rotate",
  authorizeRoles("admin"),
  rotateAdminIdentityQrHandler
);
identityRouter.post(
  "/admin/:id/qr/revoke",
  authorizeRoles("admin"),
  revokeAdminIdentityQrHandler
);

// Protected document binary access (owning senior or admin only, enforced inside service)
identityRouter.get(
  "/:identityId/documents/:docId",
  authorizeRoles("senior", "admin"),
  downloadIdentityDocumentHandler
);

export default identityRouter;
