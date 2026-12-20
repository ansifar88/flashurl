import type { Request, Response, NextFunction } from "express";
import { createSuccessResponse } from "@flashurl/contracts";
import { env } from "../../../config/env";
import { logoutSession } from "../services/auth.service";
import { clearAuthCookies } from "../utils/cookies";

export async function logoutController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const refreshToken = req.cookies?.[env.REFRESH_TOKEN_COOKIE_NAME];
    await logoutSession(
      typeof refreshToken === "string" ? refreshToken : undefined,
    );
    clearAuthCookies(res);
    res
      .status(200)
      .json(createSuccessResponse("Logged out successfully", null));
  } catch (error) {
    next(error);
  }
}
