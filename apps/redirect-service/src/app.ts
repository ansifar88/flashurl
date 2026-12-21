
import express from "express";
import { healthRouter } from "./health/health.routes";
import { metrics } from "./metrics";
import { redirectRouter } from "./modules/redirect/routes/redirect.routes";
import { errorHandler } from "./middleware/error-handler";

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", true);
app.use(metrics.httpMetricsMiddleware);

app.use(express.json({ limit: "1mb" }));

app.use(healthRouter);
app.get("/metrics", metrics.metricsHandler);
app.use(redirectRouter);

// Error handler must be registered last.
app.use(errorHandler);

export { app };
