import { UniqueConstraintError } from "sequelize";
import QRCode from "qrcode";

import { env } from "../../../config/env";
import { generateShortCode } from "../../../utils/short-code";
import { assertSafeDestinationUrl } from "../../../utils/url-safety";
import {
  urlExportQuerySchema,
  urlInventoryQuerySchema,
} from "../validators/url-inventory.validator";

import {
  bulkDeactivateUrlRecords,
  createUrlRecord,
  deactivateUrlRecord,
  findActiveUrlsByShortCodesAndUserId,
  findAllActiveUrlsByUserId,
  findUrlByShortCode,
  findUrlByShortCodeAndUserId,
  getUserUrlInventory,
  getUserUrlsForExport,
  restoreUrlRecord,
  updateUrlRecord,
} from "../repositories/url.repository";

import { createOutboxEvent } from "../repositories/outbox.repository";

import type {
  CreateUrlInput,
  RestoreUrlInput,
} from "../validators/url.validator";
import type { UpdateUrlInput } from "../validators/update-url.validator";

import { AppError, ErrorCode } from "@flashurl/errors";
import { sequelize } from "../../../infrastructure/database/connection";
import {
  isReservedShortCode,
  isValidShortCode,
  UrlEventType,
} from "@flashurl/contracts";

const MAX_RETRIES = 5;

function escapeCsvCell(value: string): string {
  // Neutralize spreadsheet formula injection while preserving readability
  const neutralized = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export async function createUrl(input: CreateUrlInput, userId?: string) {
  assertSafeDestinationUrl(input.originalUrl, env.SHORT_URL_BASE_URL);

  const requestedAlias = input.customAlias?.trim() || null;

  if (requestedAlias) {
    if (!userId) {
      throw new AppError(
        ErrorCode.UNAUTHORIZED,
        "Sign in to create custom aliases",
      );
    }

    if (isReservedShortCode(requestedAlias)) {
      throw new AppError(ErrorCode.ALIAS_RESERVED);
    }

    const existing = await findUrlByShortCode(requestedAlias);
    if (existing) {
      throw new AppError(ErrorCode.ALIAS_ALREADY_EXISTS);
    }
  }

  const maxAttempts = requestedAlias ? 1 : MAX_RETRIES;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const shortCode = requestedAlias ?? generateShortCode();

    try {
      const expiresAt = userId
        ? input.expiresAt
          ? new Date(input.expiresAt)
          : null
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

      const result = await sequelize.transaction(async (transaction) => {
        const url = await createUrlRecord(
          {
            shortCode,
            originalUrl: input.originalUrl,
            expiresAt,
            userId: userId ?? null,
            customAlias: Boolean(requestedAlias),
          },
          transaction,
        );

        await createOutboxEvent(
          {
            aggregateId: url.id,
            aggregateVersion: url.aggregateVersion,
            eventType: UrlEventType.CREATED,
            payload: {
              id: url.id,
              shortCode: url.shortCode,
              originalUrl: url.originalUrl,
              userId: url.userId,
              createdAt: url.createdAt.toISOString(),
              expiresAt: url.expiresAt?.toISOString() ?? null,
            },
          },
          transaction,
        );

        return url;
      });

      return {
        id: result.id,
        shortCode: result.shortCode,
        shortUrl: `${env.SHORT_URL_BASE_URL}/${result.shortCode}`,
        originalUrl: result.originalUrl,
        expiresAt: result.expiresAt,
        customAlias: result.customAlias,
      };
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        if (requestedAlias) {
          throw new AppError(ErrorCode.ALIAS_ALREADY_EXISTS);
        }
        if (attempt < maxAttempts) {
          continue;
        }
      }

      throw error;
    }
  }

  throw new AppError(ErrorCode.SHORT_CODE_GENERATION_FAILED);
}

export async function checkAliasAvailability(rawAlias: string) {
  const alias = rawAlias.trim();

  if (!isValidShortCode(alias)) {
    return {
      alias,
      available: false,
      reason: "invalid_format" as const,
    };
  }

  if (isReservedShortCode(alias)) {
    return {
      alias,
      available: false,
      reason: "reserved" as const,
    };
  }

  const existing = await findUrlByShortCode(alias);
  if (existing) {
    return {
      alias,
      available: false,
      reason: "taken" as const,
    };
  }

  return {
    alias,
    available: true,
    reason: null,
  };
}

export async function getUrlByShortCode(shortCode: string) {
  const url = await findUrlByShortCode(shortCode);

  if (!url) {
    throw new AppError(ErrorCode.URL_NOT_FOUND);
  }

  if (!url.isActive) {
    throw new AppError(ErrorCode.URL_INACTIVE);
  }

  if (url.expiresAt && url.expiresAt.getTime() <= Date.now()) {
    throw new AppError(ErrorCode.URL_EXPIRED);
  }

  return {
    id: url.id,
    shortCode: url.shortCode,
    originalUrl: url.originalUrl,
    expiresAt: url.expiresAt,
    isActive: url.isActive,
    customAlias: url.customAlias,
  };
}

