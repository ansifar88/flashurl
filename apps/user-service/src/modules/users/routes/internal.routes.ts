
import { Router } from "express";

import { authenticate } from "../../../middleware/authenticate";
import { requireAdmin } from "../../../middleware/require-admin";
import { handleGetUserRole } from "../controllers/user-role.controller";
import {
  createAuditLogInternalController,
  getUsersBatchSummaryController,
} from "../../admin/controllers/admin.controller";

const internalRouter = Router();

internalRouter.get(
  "/users/me/role",
  authenticate,
  handleGetUserRole,
);

internalRouter.get(
  "/admin/users/summary",
  authenticate,
  requireAdmin,
  getUsersBatchSummaryController,
);

internalRouter.post(
  "/admin/audit-logs",
  authenticate,
  requireAdmin,
  createAuditLogInternalController,
);

export { internalRouter };
