import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import {
  API_HEALTH_STATUS,
  APP_NAME,
  type ApiHealthResponse,
} from "@adulthood/shared";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import { createRateLimiter } from "./middlewares/rateLimit.js";
import { requestLogger } from "./middlewares/requestLogger.js";
import { sanitizeRequestInputs } from "./middlewares/sanitize.js";
import { securityHeaders, enforceHttpsInProduction } from "./middlewares/security.js";
import authRouter from "./routes/auth.routes.js";
import portalRouter from "./routes/portal.routes.js";
import grievanceRouter from "./modules/grievance/grievance.routes.js";
import assistantRouter from "./modules/assistant/assistant.routes.js";
import emergencyRouter from "./modules/emergency/emergency.routes.js";
import wellnessRouter from "./modules/wellness/wellness.routes.js";
import volunteerRouter from "./modules/volunteers/volunteer.routes.js";
import serviceRouter from "./modules/services/service.routes.js";
import reportRouter from "./modules/reports/report.routes.js";
import notificationRouter from "./modules/notifications/notification.routes.js";
import adminRouter from "./modules/admin/admin.routes.js";
import identityRouter from "./modules/identity/identity.routes.js";
import welfareRouter from "./modules/welfare/welfare.routes.js";
import healthcareRouter from "./modules/healthcare/healthcare.routes.js";
import integrationRouter from "./modules/integrations/integration.routes.js";
import privacyRouter from "./modules/privacy/privacy.routes.js";

const app = express();

app.disable("x-powered-by");
if (env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

const allowedOrigins = env.FRONTEND_URL.split(",")
  .map((origin) => origin.trim())
  .filter((origin) => Boolean(origin) && origin !== "*");

app.use(securityHeaders);
app.use(enforceHttpsInProduction);
app.use("/api/assistant/transcribe", express.json({ limit: "6mb" }));
app.use("/api/assistant/translate", express.json({ limit: "500kb" }));
app.use("/api/identity/me/documents", express.json({ limit: "3mb" }));
app.use("/api/identity/me/photo", express.json({ limit: "1mb" }));
app.use("/api/welfare/requests/:id/documents", express.json({ limit: "3mb" }));
app.use(
  "/api/healthcare/requests/:id/prescriptions",
  express.json({ limit: "3mb" })
);
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));
app.use(cookieParser());
app.use(sanitizeRequestInputs);

if (env.NODE_ENV !== "test") {
  app.use(requestLogger);
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: true,
  })
);

const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === "test" ? 2000 : 60,
  keyPrefix: "auth",
});

const apiRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === "test" ? 5000 : 400,
  keyPrefix: "api",
});

app.get("/health", (_req, res) => {
  const payload: ApiHealthResponse = {
    status: API_HEALTH_STATUS.OK,
    message: `${APP_NAME} API is running`,
  };
  res.status(200).json(payload);
});

app.use("/api", apiRateLimiter);
app.use("/api/auth", authRateLimiter, authRouter);
app.use("/api/portals", portalRouter);
app.use("/api/grievances", grievanceRouter);
app.use("/api/assistant", assistantRouter);
app.use("/api/emergencies", emergencyRouter);
app.use("/api/wellness", wellnessRouter);
app.use("/api/volunteers", volunteerRouter);
app.use("/api/services", serviceRouter);
app.use("/api/reports", reportRouter);
app.use("/api/notifications", notificationRouter);
app.use("/api/admin", adminRouter);
app.use("/api/identity", identityRouter);
app.use("/api/welfare", welfareRouter);
app.use("/api/healthcare", healthcareRouter);
app.use("/api/integrations", integrationRouter);
app.use("/api/privacy", privacyRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
