import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";

import { AppError, ErrorCode } from "@flashurl/errors";

import {
  isValidShortCode,
  UrlEventType,
  type UrlClickedEvent,
} from "@flashurl/contracts";

import { resolveShortCode } from "../services/redirect.service";

import { publishClickEvent } from "../../../infrastructure/kafka/producers/click-event.producer";
import { extractGeoMetadata } from "../../../utils/geo";

export async function handleRedirect(
  req: Request,
  res: Response,
): Promise<void> {
  const shortCode = req.params.shortCode;

  if (!isValidShortCode(shortCode)) {
    throw new AppError(ErrorCode.INVALID_SHORT_CODE);
  }

  // 1. Resolve and validate the short URL.
  const url = await resolveShortCode(shortCode);

  // 2. Return the redirect immediately.
  res.redirect(302, url.originalUrl);

  // 3. Prepare click event metadata (privacy-safe coarse geo, no raw IP PII).
  const geo = extractGeoMetadata(req);

  const clickEvent: UrlClickedEvent = {
    eventId: randomUUID(),
    eventType: UrlEventType.CLICKED,
    eventVersion: 1,
    occurredAt: new Date().toISOString(),
    aggregateId: shortCode,
    payload: {
      shortCode,
      referrer: req.get("referer") ?? null,
      userAgent: req.get("user-agent") ?? null,
      ipAddress: null,
      countryCode: geo.countryCode,
      region: geo.region,
    },
  };

  // 4. Publish asynchronously without awaiting Kafka.
  publishClickEvent(clickEvent);
}
