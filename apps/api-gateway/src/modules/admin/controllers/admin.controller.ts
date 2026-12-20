import type { NextFunction, Request, Response } from "express";
import { createSuccessResponse, type PaginationMeta } from "@flashurl/contracts";
import { AppError, ErrorCode } from "@flashurl/errors";
import { env } from "../../../config/env";
import { redis } from "../../../infrastructure/redis/connection";
import { getServiceData } from "../../../utils/service-client";

interface ServiceEnvelope<T, M = unknown> {
  success: boolean;
  message: string;
  data: T;
  meta: M;
}

interface ProbeSummary {
  service: string;
  status: string;
  latencyMs: number;
  dependencies?: Record<string, string | boolean>;
  timestamp?: string;
}

async function fetchUserSummaries(
  ids: string[],
  cookie?: string,
): Promise<Record<string, { id: string; name: string; email: string }>> {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  if (uniqueIds.length === 0) return {};

  try {
    const params = new URLSearchParams({ ids: uniqueIds.join(",") });
    const res = await getServiceData<
      ServiceEnvelope<Record<string, { id: string; name: string; email: string }>>
    >({
      serviceName: "User Service",
      baseUrl: env.USER_SERVICE_URL,
      path: `/internal/admin/users/summary?${params.toString()}`,
      cookie,
    });
    return res.data ?? {};
  } catch {
    return {};
  }
}

export async function handleAdminMe(
  _req: Request,
  res: Response,
): Promise<void> {
  res.status(200).json(
    createSuccessResponse("Admin authorization verified", {
      userId: res.locals.userId,
      role: res.locals.userRole ?? "admin",
    }),
  );
}

export async function handleAdminOverview(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cookie = req.headers.cookie;

    const [usersRes, urlsRes, analyticsOvRes, trafficRes, activityRes] =
      await Promise.allSettled([
        getServiceData<
          ServiceEnvelope<{
            totalUsers: number;
            activeUsers: number;
            userRegistrationTrends: Array<{ date: string; count: number }>;
          }>
        >({
          serviceName: "User Service",
          baseUrl: env.USER_SERVICE_URL,
          path: "/api/v1/admin/users/overview",
          cookie,
        }),
        getServiceData<
          ServiceEnvelope<{
            totalUrls: number;
            activeUrls: number;
            expiredUrls: number;
            deletedUrls: number;
            urlCreationTrends: Array<{ date: string; count: number }>;
          }>
        >({
          serviceName: "URL Service",
          baseUrl: env.URL_SERVICE_URL,
          path: "/api/v1/admin/urls/stats",
          cookie,
        }),
        getServiceData<
          ServiceEnvelope<{
            totalClicks: number;
          }>
        >({
          serviceName: "Analytics Service",
          baseUrl: env.ANALYTICS_SERVICE_URL,
          path: "/api/v1/admin/analytics/overview",
          cookie,
        }),
        getServiceData<
          ServiceEnvelope<Array<{ date: string; clicks: number }>>
        >({
          serviceName: "Analytics Service",
          baseUrl: env.ANALYTICS_SERVICE_URL,
          path: "/api/v1/admin/analytics/traffic",
          cookie,
        }),
        getServiceData<ServiceEnvelope<unknown[]>>({
          serviceName: "User Service",
          baseUrl: env.USER_SERVICE_URL,
          path: "/api/v1/admin/activity?page=1&limit=8",
          cookie,
        }),
      ]);

    const usersData =
      usersRes.status === "fulfilled" ? usersRes.value.data : null;
    const urlsData = urlsRes.status === "fulfilled" ? urlsRes.value.data : null;
    const analyticsData =
      analyticsOvRes.status === "fulfilled" ? analyticsOvRes.value.data : null;
    const trafficData =
      trafficRes.status === "fulfilled" ? trafficRes.value.data : [];
    const activityData =
      activityRes.status === "fulfilled" ? activityRes.value.data : [];

    res.status(200).json(
      createSuccessResponse("Platform admin overview retrieved successfully", {
        totalUsers: usersData?.totalUsers ?? 0,
        activeUsers: usersData?.activeUsers ?? 0,
        totalUrls: urlsData?.totalUrls ?? 0,
        activeUrls: urlsData?.activeUrls ?? 0,
        expiredUrls: urlsData?.expiredUrls ?? 0,
        deletedUrls: urlsData?.deletedUrls ?? 0,
        totalClicks: analyticsData?.totalClicks ?? 0,
        urlCreationTrends: urlsData?.urlCreationTrends ?? [],
        userRegistrationTrends: usersData?.userRegistrationTrends ?? [],
        dailyClickTrends: trafficData,
        recentActivity: activityData,
      }),
    );
  } catch (error) {
    next(error);
  }
}

