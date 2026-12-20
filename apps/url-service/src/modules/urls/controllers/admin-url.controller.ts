import type { Request, Response } from "express";
import {
  createPaginatedResponse,
  createSuccessResponse,
} from "@flashurl/contracts";
import { AppError, ErrorCode } from "@flashurl/errors";
import {
  adminUpdateUrlStatusSchema,
  getAdminUrlDetail,
  getAdminUrlOverview,
  getAdminUrlsList,
  getAdminUserUrlCounts,
  setAdminUrlStatus,
  softDeleteAdminUrl,
} from "../services/admin-url.service";

function getAccessToken(res: Response): string | undefined {
  return typeof res.locals.accessToken === "string"
    ? res.locals.accessToken
    : undefined;
}

export async function handleAdminListUrls(
  req: Request,
  res: Response,
): Promise<void> {
  const result = await getAdminUrlsList(req.query);
  res
    .status(200)
    .json(
      createPaginatedResponse(
        "Platform URLs retrieved successfully",
        result.data,
        result.pagination,
      ),
    );
}

export async function handleAdminGetUrlDetail(
  req: Request,
  res: Response,
): Promise<void> {
  const id = String(req.params.id ?? "").trim();
  if (!id) {
    throw new AppError(ErrorCode.VALIDATION_ERROR, "Invalid URL identifier");
  }
  const url = await getAdminUrlDetail(id);
  res
    .status(200)
    .json(createSuccessResponse("Platform URL retrieved successfully", url));
}

export async function handleAdminUpdateUrlStatus(
  req: Request,
  res: Response,
): Promise<void> {
  const id = String(req.params.id ?? "").trim();
  if (!id) {
    throw new AppError(ErrorCode.VALIDATION_ERROR, "Invalid URL identifier");
  }
  const parsed = adminUpdateUrlStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(
      ErrorCode.VALIDATION_ERROR,
      parsed.error.issues[0]?.message,
    );
  }

  const updated = await setAdminUrlStatus(
    id,
    parsed.data.isActive,
    getAccessToken(res),
  );
  res
    .status(200)
    .json(createSuccessResponse("Platform URL status updated", updated));
}

export async function handleAdminDeleteUrl(
  req: Request,
  res: Response,
): Promise<void> {
  const id = String(req.params.id ?? "").trim();
  if (!id) {
    throw new AppError(ErrorCode.VALIDATION_ERROR, "Invalid URL identifier");
  }
  const result = await softDeleteAdminUrl(id, getAccessToken(res));
  res
    .status(200)
    .json(createSuccessResponse("Platform URL soft-deleted", result));
}

export async function handleAdminUrlOverview(
  _req: Request,
  res: Response,
): Promise<void> {
  const stats = await getAdminUrlOverview();
  res
    .status(200)
    .json(
      createSuccessResponse(
        "Platform URL overview retrieved successfully",
        stats,
      ),
    );
}

export async function handleAdminUserUrlCounts(
  req: Request,
  res: Response,
): Promise<void> {
  const rawIds =
    typeof req.query.userIds === "string" ? req.query.userIds : "";
  const counts = await getAdminUserUrlCounts(rawIds);
  res
    .status(200)
    .json(createSuccessResponse("User URL counts retrieved", counts));
}
