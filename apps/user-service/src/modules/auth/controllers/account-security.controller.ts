import type { Request, Response, NextFunction } from "express";
import { AppError, ErrorCode } from "@flashurl/errors";
import { createSuccessResponse } from "@flashurl/contracts";
import {
  logoutAllUserSessions,
  requestPasswordReset,
  resendVerificationEmail,
  resetPasswordWithToken,
  verifyEmailToken,
} from "../services/auth.service";
import { clearAuthCookies } from "../utils/cookies";

export async function logoutAllController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = res.locals.userId as string;
    if (!userId) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }

    await logoutAllUserSessions(userId);
    clearAuthCookies(res);

    res
      .status(200)
      .json(createSuccessResponse("Signed out of all devices", null));
  } catch (error) {
    next(error);
  }
}

export async function forgotPasswordController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await requestPasswordReset(req.body.email);

    res
      .status(200)
      .json(
        createSuccessResponse(
          "If an account with that email exists, a password reset link has been sent.",
          null,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function resetPasswordController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await resetPasswordWithToken(req.body.token, req.body.newPassword);
    clearAuthCookies(res);

    res
      .status(200)
      .json(
        createSuccessResponse(
          "Password has been reset successfully. Please sign in.",
          null,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function verifyEmailController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await verifyEmailToken(req.body.token);

    res
      .status(200)
      .json(createSuccessResponse("Email verified successfully", result));
  } catch (error) {
    next(error);
  }
}

export async function resendVerificationController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = res.locals.userId as string;
    if (!userId) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }

    await resendVerificationEmail(userId);

    res
      .status(200)
      .json(createSuccessResponse("Verification email sent", null));
  } catch (error) {
    next(error);
  }
}
