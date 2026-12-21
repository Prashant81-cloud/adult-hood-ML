import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";

export function securityHeaders(
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; frame-ancestors 'none'"
  );
  res.setHeader(
    "Permissions-Policy",
    "camera=(), geolocation=(self), microphone=(self)"
  );

  if (env.NODE_ENV === "production") {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains"
    );
  }
  next();
}

export function enforceHttpsInProduction(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (env.NODE_ENV === "production" && env.ENFORCE_HTTPS) {
    const forwardedProto = req.headers["x-forwarded-proto"];
    const isHttps =
      req.secure ||
      (typeof forwardedProto === "string" &&
        forwardedProto.split(",")[0]?.trim() === "https");
    if (!isHttps) {
      next(
        new AppError(
          403,
          "HTTPS is required for all API requests in production",
          "HTTPS_REQUIRED"
        )
      );
      return;
    }
  }
  next();
}
