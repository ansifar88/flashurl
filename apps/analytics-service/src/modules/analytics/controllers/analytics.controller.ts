import type { Request, Response, NextFunction } from "express";

import {
  createSuccessResponse,
  createPaginatedResponse,
  isValidShortCode,
} from "@flashurl/contracts";

import { AppError, ErrorCode } from "@flashurl/errors";

import { verifyAnalyticsUrlOwnership } from "../services/url-ownership.service";

import {
  exportUserAnalytics,
  getAnalyticsOverview,
  getBulkUrlClickCountsAnalytics,
  getDailyClickAnalytics,
  getReferrerAnalytics,
  getUrlCountryAnalytics,
  getUrlDeviceAnalytics,
  getUrlRecentClickAnalytics,
  getUserCountryAnalytics,
  getUserDashboardAnalytics,
  getUserDeviceAnalytics,
  getUserRecentClicksAnalytics,
  getUserTopUrlsAnalytics,
  getUserTrafficAnalytics,
} from "../services/analytics.service";

function getShortCode(req: Request): string {
  const shortCode = req.params.shortCode;

  if (!isValidShortCode(shortCode)) {
    throw new AppError(ErrorCode.INVALID_SHORT_CODE);
  }

  return shortCode;
}

function getAuthenticatedUserId(res: Response): string {
  const userId = res.locals.userId;

  if (typeof userId !== "string" || !userId) {
    throw new AppError(ErrorCode.UNAUTHORIZED);
  }

  return userId;
}

async function authorizeAnalyticsAccess(
  req: Request,
  res: Response,
): Promise<string> {
  const shortCode = getShortCode(req);
  const accessToken = res.locals.accessToken;

  if (typeof accessToken !== "string" || !accessToken) {
    throw new AppError(ErrorCode.UNAUTHORIZED);
  }

  await verifyAnalyticsUrlOwnership(shortCode, accessToken);

  return shortCode;
}

export async function getOverview(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const shortCode = await authorizeAnalyticsAccess(req, res);
    const data = await getAnalyticsOverview(shortCode, req.query);

    res
      .status(200)
      .json(
        createSuccessResponse(
          "Analytics overview retrieved successfully",
          data,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function getDailyClicks(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const shortCode = await authorizeAnalyticsAccess(req, res);
    const result = await getDailyClickAnalytics(shortCode, req.query);

    res
      .status(200)
      .json(
        createPaginatedResponse(
          "Daily click analytics retrieved successfully",
          result.data,
          result.pagination,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function getReferrerStats(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const shortCode = await authorizeAnalyticsAccess(req, res);
    const result = await getReferrerAnalytics(shortCode, req.query);

    res
      .status(200)
      .json(
        createPaginatedResponse(
          "Referrer analytics retrieved successfully",
          result.data,
          result.pagination,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function getUrlDevices(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const shortCode = await authorizeAnalyticsAccess(req, res);
    const data = await getUrlDeviceAnalytics(shortCode, req.query);

    res
      .status(200)
      .json(
        createSuccessResponse("Device analytics retrieved successfully", data),
      );
  } catch (error) {
    next(error);
  }
}

export async function getUrlCountries(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const shortCode = await authorizeAnalyticsAccess(req, res);
    const result = await getUrlCountryAnalytics(shortCode, req.query);

    res
      .status(200)
      .json(
        createPaginatedResponse(
          "Country analytics retrieved successfully",
          result.data,
          result.pagination,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function getUrlClicks(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const shortCode = await authorizeAnalyticsAccess(req, res);
    const result = await getUrlRecentClickAnalytics(shortCode, req.query);

    res
      .status(200)
      .json(
        createPaginatedResponse(
          "Recent click activity retrieved successfully",
          result.data,
          result.pagination,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function getDashboardOverview(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(res);
    const result = await getUserDashboardAnalytics(userId, req.query);

    res
      .status(200)
      .json(
        createSuccessResponse(
          "Dashboard overview retrieved successfully",
          result.data,
          result.meta,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function getUserTraffic(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = getAuthenticatedUserId(res);
    const result = await getUserTrafficAnalytics(userId, req.query);

    res
      .status(200)
      .json(
        createSuccessResponse(
          "User traffic analytics retrieved successfully",
          result.data,
          result.meta,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function getUserTopUrls(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(res);
    const result = await getUserTopUrlsAnalytics(userId, req.query);

    res.status(200).json(
      createSuccessResponse(
        "Top URLs analytics retrieved successfully",
        result.data,
        {
          pagination: result.pagination,
          dateRange: result.dateRange,
        },
      ),
    );
  } catch (error) {
    next(error);
  }
}

export async function getUserDevices(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(res);
    const result = await getUserDeviceAnalytics(userId, req.query);

    res
      .status(200)
      .json(
        createSuccessResponse(
          "User device analytics retrieved successfully",
          result.data,
          result.meta,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function getUserCountries(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(res);
    const result = await getUserCountryAnalytics(userId, req.query);

    res.status(200).json(
      createSuccessResponse(
        "Country analytics retrieved successfully",
        result.data,
        {
          pagination: result.pagination,
          dateRange: result.dateRange,
        },
      ),
    );
  } catch (error) {
    next(error);
  }
}

export async function getUserRecentClicks(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(res);
    const result = await getUserRecentClicksAnalytics(userId, req.query);

    res.status(200).json(
      createSuccessResponse(
        "Recent clicks retrieved successfully",
        result.data,
        {
          pagination: result.pagination,
          dateRange: result.dateRange,
        },
      ),
    );
  } catch (error) {
    next(error);
  }
}

export async function handleExportAnalytics(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(res);
    const result = await exportUserAnalytics(userId, req.query);

    if (result.format === "json") {
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="flashurl-analytics.json"',
      );
      res.status(200).json(
        createSuccessResponse(
          "Analytics exported successfully",
          result.data,
          { dateRange: result.dateRange },
        ),
      );
      return;
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="flashurl-analytics.csv"',
    );
    res.status(200).send(result.csv);
  } catch (error) {
    next(error);
  }
}

export async function getBulkUrlClickCounts(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(res);
    const data = await getBulkUrlClickCountsAnalytics(userId, req.query);

    res
      .status(200)
      .json(
        createSuccessResponse(
          "Bulk URL click counts retrieved successfully",
          data,
        ),
      );
  } catch (error) {
    next(error);
  }
}
