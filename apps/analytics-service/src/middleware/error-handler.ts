
import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { AppError, ErrorCode } from "@flashurl/errors";
import { createErrorResponse } from "@flashurl/contracts";

export const errorHandler: ErrorRequestHandler = (
  error,
  req,
  res,
  next,
) => {
  if (res.headersSent) {
    return next(error);
  }

  const requestId = res.locals.requestId ?? "unknown";

  let statusCode = 500;
  let code: ErrorCode = ErrorCode.INTERNAL_SERVER_ERROR;
  let message = "An unexpected error occurred";
  let details: unknown | null = null;

  const parserError = error as { type?: string };

  if (parserError.type === "entity.too.large") {
    statusCode = 413;
    code = ErrorCode.PAYLOAD_TOO_LARGE;
    message = "Request body exceeds the allowed size";
  } else if (parserError.type === "entity.parse.failed") {
    statusCode = 400;
    code = ErrorCode.VALIDATION_ERROR;
    message = "Invalid JSON request body";
  } else if (error instanceof ZodError) {
    statusCode = 400;
    code = ErrorCode.VALIDATION_ERROR;
    message = "Request validation failed";
    details = error.flatten().fieldErrors;
  } else if (error instanceof AppError) {
    statusCode = error.statusCode;
    code = error.code;
    message = error.message;
  } else {
  if (error instanceof Error) {
  const dbError = error as Error & {
    original?: {
      code?: string;
      errno?: number;
      sqlMessage?: string;
      sql?: string;
    };
    parent?: {
      code?: string;
      errno?: number;
      sqlMessage?: string;
    };
  };

  console.error("Analytics database error:", {
    name: dbError.name,
    message: dbError.message,
    code: dbError.original?.code,
    errno: dbError.original?.errno,
    sqlMessage: dbError.original?.sqlMessage,
    sql: dbError.original?.sql,
  });
}
  }

  res.locals.errorCode = code;

  res.status(statusCode).json(
    createErrorResponse({
      message,
      code,
      requestId,
      details,
    }),
  );
};
