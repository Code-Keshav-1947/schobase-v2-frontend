export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Schobase";

export type ApiError = {
  status?: string;
  message?: string;
  statusCode?: number;
};

export type AuthUser = {
  id: string;
  username: string;
  email: string;
  role: string;
  createdAt?: string;
  updatedAt?: string;
  profileId?: string | null;
  schoolId?: string | null;
  schoolName?: string | null;
  classId?: string | null;
};

export class HttpError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

function getErrorMessage(data: unknown, status: number) {
  if (data && typeof data === "object" && "message" in data) {
    const message = (data as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  if (status === 400) return "Invalid request. Please check your input.";
  if (status === 401) return "Your session has expired. Please sign in again.";
  if (status === 403) return "You do not have permission to perform this action.";
  if (status === 404) return "The requested resource was not found.";
  if (status >= 500) return "Server error. Please try again.";
  return `Request failed (${status})`;
}

async function parseResponse<T>(res: Response): Promise<T | null> {
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return (await res.json().catch(() => null)) as T | null;
  }
  const text = await res.text().catch(() => "");
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!headers.has("Accept")) headers.set("Accept", "application/json");

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: "same-origin",
    cache: "no-store",
  });
  const data = await parseResponse<T & ApiError>(res);

  if (!res.ok) {
    throw new HttpError(getErrorMessage(data, res.status), res.status);
  }

  return data as T;
}

let refreshPromise: Promise<boolean> | null = null;

async function refreshSessionInternal(): Promise<boolean> {
  try {
    await request("/api/auth/refresh-token", {
      method: "POST",
      body: JSON.stringify({}),
    });
    return true;
  } catch {
    return false;
  }
}

export async function refreshSession(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!refreshPromise) {
    refreshPromise = refreshSessionInternal().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

function shouldRetryAuth(path: string, opts?: { retry?: boolean }) {
  if (opts?.retry === false) return false;
  if (typeof window === "undefined") return false;
  return !path.startsWith("/api/auth/login") && !path.startsWith("/api/auth/refresh-token") && !path.startsWith("/api/auth/logout");
}

export async function api<T>(
  path: string,
  init: RequestInit = {},
  opts: { retry?: boolean } = { retry: true }
): Promise<T> {
  try {
    return await request<T>(path, init);
  } catch (error) {
    const shouldRetry = shouldRetryAuth(path, opts) && error instanceof HttpError && error.status === 401;
    if (!shouldRetry) throw error;

    const refreshed = await refreshSession();
    if (!refreshed) {
      throw new HttpError("Your session has expired. Please sign in again.", 401);
    }
    return request<T>(path, init);
  }
}

export async function apiAuth<T>(
  path: string,
  init: RequestInit = {},
  opts: { retry?: boolean } = { retry: true }
): Promise<T> {
  return api<T>(path, init, opts);
}

export async function login(identifier: string, password: string) {
  return request<{ accessToken?: string; refreshToken?: string }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ identifier, password }),
  });
}

export async function getMe() {
  return apiAuth<AuthUser>("/api/auth/me");
}

export async function logout() {
  try {
    await request<{ message?: string }>("/api/auth/logout", {
      method: "POST",
      body: JSON.stringify({}),
    });
  } catch {
    // Local session should still be cleared by caller/state reset.
  }
}

