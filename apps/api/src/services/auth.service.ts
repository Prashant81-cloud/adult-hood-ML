import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type {
  ChangePasswordInput,
  LoginInput,
  PublicUser,
} from "@adulthood/shared";
import { AdminAuditLog } from "../models/AdminAuditLog.js";
import { User, toPublicUser } from "../models/User.js";
import { AppError } from "../utils/errors.js";
import {
  hashRefreshToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  verifyRefreshTokenHash,
} from "../utils/tokens.js";

export const BCRYPT_SALT_ROUNDS = 12;
// Constant-time mitigation when email does not exist so login timing does not leak account existence.
const DUMMY_PASSWORD_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKxGhu6y6G9xI0f5T7xQ9v6B8K5vH9zG6jK2W";

export interface AuthTokensResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

/** Hash a plaintext password using the platform bcrypt cost factor. */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
}

/** Verify current password, update hash, clear forced password-change flag, and rotate session tokens. */
export async function changeUserPassword(
  userId: string,
  input: ChangePasswordInput
): Promise<AuthTokensResult> {
  const user = await User.findById(userId).select(
    "+passwordHash +refreshTokenHash"
  );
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

  const currentValid = await bcrypt.compare(
    input.currentPassword,
    user.passwordHash
  );
  if (!currentValid) {
    throw new AppError(
      400,
      "Current password is incorrect",
      "INVALID_CURRENT_PASSWORD"
    );
  }

  user.passwordHash = await hashPassword(input.newPassword);
  user.mustChangePassword = false;

  const accessToken = signAccessToken(user._id.toString(), user.role);
  const refreshToken = signRefreshToken(user._id.toString());
  user.refreshTokenHash = hashRefreshToken(refreshToken);

  await user.save();

  await AdminAuditLog.create({
    actorId: user._id,
    targetUserId: user._id,
    action: "password_changed",
    details: { selfService: true },
  });

  return {
    user: toPublicUser(user),
    accessToken,
    refreshToken,
  };
}

export async function loginUser(input: LoginInput): Promise<AuthTokensResult> {
  const user = await User.findOne({ email: input.email }).select(
    "+passwordHash +refreshTokenHash"
  );

  const hashToVerify = user?.passwordHash ?? DUMMY_PASSWORD_HASH;
  const passwordValid = await bcrypt.compare(input.password, hashToVerify);
  const emailHash = crypto
    .createHash("sha256")
    .update(input.email)
    .digest("hex")
    .slice(0, 12);

  if (!user || !passwordValid) {
    await AdminAuditLog.create({
      actorId: user?._id ?? null,
      targetUserId: user?._id ?? null,
      action: "login_failed",
      details: { emailHash, reason: "invalid_credentials" },
    });
    throw new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
  }

  if (user.status !== "active") {
    await AdminAuditLog.create({
      actorId: user._id,
      targetUserId: user._id,
      action: "login_failed",
      details: { emailHash, reason: `status_${user.status}` },
    });
    throw new AppError(
      403,
      "Account is not active. Please contact support.",
      "ACCOUNT_INACTIVE"
    );
  }

  const accessToken = signAccessToken(user._id.toString(), user.role);
  const refreshToken = signRefreshToken(user._id.toString());
  user.refreshTokenHash = hashRefreshToken(refreshToken);
  user.lastLoginAt = new Date();

  await user.save();

  await AdminAuditLog.create({
    actorId: user._id,
    targetUserId: user._id,
    action: "login_success",
    details: { role: user.role, mustChangePassword: Boolean(user.mustChangePassword) },
  });

  return {
    user: toPublicUser(user),
    accessToken,
    refreshToken,
  };
}

export async function refreshUserSession(
  incomingRefreshToken: string | undefined
): Promise<AuthTokensResult> {
  if (!incomingRefreshToken) {
    throw new AppError(401, "Refresh token missing", "UNAUTHENTICATED");
  }

  let payload;
  try {
    payload = verifyRefreshToken(incomingRefreshToken);
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new AppError(401, "Refresh token expired", "REFRESH_TOKEN_EXPIRED");
    }
    throw new AppError(401, "Invalid refresh token", "INVALID_REFRESH_TOKEN");
  }

  const user = await User.findById(payload.sub).select("+refreshTokenHash");
  if (!user) {
    throw new AppError(401, "Invalid refresh token", "INVALID_REFRESH_TOKEN");
  }

  if (user.status !== "active") {
    user.refreshTokenHash = null;
    await user.save();
    throw new AppError(
      403,
      "Account is not active. Please contact support.",
      "ACCOUNT_INACTIVE"
    );
  }

  if (
    !user.refreshTokenHash ||
    !verifyRefreshTokenHash(incomingRefreshToken, user.refreshTokenHash)
  ) {
    // Possible token reuse or already revoked session: revoke stored token.
    user.refreshTokenHash = null;
    await user.save();
    throw new AppError(
      401,
      "Session expired or revoked. Please sign in again.",
      "REFRESH_TOKEN_REVOKED"
    );
  }

  const accessToken = signAccessToken(user._id.toString(), user.role);
  const refreshToken = signRefreshToken(user._id.toString());
  user.refreshTokenHash = hashRefreshToken(refreshToken);
  await user.save();

  return {
    user: toPublicUser(user),
    accessToken,
    refreshToken,
  };
}

export async function logoutUser(
  incomingRefreshToken: string | undefined
): Promise<void> {
  if (!incomingRefreshToken) {
    return;
  }

  try {
    const payload = verifyRefreshToken(incomingRefreshToken);
    await User.findByIdAndUpdate(payload.sub, {
      $set: { refreshTokenHash: null },
    });
  } catch {
    // Even if token is expired/invalid, logout proceeds to clear cookies.
  }
}
