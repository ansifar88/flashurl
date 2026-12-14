import { Router } from "express";

import { authenticate } from "../../../middleware/auth.middleware";

import {
  getOverview,
  getDailyClicks,
  getReferrerStats,
  getDashboardOverview,
  getUserTraffic,
  getUserTopUrls,
  getBulkUrlClickCounts,
} from "../controllers/analytics.controller";

const analyticsRouter = Router();

// All analytics endpoints require a valid access token.
analyticsRouter.use(authenticate);

// User dashboard endpoints
analyticsRouter.get("/overview", getDashboardOverview);
analyticsRouter.get("/traffic", getUserTraffic);
analyticsRouter.get("/top-urls", getUserTopUrls);
analyticsRouter.get("/bulk-click-counts", getBulkUrlClickCounts);

// Per-URL analytics endpoints
analyticsRouter.get("/:shortCode", getOverview);
analyticsRouter.get("/:shortCode/daily", getDailyClicks);
analyticsRouter.get("/:shortCode/referrers", getReferrerStats);

export { analyticsRouter };
