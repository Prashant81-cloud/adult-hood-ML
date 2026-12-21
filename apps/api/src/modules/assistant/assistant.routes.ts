import { Router } from "express";
import {
  assistantConfirmRequestSchema,
  assistantTurnRequestSchema,
} from "@adulthood/shared";
import { authenticate, authorizeRoles } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validate.js";
import {
  assistantConfirmHandler,
  assistantTurnHandler,
} from "./assistant.controller.js";

const assistantRouter = Router();

assistantRouter.use(authenticate, authorizeRoles("senior"));

assistantRouter.post(
  "/turn",
  validateBody(assistantTurnRequestSchema),
  assistantTurnHandler
);

assistantRouter.post(
  "/confirm",
  validateBody(assistantConfirmRequestSchema),
  assistantConfirmHandler
);

export default assistantRouter;
