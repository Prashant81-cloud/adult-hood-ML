import {
  assignEmergencySchema,
  createEmergencySchema,
  emergencyAdminStatusSchema,
  emergencyFilterQuerySchema,
  emergencyPersonnelProgressSchema,
  emergencyPersonnelRespondSchema,
  emergencySeniorCancelSchema,
  type EmergencyFilterQuery,
} from "@adulthood/shared";
import { validateBody } from "../../middlewares/validate.js";
import { AppError } from "../../utils/errors.js";

export const validateCreateEmergency = validateBody(createEmergencySchema);
export const validateAssignEmergency = validateBody(assignEmergencySchema);
export const validateEmergencyRespond = validateBody(
  emergencyPersonnelRespondSchema
);
export const validateEmergencyProgress = validateBody(
  emergencyPersonnelProgressSchema
);
export const validateEmergencyAdminStatus = validateBody(
  emergencyAdminStatusSchema
);
export const validateEmergencySeniorCancel = validateBody(
  emergencySeniorCancelSchema
);

export function parseEmergencyFilterQuery(
  rawQuery: Record<string, unknown>
): EmergencyFilterQuery {
  const normalized: Record<string, unknown> = {};
  for (const key of ["status", "activeOnly"]) {
    const val = rawQuery[key];
    if (typeof val === "string" && val.trim().length > 0) {
      normalized[key] = val.trim();
    }
  }

  const result = emergencyFilterQuerySchema.safeParse(normalized);
  if (!result.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join(".") : "_query";
      if (!fieldErrors[key]) {
        fieldErrors[key] = [];
      }
      fieldErrors[key].push(issue.message);
    }
    throw new AppError(400, "Invalid query filters", "VALIDATION_ERROR", fieldErrors);
  }

  return result.data;
}
