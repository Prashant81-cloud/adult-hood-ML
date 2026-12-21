import { cookies } from "next/headers";
import {
  AUTH_COOKIE_NAMES,
  type ApiResponse,
  type AuthSessionData,
  type PublicUser,
} from "@adulthood/shared";

const SERVER_API_BASE_URL = (
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:5000"
).replace(/\/+$/, "");

export interface ServerSessionCheck {
  user: PublicUser | null;
  hasRefreshCookie: boolean;
}

export async function getServerSession(): Promise<ServerSessionCheck> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(AUTH_COOKIE_NAMES.ACCESS_TOKEN)?.value;
  const refreshToken = cookieStore.get(AUTH_COOKIE_NAMES.REFRESH_TOKEN)?.value;
  const hasRefreshCookie = Boolean(refreshToken);

  if (!accessToken) {
    return { user: null, hasRefreshCookie };
  }

  try {
    const cookieHeader = cookieStore
      .getAll()
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");

    const res = await fetch(`${SERVER_API_BASE_URL}/api/auth/me`, {
      method: "GET",
      headers: {
        Cookie: cookieHeader,
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return { user: null, hasRefreshCookie };
    }

    const payload = (await res.json()) as ApiResponse<AuthSessionData>;
    if (!payload.success) {
      return { user: null, hasRefreshCookie };
    }

    return { user: payload.data.user, hasRefreshCookie };
  } catch {
    return { user: null, hasRefreshCookie };
  }
}
