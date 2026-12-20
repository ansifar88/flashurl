import type { Request, Response, NextFunction } from "express";
import { AppError, ErrorCode } from "@flashurl/errors";
import { createSuccessResponse } from "@flashurl/contracts";

import { env } from "../../../config/env";
import { refreshUserSession } from "../services/auth.service";
import {
  extractRequestMetadata,
  setAuthCookies,
} from "../utils/cookies";

export async function refreshController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const refreshToken = req.cookies?.[env.REFRESH_TOKEN_COOKIE_NAME];

    if (!refreshToken || typeof refreshToken !== "string") {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }

    const metadata = extractRequestMetadata(req);
    const result = await refreshUserSession(refreshToken, metadata);

    setAuthCookies(res, result.accessToken, result.refreshToken);

    res
      .status(200)
      .json(createSuccessResponse("Session refreshed successfully", null));
  } catch (error) {
    next(error);
  }
}
