import type { Request, Response, NextFunction } from "express";
import {
  createSuccessResponse,
  type PaginationMeta,
} from "@flashurl/contracts";
import { ErrorCode } from "@flashurl/errors";

import { env } from "../../../config/env";
import { getServiceData, ServiceClientError } from "../../../utils/service-client";
import type {
  UrlInventoryResponse,
  BulkClickCountResponse,
  DashboardUrl,
} from "../dashboard.types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUrlInventoryResponse(value: unknown): value is UrlInventoryResponse {
  if (!isRecord(value) || value.success !== true) return false;
  if (!Array.isArray(value.data) || !isRecord(value.meta)) return false;

  const pagination = value.meta.pagination;

  if (!isRecord(pagination)) return false;

  const paginationFields = [
    pagination.page,
    pagination.limit,
    pagination.total,
    pagination.totalPages,
  ];

  if (
    !paginationFields.every(
      (field) => typeof field === "number" && Number.isFinite(field),
    )
  ) {
    return false;
  }

  return value.data.every((item) => {
    if (!isRecord(item)) return false;

    return (
      typeof item.id === "string" &&
      typeof item.shortCode === "string" &&
      typeof item.originalUrl === "string" &&
      (typeof item.expiresAt === "string" || item.expiresAt === null) &&
      typeof item.isActive === "boolean" &&
      typeof item.customAlias === "boolean" &&
      typeof item.createdAt === "string" &&
      typeof item.updatedAt === "string" &&
      ["active", "expired", "deleted"].includes(String(item.status))
    );
  });
}

function isBulkClickCountResponse(
  value: unknown,
): value is BulkClickCountResponse {
  if (!isRecord(value) || value.success !== true) return false;
  if (!Array.isArray(value.data)) return false;

  return value.data.every((item) => {
    if (!isRecord(item)) return false;

    return (
      typeof item.shortCode === "string" &&
      typeof item.clicks === "number" &&
      Number.isSafeInteger(item.clicks) &&
      item.clicks >= 0
    );
  });
}

export async function handleGetDashboardUrls(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cookie = req.headers.cookie;

    // Preserve query parameters so URL Service applies its existing validation.
    const requestUrl = new URL(req.originalUrl, "http://gateway.local");
    const inventoryPath = `/api/v1/urls${requestUrl.search}`;

    // Request URL inventory.
    const inventoryUnknown = await getServiceData<unknown>({
      serviceName: "URL Service",
      baseUrl: env.URL_SERVICE_URL,
      path: inventoryPath,
      cookie,
      timeoutMs: env.UPSTREAM_API_TIMEOUT_MS,
    });

    if (!isUrlInventoryResponse(inventoryUnknown)) {
      throw new ServiceClientError(
        "URL Service returned an invalid inventory response",
        ErrorCode.URL_SERVICE_INVALID_RESPONSE,
      );
    }

    const inventory = inventoryUnknown;
    const shortCodes = inventory.data.map((url) => url.shortCode);

    // Skip Analytics entirely when the current page contains no URLs.
    let clickCounts = new Map<string, number>();

    if (shortCodes.length > 0) {
      const params = new URLSearchParams({
        shortCodes: shortCodes.join(","),
      });

      const analyticsUnknown = await getServiceData<unknown>({
        serviceName: "Analytics Service",
        baseUrl: env.ANALYTICS_SERVICE_URL,
        path: `/api/v1/analytics/bulk-click-counts?${params.toString()}`,
        cookie,
        timeoutMs: env.UPSTREAM_API_TIMEOUT_MS,
      });

      if (!isBulkClickCountResponse(analyticsUnknown)) {
        throw new ServiceClientError(
          "Analytics Service returned an invalid click-count response",
          ErrorCode.UPSTREAM_SERVICE_UNAVAILABLE,
        );
      }

      const requestedCodes = new Set(shortCodes);

      for (const item of analyticsUnknown.data) {
        if (!requestedCodes.has(item.shortCode)) {
          throw new ServiceClientError(
            "Analytics Service returned an unexpected short code",
            ErrorCode.UPSTREAM_SERVICE_UNAVAILABLE,
          );
        }

        clickCounts.set(item.shortCode, item.clicks);
      }
    }

    const urls: DashboardUrl[] = inventory.data.map((url) => ({
      ...url,
      clicks: clickCounts.get(url.shortCode) ?? 0,
    }));

    const meta: PaginationMeta = {
      pagination: inventory.meta.pagination,
    };

    res
      .status(200)
      .json(
        createSuccessResponse(
          "Dashboard URLs retrieved successfully",
          urls,
          meta,
        ),
      );
  } catch (error) {
    next(error);
  }
}
