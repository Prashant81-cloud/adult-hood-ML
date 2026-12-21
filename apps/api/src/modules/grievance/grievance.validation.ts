import {
  adminStatusUpdateSchema,
  assignGrievanceSchema,
  createGrievanceSchema,
  grievanceFilterQuerySchema,
  personnelProgressSchema,
  personnelResponseSchema,
  type GrievanceFilterQuery,
} from "@adulthood/shared";
import { validateBody } from "../../middlewares/validate.js";
import { AppError } from "../../utils/errors.js";

export const validateCreateGrievance = validateBody(createGrievanceSchema);
export const validateAssignGrievance = validateBody(assignGrievanceSchema);
export const validatePersonnelResponse = validateBody(personnelResponseSchema);
export const validatePersonnelProgress = validateBody(personnelProgressSchema);
export const validateAdminStatusUpdate = validateBody(adminStatusUpdateSchema);

export function parseGrievanceFilterQuery(
  rawQuery: Record<string, unknown>
): GrievanceFilterQuery {
  const normalized: Record<string, unknown> = {};
  for (const key of ["status", "category", "priority", "search"]) {
    const val = rawQuery[key];
    if (typeof val === "string" && val.trim().length > 0) {
      normalized[key] = val.trim();
    }
  }

  const result = grievanceFilterQuerySchema.safeParse(normalized);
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