export async function handleAdminUsersList(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cookie = req.headers.cookie;
    const requestUrl = new URL(req.originalUrl, "http://gateway.local");

    const usersEnvelope = await getServiceData<
      ServiceEnvelope<Array<Record<string, unknown> & { id: string }>, PaginationMeta>
    >({
      serviceName: "User Service",
      baseUrl: env.USER_SERVICE_URL,
      path: `/api/v1/admin/users${requestUrl.search}`,
      cookie,
    });

    const userIds = usersEnvelope.data.map((u) => u.id);

    let urlCounts: Record<string, number> = {};
    let clickCounts: Record<string, number> = {};

    if (userIds.length > 0) {
      const idsParam = encodeURIComponent(userIds.join(","));
      const [urlCountsRes, clickCountsRes] = await Promise.allSettled([
        getServiceData<ServiceEnvelope<Record<string, number>>>({
          serviceName: "URL Service",
          baseUrl: env.URL_SERVICE_URL,
          path: `/api/v1/admin/urls/user-counts?userIds=${idsParam}`,
          cookie,
        }),
        getServiceData<ServiceEnvelope<Record<string, number>>>({
          serviceName: "Analytics Service",
          baseUrl: env.ANALYTICS_SERVICE_URL,
          path: `/api/v1/admin/analytics/bulk-user-clicks?userIds=${idsParam}`,
          cookie,
        }),
      ]);

      if (urlCountsRes.status === "fulfilled") {
        urlCounts = urlCountsRes.value.data ?? {};
      }
      if (clickCountsRes.status === "fulfilled") {
        clickCounts = clickCountsRes.value.data ?? {};
      }
    }

    const enriched = usersEnvelope.data.map((user) => ({
      ...user,
      urlCount: urlCounts[user.id] ?? 0,
      totalClicks: clickCounts[user.id] ?? 0,
    }));

    res.status(200).json(
      createSuccessResponse(
        usersEnvelope.message,
        enriched,
        usersEnvelope.meta,
      ),
    );
  } catch (error) {
    next(error);
  }
}

export async function handleAdminUserUrls(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cookie = req.headers.cookie;
    const userId = String(req.params.id ?? "").trim();
    const requestUrl = new URL(req.originalUrl, "http://gateway.local");
    requestUrl.searchParams.set("userId", userId);

    const urlsRes = await getServiceData<
      ServiceEnvelope<unknown[], PaginationMeta>
    >({
      serviceName: "URL Service",
      baseUrl: env.URL_SERVICE_URL,
      path: `/api/v1/admin/urls${requestUrl.search}`,
      cookie,
    });

    res
      .status(200)
      .json(createSuccessResponse(urlsRes.message, urlsRes.data, urlsRes.meta));
  } catch (error) {
    next(error);
  }
}

export async function handleAdminUserAnalytics(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cookie = req.headers.cookie;
    const userId = String(req.params.id ?? "").trim();

    const analyticsRes = await getServiceData<ServiceEnvelope<unknown>>({
      serviceName: "Analytics Service",
      baseUrl: env.ANALYTICS_SERVICE_URL,
      path: `/api/v1/admin/analytics/users/${encodeURIComponent(userId)}`,
      cookie,
    });

    res
      .status(200)
      .json(createSuccessResponse(analyticsRes.message, analyticsRes.data));
  } catch (error) {
    next(error);
  }
}

