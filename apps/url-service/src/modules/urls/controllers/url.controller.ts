import type { Request, Response } from "express";
import {
  bulkDeleteUrls,
  checkAliasAvailability,
  createUrl as createUrlService,
  deleteUrl,
  exportUserUrls,
  generateUrlQrCode,
  getUrlByShortCode,
  getUserUrls,
  restoreUrl,
  updateUrl,
} from "../services/url.service";
import {
  aliasAvailabilityQuerySchema,
  bulkDeleteSchema,
  createUrlSchema,
  qrCodeQuerySchema,
  restoreUrlSchema,
} from "../validators/url.validator";
import { updateUrlSchema } from "../validators/update-url.validator";
import { AppError, ErrorCode } from "@flashurl/errors";
import { createSuccessResponse, isValidShortCode } from "@flashurl/contracts";

function validateShortCode(value: unknown): string {
  if (!isValidShortCode(value)) {
    throw new AppError(ErrorCode.INVALID_SHORT_CODE);
  }

  return value;
}

function getAuthenticatedUserId(res: Response): string {
  const userId = res.locals.userId;

  if (typeof userId !== "string" || !userId) {
    throw new AppError(ErrorCode.UNAUTHORIZED);
  }

  return userId;
}

export async function handleCreateUrl(
  req: Request,
  res: Response,
): Promise<void> {
  const input = createUrlSchema.parse(req.body);
  const userId = res.locals.userId as string | undefined;

  const result = await createUrlService(input, userId);

  res
    .status(201)
    .json(createSuccessResponse("URL created successfully", result));
}

export async function handleCheckAliasAvailability(
  req: Request,
  res: Response,
): Promise<void> {
  getAuthenticatedUserId(res);
  const { alias } = aliasAvailabilityQuerySchema.parse(req.query);
  const result = await checkAliasAvailability(alias);

  res
    .status(200)
    .json(createSuccessResponse("Alias availability checked", result));
}

export async function handleGetUrl(req: Request, res: Response): Promise<void> {
  const shortCode = validateShortCode(req.params.shortCode);
  const result = await getUrlByShortCode(shortCode);

  res
    .status(200)
    .json(createSuccessResponse("URL retrieved successfully", result));
}

export async function handleUpdateUrl(
  req: Request,
  res: Response,
): Promise<void> {
  const shortCode = validateShortCode(req.params.shortCode);
  const input = updateUrlSchema.parse(req.body);
  const userId = getAuthenticatedUserId(res);

  const result = await updateUrl(shortCode, input, userId);

  res
    .status(200)
    .json(createSuccessResponse("URL updated successfully", result));
}

export async function handleDeleteUrl(
  req: Request,
  res: Response,
): Promise<void> {
  const shortCode = validateShortCode(req.params.shortCode);
  const userId = getAuthenticatedUserId(res);

  const result = await deleteUrl(shortCode, userId);

  res
    .status(200)
    .json(createSuccessResponse("URL deleted successfully", result));
}

export async function handleRestoreUrl(
  req: Request,
  res: Response,
): Promise<void> {
  const shortCode = validateShortCode(req.params.shortCode);
  const input = restoreUrlSchema.parse(req.body ?? {});
  const userId = getAuthenticatedUserId(res);

  const result = await restoreUrl(shortCode, userId, input);

  res
    .status(200)
    .json(createSuccessResponse("URL restored successfully", result));
}

export async function handleBulkDeleteUrls(
  req: Request,
  res: Response,
): Promise<void> {
  const userId = getAuthenticatedUserId(res);
  const { shortCodes } = bulkDeleteSchema.parse(req.body);

  const result = await bulkDeleteUrls(shortCodes, userId);

  res
    .status(200)
    .json(createSuccessResponse("URLs deactivated successfully", result));
}

export async function handleExportUrls(
  req: Request,
  res: Response,
): Promise<void> {
  const userId = getAuthenticatedUserId(res);
  const result = await exportUserUrls(userId, req.query);

  if (result.format === "json") {
    res.setHeader("Content-Disposition", 'attachment; filename="flashurl-links.json"');
    res
      .status(200)
      .json(createSuccessResponse("URLs exported successfully", result.data));
    return;
  }

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="flashurl-links.csv"');
  res.status(200).send(result.csv);
}

export async function handleGetUrlQrCode(
  req: Request,
  res: Response,
): Promise<void> {
  const shortCode = validateShortCode(req.params.shortCode);
  const userId = getAuthenticatedUserId(res);
  const options = qrCodeQuerySchema.parse(req.query);

  const qr = await generateUrlQrCode(shortCode, userId, options);

  res.setHeader("Cache-Control", "private, max-age=300");

  if (qr.format === "png") {
    res.setHeader("Content-Type", "image/png");
    res.status(200).send(qr.buffer);
    return;
  }

  res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
  res.status(200).send(qr.svg);
}

export async function handleGetUserUrls(
  req: Request,
  res: Response,
): Promise<void> {
  const userId = getAuthenticatedUserId(res);
  const result = await getUserUrls(userId, req.query);

  res
    .status(200)
    .json(
      createSuccessResponse("User URLs retrieved successfully", result.data, {
        pagination: result.pagination,
      }),
    );
}
