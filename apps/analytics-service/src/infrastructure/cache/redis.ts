import Redis from "ioredis";
import { env } from "../../config/env";

export const analyticsRedis = new Redis({
  host: env.REDIS_HOST,
  port: env.REDIS_PORT,
  password: env.REDIS_PASSWORD || undefined,
  db: env.REDIS_DB,
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
  keyPrefix: "flashurl:analytics:",
  retryStrategy(times) {
    return Math.min(times * 1000, 5000);
  },
});

analyticsRedis.on("error", (error) => {
  console.error("[Analytics Redis] Connection error:", error.message);
});

export async function connectAnalyticsRedis(): Promise<void> {
  try {
    if (analyticsRedis.status === "wait") {
      await analyticsRedis.connect();
    }
    await analyticsRedis.ping();
    console.log("[Analytics Redis] Connected");
  } catch (error) {
    // Non-fatal: analytics reads fall back cleanly to MySQL when Redis is unavailable.
    console.warn(
      "[Analytics Redis] Unavailable at startup, using MySQL fallback:",
      error instanceof Error ? error.message : error,
    );
  }
}

export async function disconnectAnalyticsRedis(): Promise<void> {
  if (analyticsRedis.status !== "end") {
    await analyticsRedis.quit().catch(() => {
      analyticsRedis.disconnect();
    });
  }
}
