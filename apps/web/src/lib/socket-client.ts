"use client";

import { io, type Socket } from "socket.io-client";
import { apiFetch } from "./api-client";

const SOCKET_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000"
).replace(/\/+$/, "");

const TOKEN_CACHE_TTL_MS = 60_000;

let cachedToken: { value: string; expiresAt: number } | null = null;
let inFlightTokenRequest: Promise<string | null> | null = null;

async function fetchSocketToken(forceRefresh = false): Promise<string | null> {
  const now = Date.now();
  if (!forceRefresh && cachedToken && cachedToken.expiresAt > now) {
    return cachedToken.value;
  }

  if (inFlightTokenRequest) {
    return inFlightTokenRequest;
  }

  inFlightTokenRequest = apiFetch<{ token: string }>("/api/auth/socket-token", {
    method: "GET",
  })
    .then((data) => {
      cachedToken = {
        value: data.token,
        expiresAt: Date.now() + TOKEN_CACHE_TTL_MS,
      };
      return data.token;
    })
    .catch(() => null)
    .finally(() => {
      inFlightTokenRequest = null;
    });

  return inFlightTokenRequest;
}

/**
 * Creates a Socket.IO client authenticated via a short-lived token fetched
 * through the same-origin API proxy, while also sending credentials for
 * local/same-origin cookie-based deployments.
 */
export function createAppSocket(): Socket {
  let hasFailedOnce = false;

  const socket = io(SOCKET_URL, {
    withCredentials: true,
    transports: ["websocket", "polling"],
    auth: (cb) => {
      const shouldForceRefresh = hasFailedOnce;
      hasFailedOnce = false;
      void fetchSocketToken(shouldForceRefresh).then((token) => {
        cb(token ? { token } : {});
      });
    },
  });

  socket.on("connect_error", () => {
    cachedToken = null;
    hasFailedOnce = true;
  });

  return socket;
}
