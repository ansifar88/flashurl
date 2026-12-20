import { Router } from "express";
import { authenticate } from "../../../middleware/authenticate";
import { requireAdmin } from "../../../middleware/require-admin";
import {
  getUserDetailController,
  getUsersOverviewController,
  listActivityController,
  listUsersController,
  updateUserStatusController,
} from "../controllers/admin.controller";

const adminRouter = Router();

adminRouter.use(authenticate, requireAdmin);

adminRouter.get("/users/overview", getUsersOverviewController);
adminRouter.get("/users", listUsersController);
adminRouter.get("/users/:id", getUserDetailController);
adminRouter.patch("/users/:id/status", updateUserStatusController);
adminRouter.get("/activity", listActivityController);

export { adminRouter };
