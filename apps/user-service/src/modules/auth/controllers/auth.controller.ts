import type { Request, Response, NextFunction } from "express";
import { createSuccessResponse } from "@flashurl/contracts";
import { loginUser } from "../services/auth.service";
import {
  extractRequestMetadata,
  setAuthCookies,
} from "../utils/cookies";

export async function loginController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const metadata = extractRequestMetadata(req);
    const result = await loginUser(req.body, metadata);

    setAuthCookies(res, result.accessToken, result.refreshToken);

    res.status(200).json(
      createSuccessResponse("Login successful", {
        user: result.user,
      }),
    );
  } catch (error) {
    next(error);
  }
}
