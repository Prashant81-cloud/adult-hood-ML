import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import {
  AUTH_COOKIE_NAMES,
  type PublicUser,
  type UserRole,
} from "@adulthood/shared";
import { User, toPublicUser } from "../models/User.js";
import { AppError } from "../utils/errors.js";
import { verifyAccessToken } from "../utils/tokens.js";

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}

async function resolveAuthenticatedUser(
  req: Request,
  options: { allowPasswordChange?: boolean } = {}
): Promise<PublicUser> {
  const token = req.cookies?.[AUTH_COOKIE_NAMES.ACCESS_TOKEN] as
    | string
    | undefined;

  if (!token) {
    throw new AppError(401, "Authentication required", "UNAUTHENTICATED");
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new AppError(401, "Access token expired", "TOKEN_EXPIRED");
    }
    throw new AppError(401, "Invalid access token", "INVALID_TOKEN");
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw new AppError(401, "Authentication required", "UNAUTHENTICATED");
  }

  if (user.status !== "active") {
    throw new AppError(
      403,
      "Account is not active. Please contact support.",
      "ACCOUNT_INACTIVE"
    );
  }

  if (!options.allowPasswordChange && user.mustChangePassword) {
    throw new AppError(
      403,
      "You must change your initial password before accessing application features.",
      "PASSWORD_CHANGE_REQUIRED"
    );
  }

  return toPublicUser(user);
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    req.user = await resolveAuthenticatedUser(req, {
      allowPasswordChange: false,
    });
    next();
  } catch (error) {
    next(error);
  }
}

export async function authenticateAllowPasswordChange(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    req.user = await resolveAuthenticatedUser(req, {
      allowPasswordChange: true,
    });
    next();
  } catch (error) {
    next(error);
  }
}

export function authorizeRoles(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, "Authentication required", "UNAUTHENTICATED"));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          "You do not have permission to access this resource",
          "FORBIDDEN"
        )
      );
      return;
    }

    next();
  };
}
