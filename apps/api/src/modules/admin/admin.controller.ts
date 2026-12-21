import type { NextFunction, Request, Response } from "express";
import {
  adminDashboardQuerySchema,
  type AdminDashboardData,
  type ApiSuccessResponse,
} from "@adulthood/shared";
import { AppError } from "../../utils/errors.js";
import { getAdminDashboardMetrics } from "./admin.service.js";

export async function getAdminDashboardHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const raw: Record<string, unknown> = {};
    for (const key of ["dateRange", "startDate", "endDate"]) {
      const val = req.query[key];
      if (typeof val === "string" && val.trim().length > 0) {
        raw[key] = val.trim();
      }
    }

    const parsed = adminDashboardQuerySchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(400, "Invalid dashboard filter parameters", "VALIDATION_ERROR");
    }

    const data = await getAdminDashboardMetrics(parsed.data);
    const payload: ApiSuccessResponse<AdminDashboardData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}
