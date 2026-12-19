import { Platform } from "react-native";
import * as Device from "expo-device";

import { API_BASE_URL } from "./config";
import { tokenStorage } from "./storage";
import { emitSessionExpired } from "./session-event";

let cachedDeviceLabel: string | null = null;

/** Readable name for this phone, so the session list shows it. */
export function getDeviceLabel(): string {
  if (cachedDeviceLabel) return cachedDeviceLabel;
  const os =
    Device.osName?.trim() ||
    (Platform.OS === "ios" ? "iOS" : Platform.OS === "android" ? "Android" : Platform.OS);
  const model = (Device.modelName || Device.deviceName || "").trim();
  cachedDeviceLabel =
    model && model.toLowerCase() !== "unknown"
      ? `SaurinkuData app on ${os} (${model})`
      : `SaurinkuData app on ${os}`;
  return cachedDeviceLabel;
}

export class ApiError extends Error {
  status: number;
  isWrongPin: boolean;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    // Wrong PIN / wrong password is a 403 ForbiddenException — surfaced as a
    // field error, never as a logout. Dead sessions are 401 and handled above.
    this.isWrongPin = status === 403;
  }
}

type Listener = () => void;

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  skipAuth?: boolean;
}

let refreshPromise: Promise<RefreshResult> | null = null;

/** Endpoints that must never trigger the refresh/retry flow */
const AUTH_URLS = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"];

/** Result of a refresh attempt — distinguishes a dead session from a hiccup. */
type RefreshResult =
  | { outcome: "refreshed"; accessToken: string }
  | { outcome: "rejected"; refreshToken: string }
  | { outcome: "unavailable" };

async function refreshAccessToken(): Promise<RefreshResult> {
  // Single-flight: concurrent 401s share one refresh call
  if (!refreshPromise) {
    refreshPromise = (async (): Promise<RefreshResult> => {
      try {
        const refreshToken = tokenStorage.getRefreshToken();
        if (!refreshToken) return { outcome: "unavailable" };

        let res: Response;
        try {
          res = await fetch(`${API_BASE_URL}/auth/refresh`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-client-device": getDeviceLabel(),
            },
            body: JSON.stringify({ refreshToken }),
          });
        } catch {
          // Network error while refreshing — the session may still be valid,
          // so this is a transient failure, not a logout.
          return { outcome: "unavailable" };
        }

        // The server saw our refresh token and rejected it → session is dead.
        if (res.status === 401 || res.status === 403)
          return { outcome: "rejected", refreshToken };

        if (!res.ok) {
          // 5xx / weird status: server-side problem, keep the session.
          return { outcome: "unavailable" };
        }

        const json = await res.json();
        const tokens = json?.data?.tokens;
        if (!tokens?.accessToken || !tokens?.refreshToken)
          return { outcome: "rejected", refreshToken };
        tokenStorage.setTokens(tokens.accessToken, tokens.refreshToken);
        return { outcome: "refreshed", accessToken: tokens.accessToken as string };
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

export async function request<T = unknown>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = "GET", body, headers = {}, skipAuth = false } = options;

  const requestHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    "x-client-device": getDeviceLabel(),
    ...headers,
  };

  if (!skipAuth) {
    const accessToken = tokenStorage.getAccessToken();
    if (accessToken) requestHeaders.Authorization = `Bearer ${accessToken}`;
  }

  const doFetch = (): Promise<Response> =>
          fetch(`${API_BASE_URL}${path}`, {
            method,
            headers: requestHeaders,
            body: body !== undefined ? JSON.stringify(body) : undefined,
          });

  let res = await doFetch();

  // 401 on a non-auth endpoint → try one refresh, then retry the original call
  const isAuthUrl = AUTH_URLS.some((u) => path.includes(u));
  if (res.status === 401 && !isAuthUrl && !skipAuth) {
    const refresh = await refreshAccessToken();
    if (refresh.outcome === "refreshed") {
      requestHeaders.Authorization = `Bearer ${refresh.accessToken}`;
      res = await doFetch();
    } else if (refresh.outcome === "rejected") {
      // The server explicitly rejected the refresh token — the session is
      // genuinely dead. Only clear/announce it if that token is still the
      // current one: a login while this request was in flight may have
      // already rotated tokens, and clearing those would kill a live session.
      if (tokenStorage.getRefreshToken() === refresh.refreshToken) {
        tokenStorage.clear();
        emitSessionExpired();
      }
    } else {
      // Transient failure (offline / server down / no token stored): do NOT
      // log the user out — throw so React Query surfaces a normal error.
      throw new ApiError(
        "You appear to be offline. Check your connection and try again.",
        0,
      );
    }
  }

  if (!res.ok) {
    let message = "An error occurred";
    try {
      const json = await res.json();
      const msg = json?.message;
      if (Array.isArray(msg)) message = msg[0];
      else if (typeof msg === "string") message = msg;
    } catch {
      // non-JSON error body
    }
    throw new ApiError(message, res.status);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T = unknown>(path: string, headers?: Record<string, string>) =>
    request<T>(path, { method: "GET", headers }),
  post: <T = unknown>(
    path: string,
    body?: unknown,
    headers?: Record<string, string> | string,
  ) =>
    request<T>(path, {
      method: "POST",
      body,
      headers:
        typeof headers === "string"
          ? { "idempotency-key": headers }
          : headers,
    }),
  patch: <T = unknown>(path: string, body?: unknown, headers?: Record<string, string>) =>
    request<T>(path, { method: "PATCH", body, headers }),
  delete: <T = unknown>(path: string, headers?: Record<string, string>) =>
    request<T>(path, { method: "DELETE", headers }),
};

export function getApiError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "An unexpected error occurred";
}