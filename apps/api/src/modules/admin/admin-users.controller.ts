import type { NextFunction, Request, Response } from "express";
import {
  adminAuditLogsQuerySchema,
  adminUsersQuerySchema,
  type AdminAuditLogsListData,
  type AdminCreateUserInput,
  type AdminResetPasswordInput,
  type AdminUpdateUserInput,
  type AdminUserMutationData,
  type AdminUsersListData,
  type ApiSuccessResponse,
} from "@adulthood/shared";
import { AppError } from "../../utils/errors.js";
import {
  createAdminProvisionedUser,
  listAdminAuditLogs,
  listAdminUsers,
  resetUserPasswordByAdmin,
  updateAdminManagedUser,
} from "./admin-users.service.js";

export async function listAdminUsersHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const raw: Record<string, unknown> = {};
    for (const key of ["search", "role", "status"]) {
      const value = req.query[key];
      if (typeof value === "string" && value.trim().length > 0) {
        raw[key] = value.trim();
      }
    }

    const parsed = adminUsersQuerySchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(400, "Invalid user filter parameters", "VALIDATION_ERROR");
    }

    const data = await listAdminUsers(parsed.data);
    const payload: ApiSuccessResponse<AdminUsersListData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function createAdminUserHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await createAdminProvisionedUser(
      req.user!,
      req.body as AdminCreateUserInput
    );

    const payload: ApiSuccessResponse<AdminUserMutationData> = {
      success: true,
      message: "Account created successfully. User must change password on first login.",
      data: { user },
    };
    res.status(201).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function updateAdminUserHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await updateAdminManagedUser(
      req.user!,
      String(req.params.id),
      req.body as AdminUpdateUserInput
    );

    const payload: ApiSuccessResponse<AdminUserMutationData> = {
      success: true,
      message: "User account updated successfully",
      data: { user },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function resetUserPasswordHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await resetUserPasswordByAdmin(
      req.user!,
      String(req.params.id),
      req.body as AdminResetPasswordInput
    );

    const payload: ApiSuccessResponse<AdminUserMutationData> = {
      success: true,
      message: "Password reset successfully. User must set a new password on next sign in.",
      data: { user },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function listAdminAuditLogsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const raw: Record<string, unknown> = {};
    for (const key of ["action", "limit"]) {
      const value = req.query[key];
      if (typeof value === "string" && value.trim().length > 0) {
        raw[key] = value.trim();
      }
    }

    const parsed = adminAuditLogsQuerySchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(400, "Invalid audit log query parameters", "VALIDATION_ERROR");
    }

    const data = await listAdminAuditLogs(parsed.data);
    const payload: ApiSuccessResponse<AdminAuditLogsListData> = {
      success: true,
      data,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}
