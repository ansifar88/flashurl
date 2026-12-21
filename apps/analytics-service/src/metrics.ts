import { createServiceMetrics } from "@flashurl/observability";
import { env } from "./config/env";

export const metrics = createServiceMetrics(env.SERVICE_NAME);
