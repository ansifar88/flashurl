
import { Router } from "express";
import { authenticate } from "../../../middleware/authenticate";
import { handleGetDashboardUrls } from "../controllers/dashboard.controller";

const dashboardRouter = Router();

dashboardRouter.get(
  "/api/v1/dashboard/urls",
  authenticate,
  handleGetDashboardUrls,
);

export { dashboardRouter };
