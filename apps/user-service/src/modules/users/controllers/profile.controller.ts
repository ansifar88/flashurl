import type { Request, Response, NextFunction } from "express";
import { AppError, ErrorCode } from "@flashurl/errors";
import { createSuccessResponse } from "@flashurl/contracts";
import { env } from "../../../config/env";
import { findUserById } from "../repositories/user.repository";
import {
  changeUserPassword,
  deactivateUserAccount,
  updateUserProfile,
} from "../services/user.service";
import {
  listUserSessions,
  revokeUserSession,
} from "../../auth/services/auth.service";
import {
  clearAuthCookies,
  extractRequestMetadata,
  setAuthCookies,
} from "../../auth/utils/cookies";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function profileController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = res.locals.userId as string;

    const user = await findUserById(userId);

    if (!user || !user.isActive) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }

    res.status(200).json(
      createSuccessResponse("Profile retrieved successfully", {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        emailVerifiedAt: user.emailVerifiedAt,
        createdAt: user.createdAt,
      }),
    );
  } catch (error) {
    next(error);
  }
}

export async function updateProfileController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = res.locals.userId as string;
    const updated = await updateUserProfile(userId, req.body);

    res
      .status(200)
      .json(createSuccessResponse("Profile updated successfully", updated));
  } catch (error) {
    next(error);
  }
}

export async function changePasswordController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = res.locals.userId as string;
    const refreshToken = req.cookies?.[env.REFRESH_TOKEN_COOKIE_NAME];
    const metadata = extractRequestMetadata(req);

    const tokens = await changeUserPassword(
      userId,
      req.body,
      typeof refreshToken === "string" ? refreshToken : undefined,
      metadata,
    );

    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    res
      .status(200)
      .json(
        createSuccessResponse(
          "Password updated and other sessions signed out",
          null,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function listSessionsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = res.locals.userId as string;
    const refreshToken = req.cookies?.[env.REFRESH_TOKEN_COOKIE_NAME];

    const sessions = await listUserSessions(
      userId,
      typeof refreshToken === "string" ? refreshToken : undefined,
    );

    res
      .status(200)
      .json(createSuccessResponse("Active sessions retrieved", sessions));
  } catch (error) {
    next(error);
  }
}

export async function revokeSessionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = res.locals.userId as string;
    const sessionId = req.params.sessionId;

    if (typeof sessionId !== "string" || !UUID_REGEX.test(sessionId)) {
      throw new AppError(ErrorCode.SESSION_NOT_FOUND);
    }

    const refreshToken = req.cookies?.[env.REFRESH_TOKEN_COOKIE_NAME];
    const result = await revokeUserSession(
      userId,
      sessionId,
      typeof refreshToken === "string" ? refreshToken : undefined,
    );

    if (result.revokedCurrent) {
      clearAuthCookies(res);
    }

    res
      .status(200)
      .json(createSuccessResponse("Session revoked successfully", result));
  } catch (error) {
    next(error);
  }
}

export async function deleteAccountController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = res.locals.userId as string;
    const accessToken = res.locals.accessToken as string | undefined;

    await deactivateUserAccount(userId, req.body.password, accessToken);
    clearAuthCookies(res);

    res
      .status(200)
      .json(createSuccessResponse("Account deactivated successfully", null));
  } catch (error) {
    next(error);
  }
}
