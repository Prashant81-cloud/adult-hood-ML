import { Router } from "express";
import {
  assistantConfirmRequestSchema,
  assistantTranscribeRequestSchema,
  assistantTranslateRequestSchema,
  assistantTtsRequestSchema,
  assistantTurnRequestSchema,
} from "@adulthood/shared";
import { authenticate, authorizeRoles } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validate.js";
import {
  assistantConfirmHandler,
  assistantTranscribeHandler,
  assistantTranslateHandler,
  assistantTtsHandler,
  assistantTurnHandler,
} from "./assistant.controller.js";

const assistantRouter = Router();

assistantRouter.use(authenticate);

// UI translation is available to all authenticated portals (senior, admin, personnel, volunteer).
assistantRouter.post(
  "/translate",
  validateBody(assistantTranslateRequestSchema),
  assistantTranslateHandler
);

// Voice assistant endpoints remain senior-only.
assistantRouter.use(authorizeRoles("senior"));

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

assistantRouter.post(
  "/transcribe",
  validateBody(assistantTranscribeRequestSchema),
  assistantTranscribeHandler
);

assistantRouter.post(
  "/tts",
  validateBody(assistantTtsRequestSchema),
  assistantTtsHandler
);

export default assistantRouter;
