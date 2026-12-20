import { Router } from "express";

import { authenticate } from "../../../middleware/authenticate";
import { handleVerifyUrlOwnership } from "../controllers/ownership.controller";
import { requireAdmin } from "../../../middleware/require-admin";
import { handleGetUrlStatistics } from "../controllers/url-statistics.controller";
import { deactivateAllUrlsForUser } from "../services/url.service";
import { createSuccessResponse } from "@flashurl/contracts";
import { AppError, ErrorCode } from "@flashurl/errors";

const internalRouter = Router();

internalRouter.get(
  "/urls/:shortCode/ownership",
  authenticate,
  handleVerifyUrlOwnership,
);

internalRouter.post(
  "/urls/user-deactivated",
  authenticate,
  async (_req, res, next) => {
    try {
      const userId = res.locals.userId;
      if (typeof userId !== "string" || !userId) {
        throw new AppError(ErrorCode.UNAUTHORIZED);
      }

      const result = await deactivateAllUrlsForUser(userId);
      res
        .status(200)
        .json(createSuccessResponse("User URLs deactivated", result));
    } catch (error) {
      next(error);
    }
  },
);

internalRouter.get(
  "/admin/urls/stats",
  authenticate,
  requireAdmin,
  handleGetUrlStatistics,
);
export { internalRouter };