export async function handleAdminUrlsList(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cookie = req.headers.cookie;
    const requestUrl = new URL(req.originalUrl, "http://gateway.local");

    const urlsEnvelope = await getServiceData<
      ServiceEnvelope<
        Array<
          Record<string, unknown> & {
            shortCode: string;
            userId: string | null;
          }
        >,
        PaginationMeta
      >
    >({
      serviceName: "URL Service",
      baseUrl: env.URL_SERVICE_URL,
      path: `/api/v1/admin/urls${requestUrl.search}`,
      cookie,
    });

    const userIds = urlsEnvelope.data
      .map((item) => item.userId)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    const shortCodes = urlsEnvelope.data.map((item) => item.shortCode);

    const [ownersMap, clicksRes] = await Promise.all([
      fetchUserSummaries(userIds, cookie),
      shortCodes.length > 0
        ? getServiceData<
            ServiceEnvelope<Array<{ shortCode: string; clicks: number }>>
          >({
            serviceName: "Analytics Service",
            baseUrl: env.ANALYTICS_SERVICE_URL,
            path: `/api/v1/admin/analytics/bulk-url-clicks?shortCodes=${encodeURIComponent(shortCodes.join(","))}`,
            cookie,
          }).catch(() => null)
        : Promise.resolve(null),
    ]);

    const clickMap = new Map<string, number>();
    if (clicksRes?.data) {
      for (const item of clicksRes.data) {
        clickMap.set(item.shortCode, item.clicks);
      }
    }

    const enriched = urlsEnvelope.data.map((item) => ({
      ...item,
      owner: item.userId ? (ownersMap[item.userId] ?? null) : null,
      clicks: clickMap.get(item.shortCode) ?? 0,
    }));

    res.status(200).json(
      createSuccessResponse(
        urlsEnvelope.message,
        enriched,
        urlsEnvelope.meta,
      ),
    );
  } catch (error) {
    next(error);
  }
}

export async function handleAdminUrlDetail(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cookie = req.headers.cookie;
    const id = String(req.params.id ?? "").trim();

    const urlEnvelope = await getServiceData<
      ServiceEnvelope<
        Record<string, unknown> & {
          shortCode: string;
          userId: string | null;
        }
      >
    >({
      serviceName: "URL Service",
      baseUrl: env.URL_SERVICE_URL,
      path: `/api/v1/admin/urls/${encodeURIComponent(id)}`,
      cookie,
    });

    const userIds = urlEnvelope.data.userId ? [urlEnvelope.data.userId] : [];
    const [ownersMap, clicksRes] = await Promise.all([
      fetchUserSummaries(userIds, cookie),
      getServiceData<
        ServiceEnvelope<Array<{ shortCode: string; clicks: number }>>
      >({
        serviceName: "Analytics Service",
        baseUrl: env.ANALYTICS_SERVICE_URL,
        path: `/api/v1/admin/analytics/bulk-url-clicks?shortCodes=${encodeURIComponent(urlEnvelope.data.shortCode)}`,
        cookie,
      }).catch(() => null),
    ]);

    const owner = urlEnvelope.data.userId
      ? (ownersMap[urlEnvelope.data.userId] ?? null)
      : null;
    const clicks = clicksRes?.data?.[0]?.clicks ?? 0;

    res.status(200).json(
      createSuccessResponse(urlEnvelope.message, {
        ...urlEnvelope.data,
        owner,
        clicks,
      }),
    );
  } catch (error) {
    next(error);
  }
}

export async function handleAdminAnalyticsOverview(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cookie = req.headers.cookie;
    const requestUrl = new URL(req.originalUrl, "http://gateway.local");

    const [analyticsEnvelope, usersRes] = await Promise.all([
      getServiceData<ServiceEnvelope<Record<string, unknown>, unknown>>({
        serviceName: "Analytics Service",
        baseUrl: env.ANALYTICS_SERVICE_URL,
        path: `/api/v1/admin/analytics/overview${requestUrl.search}`,
        cookie,
      }),
      getServiceData<ServiceEnvelope<{ totalUsers: number }>>({
        serviceName: "User Service",
        baseUrl: env.USER_SERVICE_URL,
        path: "/api/v1/admin/users/overview",
        cookie,
      }).catch(() => null),
    ]);

    res.status(200).json(
      createSuccessResponse(
        analyticsEnvelope.message,
        {
          ...analyticsEnvelope.data,
          ...(usersRes?.data
            ? { totalUsers: usersRes.data.totalUsers }
            : {}),
        },
        analyticsEnvelope.meta,
      ),
    );
  } catch (error) {
    next(error);
  }
}

