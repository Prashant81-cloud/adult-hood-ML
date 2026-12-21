import { Router } from "express";
import {
  addWelfareInternalNoteSchema,
  assignWelfareHelperSchema,
  createWelfareRequestSchema,
  createWelfareSchemeSchema,
  updateWelfareRequestStatusSchema,
  updateWelfareSchemeSchema,
  uploadWelfareDocumentSchema,
} from "@adulthood/shared";
import { authenticate, authorizeRoles } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validate.js";
import {
  addWelfareInternalNoteHandler,
  assignWelfareHelperHandler,
  createWelfareRequestHandler,
  createWelfareSchemeHandler,
  downloadWelfareDocumentHandler,
  getWelfareRequestDetailHandler,
  getWelfareSchemeDetailHandler,
  listWelfareHelpersHandler,
  listWelfareRequestsHandler,
  listWelfareSchemesHandler,
  updateWelfareRequestStatusHandler,
  updateWelfareSchemeHandler,
  uploadWelfareDocumentHandler,
} from "./welfare.controller.js";

const welfareRouter = Router();

welfareRouter.use(authenticate);

// Scheme Directory & Discovery
welfareRouter.get("/schemes", listWelfareSchemesHandler);
welfareRouter.get("/schemes/:id", getWelfareSchemeDetailHandler);
welfareRouter.post(
  "/schemes",
  authorizeRoles("admin"),
  validateBody(createWelfareSchemeSchema),
  createWelfareSchemeHandler
);
welfareRouter.patch(
  "/schemes/:id",
  authorizeRoles("admin"),
  validateBody(updateWelfareSchemeSchema),
  updateWelfareSchemeHandler
);

// Assignable Helpers (active personnel & approved volunteers)
welfareRouter.get(
  "/helpers",
  authorizeRoles("admin"),
  listWelfareHelpersHandler
);

// Application Assistance Requests & Document Management
welfareRouter.post(
  "/requests",
  authorizeRoles("senior"),
  validateBody(createWelfareRequestSchema),
  createWelfareRequestHandler
);
welfareRouter.get("/requests", listWelfareRequestsHandler);
welfareRouter.get("/requests/:id", getWelfareRequestDetailHandler);
welfareRouter.patch(
  "/requests/:id/assign",
  authorizeRoles("admin"),
  validateBody(assignWelfareHelperSchema),
  assignWelfareHelperHandler
);
welfareRouter.patch(
  "/requests/:id/status",
  validateBody(updateWelfareRequestStatusSchema),
  updateWelfareRequestStatusHandler
);
welfareRouter.post(
  "/requests/:id/notes",
  authorizeRoles("admin", "personnel", "volunteer"),
  validateBody(addWelfareInternalNoteSchema),
  addWelfareInternalNoteHandler
);
welfareRouter.post(
  "/requests/:id/documents",
  validateBody(uploadWelfareDocumentSchema),
  uploadWelfareDocumentHandler
);
welfareRouter.get(
  "/requests/:requestId/documents/:docId",
  downloadWelfareDocumentHandler
);

export default welfareRouter;
