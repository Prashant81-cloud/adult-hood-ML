import type { ApiErrorResponse, ApiResponse } from "@adulthood/shared";

// Use same-origin relative URLs in the browser so Next.js rewrites keep
// HTTP-only auth cookies first-party when web and API are on different hosts.
const API_BASE_URL =
  typeof window !== "undefined"
    ? ""
    : (
        process.env.API_URL ??
        process.env.NEXT_PUBLIC_API_URL ??
        "http://localhost:5000"
      ).replace(/\/+$/, "");

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly errors?: Record<string, string[]>;

  constructor(
    status: number,
    message: string,
    code?: string,
    errors?: Record<string, string[]>
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

let inFlightRefresh: Promise<boolean> | null = null;

async function attemptSessionRefresh(): Promise<boolean> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

const SKIP_REFRESH_PATHS = new Set([
  "/api/auth/login",
  "/api/auth/refresh",
  "/api/auth/logout",
]);

export interface ApiRequestOptions extends RequestInit {
  skipAutoRefresh?: boolean;
}

export async function apiFetch<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { skipAutoRefresh = false, headers, ...rest } = options;

  const requestInit: RequestInit = {
    ...rest,
    credentials: "include",
    headers: {
      ...(rest.body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
  };

  let response = await fetch(`${API_BASE_URL}${path}`, requestInit);

  if (
    response.status === 401 &&
    !skipAutoRefresh &&
    !SKIP_REFRESH_PATHS.has(path)
  ) {
    const refreshed = await attemptSessionRefresh();
    if (refreshed) {
      response = await fetch(`${API_BASE_URL}${path}`, requestInit);
    }
  }

  const body = (await response.json().catch(() => null)) as
    | ApiResponse<T>
    | null;

  if (!response.ok || !body || !body.success) {
    const errBody = body as ApiErrorResponse | null;
    throw new ApiClientError(
      response.status,
      errBody?.message ?? "Request failed",
      errBody?.code,
      errBody?.errors
    );
  }

  return body.data;
}
