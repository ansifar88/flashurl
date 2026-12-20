const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

if (!API_BASE_URL) {
  throw new Error("NEXT_PUBLIC_API_BASE_URL is not configured");
}

const REFRESH_ENDPOINT = "/api/v1/users/auth/refresh";

export function getApiBaseUrl(): string {
  return API_BASE_URL!.replace(/\/+$/, "");
}

export function getGatewayShortUrl(shortCode: string): string {
  return `${getApiBaseUrl()}/${shortCode}`;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface ApiSuccessResponse<T, M = null> {
  success: true;
  message: string;
  data: T;
  meta: M;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  data: null;
  error?: {
    code?: string;
    details?: unknown;
    requestId?: string;
  };
  meta: null;
}

let refreshPromise: Promise<boolean> | null = null;

function isAuthEndpoint(path: string): boolean {
  return [
    "/api/v1/users/auth/login",
    "/api/v1/users/auth/register",
    "/api/v1/users/auth/refresh",
    "/api/v1/users/auth/logout",
    "/api/v1/users/auth/forgot-password",
    "/api/v1/users/auth/reset-password",
    "/api/v1/users/auth/verify-email",
    "/api/v1/users/register",
  ].some((endpoint) => path.split("?")[0] === endpoint);
}

function notifySessionExpired() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("flashurl:session-expired"));
  }
}

async function performFetch(
  input: string,
  init: RequestInit,
): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }

    throw new ApiError(
      "Unable to reach the FlashURL server. Please check your connection and try again.",
      0,
      "NETWORK_ERROR",
    );
  }
}

async function refreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const response = await performFetch(`${API_BASE_URL}${REFRESH_ENDPOINT}`, {
        method: "POST",
        credentials: "include",
        headers: {
          Accept: "application/json",
        },
      });

      if (response.status === 401 || response.status === 403) {
        notifySessionExpired();
        return false;
      }

      let body: unknown;

      try {
        body = await response.json();
      } catch {
        throw new ApiError(
          "Invalid refresh response from API Gateway",
          response.status,
        );
      }

      if (
        !response.ok ||
        typeof body !== "object" ||
        body === null ||
        !("success" in body) ||
        body.success !== true
      ) {
        const errorBody = body as ApiErrorResponse;

        throw new ApiError(
          errorBody.message ?? "Unable to refresh session",
          response.status,
          errorBody.error?.code,
          errorBody.error?.details,
        );
      }

      return true;
    })().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

async function parseResponse<T, M>(
  response: Response,
): Promise<ApiSuccessResponse<T, M>> {
  let body: unknown;

  try {
    body = await response.json();
  } catch {
    if ([502, 503, 504].includes(response.status)) {
      throw new ApiError(
        "Service is temporarily unavailable. Please try again shortly.",
        response.status,
        "SERVICE_UNAVAILABLE",
      );
    }
    if (response.status === 429) {
      throw new ApiError(
        "Too many requests. Please wait a moment and try again.",
        response.status,
        "RATE_LIMIT_EXCEEDED",
      );
    }
    throw new ApiError(
      response.status >= 500
        ? "An unexpected server error occurred. Please try again."
        : "Unexpected response from server.",
      response.status,
    );
  }

  if (typeof body !== "object" || body === null || !("success" in body)) {
    throw new ApiError("Unexpected response from API Gateway", response.status);
  }

  if (!response.ok || !body.success) {
    const errorBody = body as ApiErrorResponse;

    throw new ApiError(
      errorBody.message ?? "Request failed",
      response.status,
      errorBody.error?.code,
      errorBody.error?.details,
    );
  }

  return body as ApiSuccessResponse<T, M>;
}

export async function apiRequest<T, M = null>(
  path: string,
  options: RequestInit = {},
): Promise<ApiSuccessResponse<T, M>> {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");

  const requestOptions: RequestInit = {
    ...options,
    credentials: "include",
    headers,
  };

  const makeRequest = () =>
    performFetch(`${API_BASE_URL}${path}`, requestOptions);

  let response = await makeRequest();

  if (response.status === 401 && !isAuthEndpoint(path)) {
    const refreshed = await refreshSession();

    if (refreshed) {
      // Retry the original request only once.
      response = await makeRequest();

      // The refreshed token was also rejected.
      if (response.status === 401) {
        notifySessionExpired();
      }
    }
  }

  return parseResponse<T, M>(response);
}

export async function apiRawRequest(
  path: string,
  options: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(options.headers);

  const requestOptions: RequestInit = {
    ...options,
    credentials: "include",
    headers,
  };

  const makeRequest = () =>
    performFetch(`${API_BASE_URL}${path}`, requestOptions);

  let response = await makeRequest();

  if (response.status === 401 && !isAuthEndpoint(path)) {
    const refreshed = await refreshSession();

    if (refreshed) {
      response = await makeRequest();

      if (response.status === 401) {
        notifySessionExpired();
      }
    }
  }

  if (!response.ok) {
    await parseResponse<unknown, null>(response);
  }

  return response;
}