export async function handleAdminTopUrls(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cookie = req.headers.cookie;
    const requestUrl = new URL(req.originalUrl, "http://gateway.local");

    const topUrlsEnvelope = await getServiceData<
      ServiceEnvelope<
        Array<{ shortCode: string; userId: string | null; clicks: number }>,
        unknown
      >
    >({
      serviceName: "Analytics Service",
      baseUrl: env.ANALYTICS_SERVICE_URL,
      path: `/api/v1/admin/analytics/top-urls${requestUrl.search}`,
      cookie,
    });

    const userIds = topUrlsEnvelope.data
      .map((r) => r.userId)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    const ownersMap = await fetchUserSummaries(userIds, cookie);

    const enriched = topUrlsEnvelope.data.map((row) => {
      const owner = row.userId ? ownersMap[row.userId] : undefined;
      return {
        shortCode: row.shortCode,
        clicks: row.clicks,
        ownerName: owner?.name ?? null,
        ownerEmail: owner?.email ?? null,
      };
    });

    res.status(200).json(
      createSuccessResponse(
        topUrlsEnvelope.message,
        enriched,
        topUrlsEnvelope.meta,
      ),
    );
  } catch (error) {
    next(error);
  }
}

export async function handleAdminTopUsers(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cookie = req.headers.cookie;
    const requestUrl = new URL(req.originalUrl, "http://gateway.local");

    const topUsersEnvelope = await getServiceData<
      ServiceEnvelope<
        Array<{ userId: string; urlCount: number; totalClicks: number }>,
        unknown
      >
    >({
      serviceName: "Analytics Service",
      baseUrl: env.ANALYTICS_SERVICE_URL,
      path: `/api/v1/admin/analytics/top-users${requestUrl.search}`,
      cookie,
    });

    const userIds = topUsersEnvelope.data.map((r) => r.userId);
    const ownersMap = await fetchUserSummaries(userIds, cookie);

    const enriched = topUsersEnvelope.data.map((row) => {
      const owner = ownersMap[row.userId];
      return {
        userId: row.userId,
        name: owner?.name ?? "Unknown account",
        email: owner?.email ?? row.userId,
        urlCount: row.urlCount,
        totalClicks: row.totalClicks,
      };
    });

    res.status(200).json(
      createSuccessResponse(
        topUsersEnvelope.message,
        enriched,
        topUsersEnvelope.meta,
      ),
    );
  } catch (error) {
    next(error);
  }
}

async function probeServiceReady(
  serviceName: string,
  baseUrl: string,
): Promise<ProbeSummary> {
  const start = Date.now();
  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/ready`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(4_000),
    });

    const body = (await response.json()) as {
      service?: string;
      status?: string;
      dependencies?: Record<string, string | boolean>;
      checks?: Record<string, string | boolean>;
      timestamp?: string;
    };

    return {
      service: body.service ?? serviceName,
      status: body.status ?? (response.ok ? "ready" : "not_ready"),
      latencyMs: Date.now() - start,
      dependencies: body.dependencies ?? body.checks,
      timestamp: body.timestamp,
    };
  } catch {
    return {
      service: serviceName,
      status: "unavailable",
      latencyMs: Date.now() - start,
    };
  }
}

export async function handleAdminSystemHealth(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const gwStart = Date.now();
    let gwRedis = "unavailable";
    try {
      await redis.ping();
      gwRedis = "connected";
    } catch {
      gwRedis = "unavailable";
    }

    const gatewayProbe: ProbeSummary = {
      service: env.SERVICE_NAME,
      status: gwRedis === "connected" ? "ready" : "not_ready",
      latencyMs: Date.now() - gwStart,
      dependencies: { redis: gwRedis },
      timestamp: new Date().toISOString(),
    };

    const downstream = await Promise.all([
      probeServiceReady("url-service", env.URL_SERVICE_URL),
      probeServiceReady("redirect-service", env.REDIRECT_SERVICE_URL),
      probeServiceReady("user-service", env.USER_SERVICE_URL),
      probeServiceReady("analytics-service", env.ANALYTICS_SERVICE_URL),
    ]);

    const services = [gatewayProbe, ...downstream];
    const allReady = services.every(
      (svc) => svc.status === "ready" || svc.status === "healthy",
    );

    res.status(200).json(
      createSuccessResponse("Platform system health retrieved", {
        overallStatus: allReady ? "healthy" : "degraded",
        services,
        checkedAt: new Date().toISOString(),
      }),
    );
  } catch (error) {
    next(error);
  }
}

export function assertValidUuidParam(value: string, label: string): void {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new AppError(ErrorCode.VALIDATION_ERROR, `Invalid ${label}`);
  }
}
