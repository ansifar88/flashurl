export const ErrorCode = {
  // Common
  INTERNAL_SERVER_ERROR: "INTERNAL_SERVER_ERROR",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  RATE_LIMIT_EXCEEDED: "RATE_LIMIT_EXCEEDED",
  API_ROUTE_NOT_FOUND: "API_ROUTE_NOT_FOUND",
  RATE_LIMITER_UNAVAILABLE: "RATE_LIMITER_UNAVAILABLE",
  UPSTREAM_SERVICE_UNAVAILABLE: "UPSTREAM_SERVICE_UNAVAILABLE",
  UPSTREAM_SERVICE_TIMEOUT: "UPSTREAM_SERVICE_TIMEOUT",
  ANALYTICS_NOT_IMPLEMENTED: "ANALYTICS_NOT_IMPLEMENTED",
  PAYLOAD_TOO_LARGE: "PAYLOAD_TOO_LARGE",

  // URL Service
  URL_NOT_FOUND: "URL_NOT_FOUND",
  URL_EXPIRED: "URL_EXPIRED",
  URL_INACTIVE: "URL_INACTIVE",
  URL_ALREADY_ACTIVE: "URL_ALREADY_ACTIVE",
  INVALID_SHORT_CODE: "INVALID_SHORT_CODE",
  ALIAS_ALREADY_EXISTS: "ALIAS_ALREADY_EXISTS",
  ALIAS_RESERVED: "ALIAS_RESERVED",
  UNSAFE_DESTINATION_URL: "UNSAFE_DESTINATION_URL",

  // Redirect Service
  URL_SERVICE_UNAVAILABLE: "URL_SERVICE_UNAVAILABLE",
  URL_SERVICE_TIMEOUT: "URL_SERVICE_TIMEOUT",
  URL_SERVICE_INVALID_RESPONSE: "URL_SERVICE_INVALID_RESPONSE",

  // User Service
  USER_NOT_FOUND: "USER_NOT_FOUND",
  INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
  INVALID_CURRENT_PASSWORD: "INVALID_CURRENT_PASSWORD",
  INVALID_OR_EXPIRED_TOKEN: "INVALID_OR_EXPIRED_TOKEN",
  EMAIL_ALREADY_VERIFIED: "EMAIL_ALREADY_VERIFIED",
  SESSION_NOT_FOUND: "SESSION_NOT_FOUND",
  ACCOUNT_INACTIVE: "ACCOUNT_INACTIVE",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  EMAIL_ALREADY_EXISTS: "EMAIL_ALREADY_EXISTS",

  SHORT_CODE_GENERATION_FAILED: "SHORT_CODE_GENERATION_FAILED",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export const ERROR_DEFINITIONS: Record<
  ErrorCode,
  { message: string; statusCode: number }
> = {
  INTERNAL_SERVER_ERROR: {
    message: "An unexpected error occurred",
    statusCode: 500,
  },
  VALIDATION_ERROR: {
    message: "Request validation failed",
    statusCode: 400,
  },
  RATE_LIMIT_EXCEEDED: {
    message: "Too many requests",
    statusCode: 429,
  },
  API_ROUTE_NOT_FOUND: {
    message: "API route not found",
    statusCode: 404,
  },
  URL_NOT_FOUND: {
    message: "Short URL not found",
    statusCode: 404,
  },
  URL_EXPIRED: {
    message: "Short URL has expired",
    statusCode: 410,
  },
  URL_INACTIVE: {
    message: "Short URL is inactive",
    statusCode: 410,
  },
  URL_ALREADY_ACTIVE: {
    message: "Short URL is already active",
    statusCode: 409,
  },
  INVALID_SHORT_CODE: {
    message: "Invalid short code",
    statusCode: 400,
  },
  ALIAS_ALREADY_EXISTS: {
    message: "This custom alias is already in use",
    statusCode: 409,
  },
  ALIAS_RESERVED: {
    message: "This custom alias is reserved and cannot be used",
    statusCode: 400,
  },
  UNSAFE_DESTINATION_URL: {
    message: "Destination URL targets a restricted or private network address",
    statusCode: 400,
  },
  USER_NOT_FOUND: {
    message: "User not found",
    statusCode: 404,
  },
  INVALID_CREDENTIALS: {
    message: "Invalid email or password",
    statusCode: 401,
  },
  INVALID_CURRENT_PASSWORD: {
    message: "Current password is incorrect",
    statusCode: 403,
  },
  INVALID_OR_EXPIRED_TOKEN: {
    message: "Verification or reset token is invalid or has expired",
    statusCode: 400,
  },
  EMAIL_ALREADY_VERIFIED: {
    message: "Email address is already verified",
    statusCode: 409,
  },
  SESSION_NOT_FOUND: {
    message: "Session not found",
    statusCode: 404,
  },
  ACCOUNT_INACTIVE: {
    message: "Account is deactivated",
    statusCode: 403,
  },
  UNAUTHORIZED: {
    message: "Authentication required",
    statusCode: 401,
  },
  FORBIDDEN: {
    message: "You do not have permission to perform this action",
    statusCode: 403,
  },
  SHORT_CODE_GENERATION_FAILED: {
    message: "Unable to generate a unique short code",
    statusCode: 500,
  },
  URL_SERVICE_UNAVAILABLE: {
    message: "URL Service is temporarily unavailable",
    statusCode: 503,
  },
  URL_SERVICE_TIMEOUT: {
    message: "URL Service request timed out",
    statusCode: 504,
  },
  URL_SERVICE_INVALID_RESPONSE: {
    message: "Invalid response from URL Service",
    statusCode: 502,
  },
  EMAIL_ALREADY_EXISTS: {
    message: "An account with this email already exists",
    statusCode: 409,
  },
  RATE_LIMITER_UNAVAILABLE: {
    message: "Request protection is temporarily unavailable",
    statusCode: 503,
  },
  UPSTREAM_SERVICE_UNAVAILABLE: {
    message: "An upstream service is temporarily unavailable",
    statusCode: 502,
  },

  UPSTREAM_SERVICE_TIMEOUT: {
    message: "An upstream service request timed out",
    statusCode: 504,
  },

  ANALYTICS_NOT_IMPLEMENTED: {
    message: "Analytics API is not available yet",
    statusCode: 501,
  },
  PAYLOAD_TOO_LARGE: {
    message: "Request body exceeds the allowed size",
    statusCode: 413,
  },
};
