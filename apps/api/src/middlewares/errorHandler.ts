import type { NextFunction, Request, Response } from "express";
import type { ApiErrorResponse } from "@adulthood/shared";
import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";

export function notFoundHandler(_req: Request, res: Response): void {
  const payload: ApiErrorResponse = {
    success: false,
    message: "Route not found",
    code: "NOT_FOUND",
  };
  res.status(404).json(payload);
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    const payload: ApiErrorResponse = {
      success: false,
      message: err.message,
      code: err.code,
      ...(err.errors ? { errors: err.errors } : {}),
    };
    res.status(err.statusCode).json(payload);
    return;
  }

  // MongoDB duplicate key error (e.g., concurrent registration for same email)
  if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === 11000
  ) {
    const payload: ApiErrorResponse = {
      success: false,
      message: "An account with this email already exists",
      code: "EMAIL_IN_USE",
    };
    res.status(409).json(payload);
    return;
  }

  if (err instanceof Error && err.message.startsWith("CORS blocked origin:")) {
    const payload: ApiErrorResponse = {
      success: false,
      message: "Origin not allowed",
      code: "CORS_FORBIDDEN",
    };
    res.status(403).json(payload);
    return;
  }

  if (err instanceof SyntaxError && "body" in err) {
    const payload: ApiErrorResponse = {
      success: false,
      message: "Malformed JSON request body",
      code: "BAD_JSON",
    };
    res.status(400).json(payload);
    return;
  }

  if (env.NODE_ENV !== "production") {
    console.error("Unhandled API error:", err);
  }

  const payload: ApiErrorResponse = {
    success: false,
    message: "Internal server error",
    code: "INTERNAL_ERROR",
  };
  res.status(500).json(payload);
}
