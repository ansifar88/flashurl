import { Router } from "express";

import { authenticate } from "../../../middleware/auth.middleware";

import {
  getBulkUrlClickCounts,
  getDailyClicks,
  getDashboardOverview,
  getOverview,
  getReferrerStats,
  getUrlClicks,
  getUrlCountries,
  getUrlDevices,
  getUserCountries,
  getUserDevices,
  getUserRecentClicks,
  getUserTopUrls,
  getUserTraffic,
  handleExportAnalytics,
} from "../controllers/analytics.controller";

const analyticsRouter = Router();

// All analytics endpoints require a valid access token.
analyticsRouter.use(authenticate);

// User dashboard & expanded analytics endpoints (must precede /:shortCode)
analyticsRouter.get("/overview", getDashboardOverview);
analyticsRouter.get("/traffic", getUserTraffic);
analyticsRouter.get("/top-urls", getUserTopUrls);
analyticsRouter.get("/bulk-click-counts", getBulkUrlClickCounts);
analyticsRouter.get("/devices", getUserDevices);
analyticsRouter.get("/countries", getUserCountries);
analyticsRouter.get("/recent-clicks", getUserRecentClicks);
analyticsRouter.get("/export", handleExportAnalytics);

// Per-URL analytics endpoints
analyticsRouter.get("/:shortCode", getOverview);
analyticsRouter.get("/:shortCode/daily", getDailyClicks);
analyticsRouter.get("/:shortCode/referrers", getReferrerStats);
analyticsRouter.get("/:shortCode/devices", getUrlDevices);
analyticsRouter.get("/:shortCode/countries", getUrlCountries);
analyticsRouter.get("/:shortCode/clicks", getUrlClicks);

export { analyticsRouter };