export async function updateUrl(
  shortCode: string,
  input: UpdateUrlInput,
  userId: string,
) {
  if (input.originalUrl !== undefined) {
    assertSafeDestinationUrl(input.originalUrl, env.SHORT_URL_BASE_URL);
  }

  return sequelize.transaction(async (transaction) => {
    const existingUrl = await findUrlByShortCodeAndUserId(
      shortCode,
      userId,
      transaction,
    );

    if (!existingUrl) {
      throw new AppError(ErrorCode.URL_NOT_FOUND);
    }

    if (!existingUrl.isActive) {
      throw new AppError(ErrorCode.URL_INACTIVE);
    }

    const isCurrentlyExpired =
      Boolean(existingUrl.expiresAt) &&
      existingUrl.expiresAt!.getTime() <= Date.now();

    // Allow renewing an expired URL when the caller explicitly updates or removes expiresAt
    if (isCurrentlyExpired && input.expiresAt === undefined) {
      throw new AppError(ErrorCode.URL_EXPIRED);
    }

    const updateData: {
      originalUrl?: string;
      expiresAt?: Date | null;
    } = {};

    if (input.originalUrl !== undefined) {
      updateData.originalUrl = input.originalUrl;
    }

    if (input.expiresAt !== undefined) {
      updateData.expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
    }

    await updateUrlRecord(shortCode, userId, updateData, transaction);

    const updatedUrl = await findUrlByShortCodeAndUserId(
      shortCode,
      userId,
      transaction,
    );

    if (!updatedUrl) {
      throw new AppError(ErrorCode.URL_NOT_FOUND);
    }

    await createOutboxEvent(
      {
        aggregateId: updatedUrl.id,
        aggregateVersion: updatedUrl.aggregateVersion,
        eventType: UrlEventType.UPDATED,
        payload: {
          id: updatedUrl.id,
          shortCode: updatedUrl.shortCode,
          originalUrl: updatedUrl.originalUrl,
          userId: updatedUrl.userId,
          createdAt: updatedUrl.createdAt.toISOString(),
          expiresAt: updatedUrl.expiresAt?.toISOString() ?? null,
        },
      },
      transaction,
    );

    return {
      id: updatedUrl.id,
      shortCode: updatedUrl.shortCode,
      originalUrl: updatedUrl.originalUrl,
      expiresAt: updatedUrl.expiresAt,
      isActive: updatedUrl.isActive,
      customAlias: updatedUrl.customAlias,
    };
  });
}

export async function deleteUrl(shortCode: string, userId: string) {
  return sequelize.transaction(async (transaction) => {
    const existingUrl = await findUrlByShortCodeAndUserId(
      shortCode,
      userId,
      transaction,
    );
    if (!existingUrl) {
      throw new AppError(ErrorCode.URL_NOT_FOUND);
    }

    if (!existingUrl.isActive) {
      throw new AppError(ErrorCode.URL_INACTIVE);
    }

    await deactivateUrlRecord(shortCode, userId, transaction);

    const deletedUrl = await findUrlByShortCodeAndUserId(
      shortCode,
      userId,
      transaction,
    );

    if (!deletedUrl) {
      throw new AppError(ErrorCode.URL_NOT_FOUND);
    }

    await createOutboxEvent(
      {
        aggregateId: deletedUrl.id,
        aggregateVersion: deletedUrl.aggregateVersion,
        eventType: UrlEventType.DELETED,
        payload: {
          id: deletedUrl.id,
          shortCode: deletedUrl.shortCode,
        },
      },
      transaction,
    );

    return {
      id: deletedUrl.id,
      shortCode: deletedUrl.shortCode,
      isActive: false,
    };
  });
}

export async function restoreUrl(
  shortCode: string,
  userId: string,
  input: RestoreUrlInput = {},
) {
  return sequelize.transaction(async (transaction) => {
    const existingUrl = await findUrlByShortCodeAndUserId(
      shortCode,
      userId,
      transaction,
    );

    if (!existingUrl) {
      throw new AppError(ErrorCode.URL_NOT_FOUND);
    }

    if (existingUrl.isActive) {
      throw new AppError(ErrorCode.URL_ALREADY_ACTIVE);
    }

    const updateData: { expiresAt?: Date | null } = {};
    if (input.expiresAt !== undefined) {
      updateData.expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
    } else if (
      existingUrl.expiresAt &&
      existingUrl.expiresAt.getTime() <= Date.now()
    ) {
      // Clear stale past expiration so restored link becomes active immediately
      updateData.expiresAt = null;
    }

    await restoreUrlRecord(shortCode, userId, updateData, transaction);

    const restoredUrl = await findUrlByShortCodeAndUserId(
      shortCode,
      userId,
      transaction,
    );

    if (!restoredUrl) {
      throw new AppError(ErrorCode.URL_NOT_FOUND);
    }

    await createOutboxEvent(
      {
        aggregateId: restoredUrl.id,
        aggregateVersion: restoredUrl.aggregateVersion,
        eventType: UrlEventType.RESTORED,
        payload: {
          id: restoredUrl.id,
          shortCode: restoredUrl.shortCode,
          originalUrl: restoredUrl.originalUrl,
          userId: restoredUrl.userId,
          createdAt: restoredUrl.createdAt.toISOString(),
          expiresAt: restoredUrl.expiresAt?.toISOString() ?? null,
        },
      },
      transaction,
    );

    return {
      id: restoredUrl.id,
      shortCode: restoredUrl.shortCode,
      originalUrl: restoredUrl.originalUrl,
      expiresAt: restoredUrl.expiresAt,
      isActive: restoredUrl.isActive,
      customAlias: restoredUrl.customAlias,
    };
  });
}

