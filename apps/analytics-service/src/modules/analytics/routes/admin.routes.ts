import { Router } from "express";
import { authenticate } from "../../../middleware/auth.middleware";
import { requireAdmin } from "../../../middleware/require-admin";
import {
  getAdminAnalyticsOverviewController,
  getAdminBulkUrlClicksController,
  getAdminBulkUserClicksController,
  getAdminTopUrlsController,
  getAdminTopUsersController,
  getAdminTrafficController,
  getAdminUserAnalyticsController,
} from "../controllers/admin.controller";

const adminRouter = Router();

// Every route below requires a valid access token and admin role.
adminRouter.use(authenticate);
adminRouter.use(requireAdmin);

adminRouter.get("/overview", getAdminAnalyticsOverviewController);
adminRouter.get("/traffic", getAdminTrafficController);
adminRouter.get("/top-urls", getAdminTopUrlsController);
adminRouter.get("/top-users", getAdminTopUsersController);
adminRouter.get("/bulk-url-clicks", getAdminBulkUrlClicksController);
adminRouter.get("/bulk-user-clicks", getAdminBulkUserClicksController);
adminRouter.get("/users/:userId", getAdminUserAnalyticsController);

export { adminRouter };