import { Router } from "express";
import {
  createIntegrationConfigSchema,
  executeIntegrationActionSchema,
  updateIntegrationConfigSchema,
} from "@adulthood/shared";
import { authenticate, authorizeRoles } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validate.js";
import {
  createIntegrationHandler,
  executeIntegrationHandler,
  listIntegrationsHandler,
  updateIntegrationHandler,
} from "./integration.controller.js";

const integrationRouter = Router();

integrationRouter.use(authenticate, authorizeRoles("admin"));

integrationRouter.get("/", listIntegrationsHandler);
integrationRouter.post(
  "/",
  validateBody(createIntegrationConfigSchema),
  createIntegrationHandler
);
integrationRouter.patch(
  "/:id",
  validateBody(updateIntegrationConfigSchema),
  updateIntegrationHandler
);
integrationRouter.post(
  "/:id/execute",
  validateBody(executeIntegrationActionSchema),
  executeIntegrationHandler
);

export default integrationRouter;