export async function bulkDeleteUrls(shortCodes: string[], userId: string) {
  return sequelize.transaction(async (transaction) => {
    const activeUrls = await findActiveUrlsByShortCodesAndUserId(
      shortCodes,
      userId,
      transaction,
    );

    if (activeUrls.length === 0) {
      return {
        deactivatedCount: 0,
        shortCodes: [] as string[],
      };
    }

    const targetCodes = activeUrls.map((url) => url.shortCode);
    await bulkDeactivateUrlRecords(targetCodes, userId, transaction);

    for (const url of activeUrls) {
      await createOutboxEvent(
        {
          aggregateId: url.id,
          aggregateVersion: url.aggregateVersion + 1,
          eventType: UrlEventType.DELETED,
          payload: {
            id: url.id,
            shortCode: url.shortCode,
          },
        },
        transaction,
      );
    }

    return {
      deactivatedCount: activeUrls.length,
      shortCodes: targetCodes,
    };
  });
}

export async function deactivateAllUrlsForUser(userId: string) {
  return sequelize.transaction(async (transaction) => {
    const activeUrls = await findAllActiveUrlsByUserId(userId, transaction);

    if (activeUrls.length === 0) {
      return { deactivatedCount: 0 };
    }

    const targetCodes = activeUrls.map((url) => url.shortCode);
    await bulkDeactivateUrlRecords(targetCodes, userId, transaction);

    for (const url of activeUrls) {
      await createOutboxEvent(
        {
          aggregateId: url.id,
          aggregateVersion: url.aggregateVersion + 1,
          eventType: UrlEventType.DELETED,
          payload: {
            id: url.id,
            shortCode: url.shortCode,
          },
        },
        transaction,
      );
    }

    return { deactivatedCount: activeUrls.length };
  });
}

export async function getUserUrls(userId: string, query: unknown) {
  const options = urlInventoryQuerySchema.parse(query);

  return getUserUrlInventory({
    userId,
    ...options,
  });
}

export async function exportUserUrls(userId: string, query: unknown) {
  const options = urlExportQuerySchema.parse(query);

  const items = await getUserUrlsForExport({
    userId,
    status: options.status,
    search: options.search,
    sortBy: options.sortBy,
    order: options.order,
  });

  if (options.format === "json") {
    return {
      format: "json" as const,
      data: items,
    };
  }

  const header = [
    "shortCode",
    "shortUrl",
    "originalUrl",
    "status",
    "customAlias",
    "createdAt",
    "expiresAt",
  ].join(",");

  const rows = items.map((item) =>
    [
      escapeCsvCell(item.shortCode),
      escapeCsvCell(`${env.SHORT_URL_BASE_URL}/${item.shortCode}`),
      escapeCsvCell(item.originalUrl),
      escapeCsvCell(item.status),
      escapeCsvCell(item.customAlias ? "true" : "false"),
      escapeCsvCell(item.createdAt.toISOString()),
      escapeCsvCell(item.expiresAt ? item.expiresAt.toISOString() : ""),
    ].join(","),
  );

  return {
    format: "csv" as const,
    csv: [header, ...rows].join("\n"),
  };
}

export async function generateUrlQrCode(
  shortCode: string,
  userId: string,
  options: { format: "svg" | "png"; size: number },
) {
  const existingUrl = await findUrlByShortCodeAndUserId(shortCode, userId);

  if (!existingUrl) {
    throw new AppError(ErrorCode.URL_NOT_FOUND);
  }

  const targetUrl = `${env.SHORT_URL_BASE_URL}/${existingUrl.shortCode}`;

  if (options.format === "png") {
    const buffer = await QRCode.toBuffer(targetUrl, {
      width: options.size,
      margin: 2,
      color: {
        dark: "#142626",
        light: "#ffffff",
      },
    });
    return { format: "png" as const, buffer };
  }

  const svg = await QRCode.toString(targetUrl, {
    type: "svg",
    width: options.size,
    margin: 2,
    color: {
      dark: "#142626",
      light: "#ffffff",
    },
  });

  return { format: "svg" as const, svg };
}
