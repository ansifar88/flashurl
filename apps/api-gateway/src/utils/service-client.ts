import { ErrorCode } from "@flashurl/errors";

export class ServiceClientError extends Error {
  constructor(
    message: string,
    public readonly code: ErrorCode,
  ) {
    super(message);

    this.name = "ServiceClientError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

interface ServiceRequestOptions {
  serviceName: "URL Service" | "Analytics Service" | "User Service";
  baseUrl: string;
  path: string;
  cookie?: string;
  timeoutMs?: number;
}

export async function getServiceData<T>(
  options: ServiceRequestOptions,
): Promise<T> {
  const { serviceName, baseUrl, path, cookie, timeoutMs = 10_000 } = options;

  const url = `${baseUrl.replace(/\/+$/, "")}${path}`;

  let response: Response;

  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        ...(cookie ? { Cookie: cookie } : {}),
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "TimeoutError";

    throw new ServiceClientError(
      `${serviceName} ${isTimeout ? "request timed out" : "is unavailable"}`,
      isTimeout
        ? ErrorCode.UPSTREAM_SERVICE_TIMEOUT
        : ErrorCode.UPSTREAM_SERVICE_UNAVAILABLE,
    );
  }

  if (!response.ok) {
    throw new ServiceClientError(
      `${serviceName} returned HTTP ${response.status}`,
      ErrorCode.UPSTREAM_SERVICE_UNAVAILABLE,
    );
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ServiceClientError(
      `${serviceName} returned invalid JSON`,
      serviceName === "URL Service"
        ? ErrorCode.URL_SERVICE_INVALID_RESPONSE
        : ErrorCode.UPSTREAM_SERVICE_UNAVAILABLE,
    );
  }
}
