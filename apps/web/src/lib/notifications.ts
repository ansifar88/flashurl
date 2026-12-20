import { toast } from "sonner";
import { ApiError } from "@/lib/api/client";

const UNSAFE_ERROR_PATTERN =
  /(\bSELECT\b|\bINSERT\b|\bUPDATE\b|\bDELETE\b|\bFROM\b.*\bWHERE\b|SyntaxError|TypeError|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|\bat\s+[A-Za-z0-9_.$]+\s+\(|node_modules\/)/i;

function sanitizeServerMessage(message: string | undefined): string | null {
  if (!message) return null;
  const trimmed = message.trim();
  if (!trimmed || UNSAFE_ERROR_PATTERN.test(trimmed)) return null;
  return trimmed.length > 220 ? `${trimmed.slice(0, 217)}...` : trimmed;
}

function extractValidationDetail(details: unknown): string | null {
  if (!Array.isArray(details) || details.length === 0) return null;
  const first = details[0];
  if (
    typeof first === "object" &&
    first !== null &&
    "message" in first &&
    typeof (first as { message?: unknown }).message === "string"
  ) {
    return sanitizeServerMessage((first as { message: string }).message);
  }
  return null;
}

export function getUserFacingErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  if (error instanceof ApiError) {
    if (error.status === 0 || error.code === "NETWORK_ERROR") {
      return "Unable to reach the FlashURL server. Please check your connection and try again.";
    }

    if ([502, 503, 504].includes(error.status)) {
      return "Service is temporarily unavailable. Please try again shortly.";
    }

    if (error.status >= 500) {
      return "An unexpected server error occurred. Please try again.";
    }

    const detailMsg = extractValidationDetail(error.details);
    const serverMsg = sanitizeServerMessage(error.message);

    if ((error.status === 400 || error.status === 422) && detailMsg) {
      return detailMsg;
    }

    if (serverMsg) {
      return serverMsg;
    }

    switch (error.status) {
      case 400:
      case 422:
        return "Please review your input and try again.";
      case 401:
        return "Authentication required. Please sign in.";
      case 403:
        return "You do not have permission to perform this action.";
      case 404:
        return "The requested resource could not be found.";
      case 409:
        return "This action conflicts with an existing record.";
      case 429:
        return "Too many requests. Please wait a moment and try again.";
      default:
        return fallback;
    }
  }

  if (error instanceof Error) {
    return sanitizeServerMessage(error.message) ?? fallback;
  }

  return fallback;
}

export const notify = {
  success(message: string, id?: string) {
    toast.success(message, id ? { id } : undefined);
  },
  error(message: string, id?: string) {
    toast.error(message, id ? { id } : undefined);
  },
  warning(message: string, id?: string) {
    toast.warning(message, id ? { id } : undefined);
  },
  info(message: string, id?: string) {
    toast.info(message, id ? { id } : undefined);
  },
};

export function notifyApiError(
  error: unknown,
  fallback: string,
  id?: string,
): string {
  const message = getUserFacingErrorMessage(error, fallback);
  notify.error(message, id);
  return message;
}
