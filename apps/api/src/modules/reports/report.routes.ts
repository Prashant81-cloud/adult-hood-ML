import { Router } from "express";
import {
  createSafetyReportSchema,
  investigateSafetyReportSchema,
} from "@adulthood/shared";
import { authenticate, authorizeRoles } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validate.js";
import {
  createSafetyReportHandler,
  getSafetyReportByIdHandler,
  investigateSafetyReportHandler,
  listSafetyReportsHandler,
} from "./report.controller.js";

const reportRouter = Router();

reportRouter.use(authenticate);

// Ordinary volunteers are strictly excluded from all safety/fraud report endpoints.
reportRouter.post(
  "/",
  authorizeRoles("senior"),
  validateBody(createSafetyReportSchema),
  createSafetyReportHandler
);

reportRouter.get(
  "/",
  authorizeRoles("senior", "admin", "personnel"),
  listSafetyReportsHandler
);

reportRouter.get(
  "/:id",
  authorizeRoles("senior", "admin", "personnel"),
  getSafetyReportByIdHandler
);

reportRouter.patch(
  "/:id/investigate",
  authorizeRoles("admin", "personnel"),
  validateBody(investigateSafetyReportSchema),
  investigateSafetyReportHandler
);

export default reportRouter;
