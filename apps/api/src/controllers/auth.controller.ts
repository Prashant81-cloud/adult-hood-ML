import type { NextFunction, Request, Response } from "express";
import {
  AUTH_COOKIE_NAMES,
  type ApiSuccessResponse,
  type AuthSessionData,
  type ChangePasswordInput,
  type LoginInput,
} from "@adulthood/shared";
import {
  changeUserPassword,
  loginUser,
  logoutUser,
  refreshUserSession,
} from "../services/auth.service.js";
import {
  clearAuthCookies,
  setAuthCookies,
  signSocketToken,
} from "../utils/tokens.js";

export async function changePasswordHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await changeUserPassword(
      req.user!.id,
      req.body as ChangePasswordInput
    );
    setAuthCookies(res, result.accessToken, result.refreshToken);

    const payload: ApiSuccessResponse<AuthSessionData> = {
      success: true,
      message: "Password updated successfully",
      data: { user: result.user },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function loginHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await loginUser(req.body as LoginInput);
    setAuthCookies(res, result.accessToken, result.refreshToken);

    const payload: ApiSuccessResponse<AuthSessionData> = {
      success: true,
      message: "Login successful",
      data: { user: result.user },
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export async function refreshHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const refreshToken = req.cookies?.[AUTH_COOKIE_NAMES.REFRESH_TOKEN] as
      | string
      | undefined;

    const result = await refreshUserSession(refreshToken);
    setAuthCookies(res, result.accessToken, result.refreshToken);

    const payload: ApiSuccessResponse<AuthSessionData> = {
      success: true,
      message: "Session refreshed",
      data: { user: result.user },
    };
    res.status(200).json(payload);
  } catch (error) {
    clearAuthCookies(res);
    next(error);
  }
}

export async function logoutHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const refreshToken = req.cookies?.[AUTH_COOKIE_NAMES.REFRESH_TOKEN] as
      | string
      | undefined;

    await logoutUser(refreshToken);
    clearAuthCookies(res);

    const payload: ApiSuccessResponse<null> = {
      success: true,
      message: "Logged out successfully",
      data: null,
    };
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
}

export function meHandler(req: Request, res: Response): void {
  const payload: ApiSuccessResponse<AuthSessionData> = {
    success: true,
    data: { user: req.user! },
  };
  res.status(200).json(payload);
}

export function socketTokenHandler(req: Request, res: Response): void {
  const token = signSocketToken(req.user!.id, req.user!.role);
  const payload: ApiSuccessResponse<{ token: string }> = {
    success: true,
    data: { token },
  };
  res.status(200).json(payload);
}
