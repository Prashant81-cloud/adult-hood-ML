import { NextResponse, type NextRequest } from "next/server";
import {
  AUTH_COOKIE_NAMES,
  ROLE_PORTAL_PATHS,
  USER_ROLES,
  type ApiResponse,
  type AuthSessionData,
  type PublicUser,
} from "@adulthood/shared";

const API_BASE_URL = (
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:5000"
).replace(/\/+$/, "");

const PORTAL_PATHS = USER_ROLES.map((role) => ROLE_PORTAL_PATHS[role]);
const AUTH_PAGES = new Set(["/login"]);
const PASSWORD_CHANGE_PATH = "/change-password";

async function verifySessionWithApi(
  request: NextRequest
): Promise<{ user: PublicUser | null; status: number }> {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) {
    return { user: null, status: 401 };
  }

  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
      method: "GET",
      headers: { Cookie: cookieHeader },
      cache: "no-store",
    });

    if (!res.ok) {
      return { user: null, status: res.status };
    }

    const body = (await res.json()) as ApiResponse<AuthSessionData>;
    if (!body.success) {
      return { user: null, status: 401 };
    }

    return { user: body.data.user, status: 200 };
  } catch (err) {
    console.error("Proxy auth verification error:", API_BASE_URL, err);
    return { user: null, status: 503 };
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isPortalRoute = PORTAL_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isAuthPage = AUTH_PAGES.has(pathname);
  const isPasswordChangePage = pathname === PASSWORD_CHANGE_PATH;

  if (!isPortalRoute && !isAuthPage && !isPasswordChangePage) {
    return NextResponse.next();
  }

  const hasAccessCookie = Boolean(
    request.cookies.get(AUTH_COOKIE_NAMES.ACCESS_TOKEN)?.value
  );
  const hasRefreshCookie = Boolean(
    request.cookies.get(AUTH_COOKIE_NAMES.REFRESH_TOKEN)?.value
  );

  if (isAuthPage) {
    if (!hasAccessCookie) {
      return NextResponse.next();
    }

    const { user } = await verifySessionWithApi(request);
    if (user) {
      if (user.mustChangePassword) {
        return NextResponse.redirect(
          new URL(PASSWORD_CHANGE_PATH, request.url)
        );
      }
      return NextResponse.redirect(
        new URL(ROLE_PORTAL_PATHS[user.role], request.url)
      );
    }

    return NextResponse.next();
  }

  if (isPasswordChangePage) {
    if (!hasAccessCookie && !hasRefreshCookie) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", PASSWORD_CHANGE_PATH);
      return NextResponse.redirect(loginUrl);
    }

    if (hasAccessCookie) {
      const { user, status } = await verifySessionWithApi(request);
      if (user) {
        return NextResponse.next();
      }
      if (status === 401 && hasRefreshCookie) {
        return NextResponse.next();
      }
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", PASSWORD_CHANGE_PATH);
      return NextResponse.redirect(loginUrl);
    }

    return NextResponse.next();
  }

  if (!hasAccessCookie && !hasRefreshCookie) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (hasAccessCookie) {
    const { user, status } = await verifySessionWithApi(request);

    if (user) {
      if (user.mustChangePassword) {
        return NextResponse.redirect(
          new URL(PASSWORD_CHANGE_PATH, request.url)
        );
      }

      const allowedPortal = ROLE_PORTAL_PATHS[user.role];
      const isAllowedRoute =
        pathname === allowedPortal || pathname.startsWith(`${allowedPortal}/`);

      if (!isAllowedRoute) {
        return NextResponse.redirect(new URL(allowedPortal, request.url));
      }

      return NextResponse.next();
    }

    if (status === 401 && hasRefreshCookie) {
      // Allow client-side refresh recovery in PortalsLayout when access token expired.
      return NextResponse.next();
    }

    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Only refresh token cookie is present: let PortalsLayout trigger refresh recovery.
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/login",
    "/change-password",
    "/senior/:path*",
    "/personnel/:path*",
    "/volunteer/:path*",
    "/admin/:path*",
  ],
};
