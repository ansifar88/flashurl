import { UniqueConstraintError } from "sequelize";
import type { UrlClickedEvent } from "@flashurl/contracts";

import { ClickEvent } from "../models/click-event.model";
import { parseUserAgent } from "../../../utils/user-agent";

function toClickEventRecord(event: UrlClickedEvent) {
  const parsedUa = parseUserAgent(event.payload.userAgent);
  const countryCode = event.payload.countryCode?.trim().toUpperCase() || null;
  const region = event.payload.region?.trim() || null;

  return {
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
  };
}

export async function saveClickEvent(
  event: UrlClickedEvent,
): Promise<boolean> {
  try {
    await ClickEvent.create(toClickEventRecord(event));

    return true;
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      return false;
    }

    throw error;
  }
}

export async function saveClickEventsBatch(
  events: UrlClickedEvent[],
): Promise<number> {
  if (events.length === 0) {
    return 0;
  }

  const created = await ClickEvent.bulkCreate(
    events.map(toClickEventRecord),
    {
      ignoreDuplicates: true,
    },
  );

  return created.length;
}
