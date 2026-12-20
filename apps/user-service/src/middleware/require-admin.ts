import type { RequestHandler } from "express";
import { AppError, ErrorCode } from "@flashurl/errors";
import { findUserById } from "../modules/users/repositories/user.repository";

export const requireAdmin: RequestHandler = async (_req, res, next) => {
  try {
    const userId = res.locals.userId;

    if (typeof userId !== "string" || !userId) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }

    const user = await findUserById(userId);
    if (!user || !user.isActive) {
      throw new AppError(ErrorCode.UNAUTHORIZED);
    }

    if (user.role !== "admin") {
      throw new AppError(ErrorCode.FORBIDDEN);
    }

    res.locals.userRole = user.role;
    res.locals.adminUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    };

    next();
  } catch (error) {
    next(error);
  }
};
