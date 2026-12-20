import { Router } from "express";
import {
  handleAdminAnalyticsOverview,
  handleAdminMe,
  handleAdminOverview,
  handleAdminSystemHealth,
  handleAdminTopUrls,
  handleAdminTopUsers,
  handleAdminUrlDetail,
  handleAdminUrlsList,
  handleAdminUserAnalytics,
  handleAdminUsersList,
  handleAdminUserUrls,
} from "../controllers/admin.controller";

const adminGatewayRouter = Router();

adminGatewayRouter.get("/me", handleAdminMe);
adminGatewayRouter.get("/overview", handleAdminOverview);
adminGatewayRouter.get("/users", handleAdminUsersList);
adminGatewayRouter.get("/users/:id/urls", handleAdminUserUrls);
adminGatewayRouter.get("/users/:id/analytics", handleAdminUserAnalytics);
adminGatewayRouter.get("/urls", handleAdminUrlsList);
adminGatewayRouter.get("/urls/:id", handleAdminUrlDetail);
adminGatewayRouter.get("/analytics/overview", handleAdminAnalyticsOverview);
adminGatewayRouter.get("/analytics/top-urls", handleAdminTopUrls);
adminGatewayRouter.get("/analytics/top-users", handleAdminTopUsers);
adminGatewayRouter.get("/system/health", handleAdminSystemHealth);

export { adminGatewayRouter };
