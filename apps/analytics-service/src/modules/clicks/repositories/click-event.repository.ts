import { UniqueConstraintError } from "sequelize";
import type { UrlClickedEvent } from "@flashurl/contracts";

import { ClickEvent } from "../models/click-event.model";
import { parseUserAgent } from "../../../utils/user-agent";

export async function saveClickEvent(
  event: UrlClickedEvent,
): Promise<boolean> {
  const parsedUa = parseUserAgent(event.payload.userAgent);
  const countryCode = event.payload.countryCode?.trim().toUpperCase() || null;
  const region = event.payload.region?.trim() || null;

  try {
    await ClickEvent.create({
      eventId: event.eventId,
      shortCode: event.payload.shortCode,
      referrer: event.payload.referrer,
      userAgent: event.payload.userAgent,
      deviceType: parsedUa.deviceType,
      browser: parsedUa.browser,
      os: parsedUa.os,
      isBot: parsedUa.isBot,
      countryCode,
      region,
      clickedAt: new Date(event.occurredAt),
    });

    return true;
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      return false;
    }

    throw error;
  }
}
