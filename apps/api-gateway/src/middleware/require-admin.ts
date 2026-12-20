import type { RequestHandler } from "express";
import { ErrorCode } from "@flashurl/errors";
import { env } from "../config/env";
import { sendGatewayError } from "../utils/gateway-error";

export const requireAdmin: RequestHandler = async (req, res, next) => {
  const requestId = res.locals.requestId ?? "unknown";
  const cookie = req.headers.cookie;
  const userId = res.locals.userId as string | undefined;

  if (!cookie || !userId) {
    sendGatewayError(res, ErrorCode.UNAUTHORIZED, requestId);
    return;
  }

  try {
    const baseUrl = env.USER_SERVICE_URL.replace(/\/+$/, "");
    const response = await fetch(`${baseUrl}/internal/users/me/role`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Cookie: cookie,
      },
      signal: AbortSignal.timeout(5_000),
    });

    if (response.status === 401) {
      sendGatewayError(res, ErrorCode.UNAUTHORIZED, requestId);
      return;
    }

    if (!response.ok) {
      sendGatewayError(res, ErrorCode.UPSTREAM_SERVICE_UNAVAILABLE, requestId);
      return;
    }

    const body = (await response.json()) as {
      success?: boolean;
      data?: { userId?: string; role?: string };
    };

    if (!body?.success || !body.data || body.data.userId !== userId) {
      sendGatewayError(res, ErrorCode.UPSTREAM_SERVICE_UNAVAILABLE, requestId);
      return;
    }

    if (body.data.role !== "admin") {
      sendGatewayError(res, ErrorCode.FORBIDDEN, requestId);
      return;
    }

    res.locals.userRole = "admin";
    next();
  } catch {
    sendGatewayError(res, ErrorCode.UPSTREAM_SERVICE_UNAVAILABLE, requestId);
  }
};
