import { Router } from "express";
import { authenticate } from "../../../middleware/authenticate";
import { requireAdmin } from "../../../middleware/require-admin";
import {
  handleAdminDeleteUrl,
  handleAdminGetUrlDetail,
  handleAdminListUrls,
  handleAdminUpdateUrlStatus,
  handleAdminUrlOverview,
  handleAdminUserUrlCounts,
} from "../controllers/admin-url.controller";

const adminUrlRouter = Router();

adminUrlRouter.use(authenticate, requireAdmin);

adminUrlRouter.get("/stats", handleAdminUrlOverview);
adminUrlRouter.get("/user-counts", handleAdminUserUrlCounts);
adminUrlRouter.get("/", handleAdminListUrls);
adminUrlRouter.get("/:id", handleAdminGetUrlDetail);
adminUrlRouter.patch("/:id/status", handleAdminUpdateUrlStatus);
adminUrlRouter.delete("/:id", handleAdminDeleteUrl);

export { adminUrlRouter };
