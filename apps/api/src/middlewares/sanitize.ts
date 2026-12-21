import type { NextFunction, Request, Response } from "express";

const CONTROL_CHAR_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function sanitizeValue(value: unknown): unknown {
  if (typeof value === "string") {
    return value.replace(CONTROL_CHAR_REGEX, "");
  }

  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }

  if (value !== null && typeof value === "object") {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      // Prevent MongoDB operator injection ($gt, $ne, etc.) and prototype pollution keys.
      if (
        key.startsWith("$") ||
        key.includes(".") ||
        key === "__proto__" ||
        key === "constructor" ||
        key === "prototype"
      ) {
        continue;
      }
      cleaned[key] = sanitizeValue(val);
    }
    return cleaned;
  }

  return value;
}

function hasUnsafeQueryKeys(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(hasUnsafeQueryKeys);
  }
  if (value !== null && typeof value === "object") {
    for (const [key, nested] of Object.entries(
      value as Record<string, unknown>
    )) {
      if (
        key.startsWith("$") ||
        key.includes("[$") ||
        key.includes(".") ||
        key === "__proto__" ||
        key === "constructor" ||
        key === "prototype" ||
        hasUnsafeQueryKeys(nested)
      ) {
        return true;
      }
    }
  }
  return false;
}

export function sanitizeRequestInputs(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (req.query && hasUnsafeQueryKeys(req.query)) {
    res.status(400).json({
      success: false,
      message: "Invalid query parameters rejected",
      code: "INVALID_QUERY",
    });
    return;
  }

  if (req.body && typeof req.body === "object") {
    req.body = sanitizeValue(req.body);
  }
  next();
}
