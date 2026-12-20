import type { NextFunction, Request, Response } from "express";
import { createSuccessResponse } from "@flashurl/contracts";
import {
  getAdminAnalyticsOverviewService,
  getAdminBulkUrlClicksService,
  getAdminBulkUserClicksService,
  getAdminSingleUserAnalyticsService,
  getAdminTopUrlsService,
  getAdminTopUsersService,
  getAdminTrafficService,
} from "../services/admin-analytics.service";

export async function getAdminAnalyticsOverviewController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await getAdminAnalyticsOverviewService(req.query);
    res
      .status(200)
      .json(
        createSuccessResponse(
          "Platform analytics overview retrieved successfully",
          result.data,
          result.meta,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function getAdminTrafficController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await getAdminTrafficService(req.query);
    res
      .status(200)
      .json(
        createSuccessResponse(
          "Platform traffic retrieved successfully",
          result.data,
          result.meta,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function getAdminTopUrlsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await getAdminTopUrlsService(req.query);
    res.status(200).json(
      createSuccessResponse(
        "Platform top URLs retrieved successfully",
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

export async function getAdminTopUsersController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await getAdminTopUsersService(req.query);
    res.status(200).json(
      createSuccessResponse(
        "Platform top users retrieved successfully",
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

export async function getAdminUserAnalyticsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getAdminSingleUserAnalyticsService(
      String(req.params.userId ?? ""),
    );
    res
      .status(200)
      .json(
        createSuccessResponse(
          "User analytics retrieved successfully",
          data,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function getAdminBulkUrlClicksController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawCodes =
      typeof req.query.shortCodes === "string" ? req.query.shortCodes : "";
    const data = await getAdminBulkUrlClicksService(rawCodes);
    res
      .status(200)
      .json(createSuccessResponse("Bulk URL click counts retrieved", data));
  } catch (error) {
    next(error);
  }
}

export async function getAdminBulkUserClicksController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawIds =
      typeof req.query.userIds === "string" ? req.query.userIds : "";
    const data = await getAdminBulkUserClicksService(rawIds);
    res
      .status(200)
      .json(createSuccessResponse("Bulk user click counts retrieved", data));
  } catch (error) {
    next(error);
  }
}
