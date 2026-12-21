import crypto from "node:crypto";
import type { CookieOptions, Response } from "express";
import jwt, { type SignOptions } from "jsonwebtoken";
import { AUTH_COOKIE_NAMES, type UserRole } from "@adulthood/shared";
import { env } from "../config/env.js";

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  tokenType: "access";
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  tokenType: "refresh";
}

export interface SocketTokenPayload {
  sub: string;
  role: UserRole;
  tokenType: "socket";
}

const getAccessSecret = (): string => env.JWT_SECRET;

const getRefreshSecret = (): string => {
  if (env.JWT_REFRESH_SECRET) {
    return env.JWT_REFRESH_SECRET;
  }

  return crypto
    .createHmac("sha256", env.JWT_SECRET)
    .update("adulthood-refresh-token-v1")
    .digest("hex");
};

function parseDurationToMs(value: string, fallbackMs: number): number {
  const match = /^(\d+)([smhd])$/.exec(value.trim());
  if (!match) {
    return fallbackMs;
  }

  const amount = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };

  return amount * (multipliers[unit] ?? 1000);
}

const ACCESS_MAX_AGE_MS = parseDurationToMs(
  env.JWT_ACCESS_EXPIRES_IN,
  15 * 60 * 1000
);
const REFRESH_MAX_AGE_MS = parseDurationToMs(
  env.JWT_REFRESH_EXPIRES_IN,
  7 * 24 * 60 * 60 * 1000
);

export function signAccessToken(userId: string, role: UserRole): string {
  const payload: AccessTokenPayload = {
    sub: userId,
    role,
    tokenType: "access",
  };
  const options: SignOptions = {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions["expiresIn"],
  };
  return jwt.sign(payload, getAccessSecret(), options);
}

export function signRefreshToken(userId: string): string {
  const payload: RefreshTokenPayload = {
    sub: userId,
    jti: crypto.randomUUID(),
    tokenType: "refresh",
  };
  const options: SignOptions = {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions["expiresIn"],
  };
  return jwt.sign(payload, getRefreshSecret(), options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, getAccessSecret()) as AccessTokenPayload;
  if (decoded.tokenType !== "access" || !decoded.sub) {
    throw new jwt.JsonWebTokenError("Invalid access token payload");
  }
  return decoded;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, getRefreshSecret()) as RefreshTokenPayload;
  if (decoded.tokenType !== "refresh" || !decoded.sub || !decoded.jti) {
    throw new jwt.JsonWebTokenError("Invalid refresh token payload");
  }
  return decoded;
}

export function signSocketToken(userId: string, role: UserRole): string {
  const payload: SocketTokenPayload = {
    sub: userId,
    role,
    tokenType: "socket",
  };
  return jwt.sign(payload, getAccessSecret(), { expiresIn: "2m" });
}

export function verifySocketToken(token: string): SocketTokenPayload {
  const decoded = jwt.verify(token, getAccessSecret()) as SocketTokenPayload;
  if (decoded.tokenType !== "socket" || !decoded.sub) {
    throw new jwt.JsonWebTokenError("Invalid socket token payload");
  }
  return decoded;
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function verifyRefreshTokenHash(
  token: string,
  expectedHash: string
): boolean {
  const candidate = Buffer.from(hashRefreshToken(token), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  if (candidate.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(candidate, expected);
}

function baseCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
  };
}

export function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string
): void {
  const base = baseCookieOptions();
  res.cookie(AUTH_COOKIE_NAMES.ACCESS_TOKEN, accessToken, {
    ...base,
    maxAge: ACCESS_MAX_AGE_MS,
  });
  res.cookie(AUTH_COOKIE_NAMES.REFRESH_TOKEN, refreshToken, {
    ...base,
    maxAge: REFRESH_MAX_AGE_MS,
  });
}

export function clearAuthCookies(res: Response): void {
  const base = baseCookieOptions();
  res.clearCookie(AUTH_COOKIE_NAMES.ACCESS_TOKEN, base);
  res.clearCookie(AUTH_COOKIE_NAMES.REFRESH_TOKEN, base);
}
