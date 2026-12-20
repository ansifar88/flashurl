"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, HeartPulse, RefreshCw, Server } from "lucide-react";

import {
  getAdminSystemHealth,
  getGatewayHealthProbe,
  getGatewayReadinessProbe,
} from "@/services/admin.service";
import { notifyApiError } from "@/lib/notifications";
import type { AdminSystemHealth, GatewayHealthProbe } from "@/types/admin";
import { formatDateTime } from "@/lib/utils/url";
import { AdminCapabilityBanner } from "@/components/admin/AdminCapabilityBanner";
import { Skeleton } from "@/components/ui/Skeleton";

export default function AdminSystemPage() {
  const [gatewayHealth, setGatewayHealth] =
    useState<GatewayHealthProbe | null>(null);
  const [gatewayReady, setGatewayReady] =
    useState<GatewayHealthProbe | null>(null);
  const [gatewayError, setGatewayError] = useState<string | null>(null);

  const [systemHealth, setSystemHealth] = useState<AdminSystemHealth | null>(
    null,
  );
  const [systemError, setSystemError] = useState<unknown>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadHealth() {
      setIsLoading(true);
      setGatewayError(null);
      setSystemError(null);

      const [gwHealthRes, gwReadyRes, adminHealthRes] =
        await Promise.allSettled([
          getGatewayHealthProbe(controller.signal),
          getGatewayReadinessProbe(controller.signal),
          getAdminSystemHealth(controller.signal),
        ]);

      if (controller.signal.aborted) return;

      if (gwHealthRes.status === "fulfilled") {
        setGatewayHealth(gwHealthRes.value);
      } else {
        setGatewayHealth(null);
        setGatewayError("API Gateway /health check failed.");
        notifyApiError(
          gwHealthRes.reason,
          "API Gateway health probe failed.",
          "admin-system-gw-error",
        );
      }

      if (gwReadyRes.status === "fulfilled") {
        setGatewayReady(gwReadyRes.value);
      } else {
        setGatewayReady(null);
      }

      if (adminHealthRes.status === "fulfilled") {
        setSystemHealth(adminHealthRes.value.data);
      } else {
        setSystemHealth(null);
        setSystemError(adminHealthRes.reason);
        notifyApiError(
          adminHealthRes.reason,
          "Unable to load downstream service health.",
          "admin-system-error",
        );
      }

      setIsLoading(false);
    }

    void loadHealth();
    return () => controller.abort();
  }, [reloadKey]);

  return (
    <div className="dashboard-page">
      <div className="page-header-row">
        <div>
          <p className="eyebrow">OBSERVABILITY</p>
          <h1>System Health &amp; Dependencies</h1>
          <p className="welcome-description">
            Live status reported by the API Gateway and backend microservice
            health checks.
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setReloadKey((k) => k + 1)}
            disabled={isLoading}
          >
            <RefreshCw size={14} />
            Recheck services
          </button>
        </div>
      </div>

      <section className="content-card">
        <div className="section-heading" style={{ marginBottom: 14 }}>
          <div>
            <p className="eyebrow">VERIFIED GATEWAY PROBES</p>
            <h2>API Gateway &amp; Redis</h2>
          </div>
          {gatewayHealth && (
            <span className="status-pill-neutral">
              <CheckCircle2 size={13} />
              Checked{" "}
              {gatewayHealth.timestamp
                ? formatDateTime(gatewayHealth.timestamp)
                : "just now"}
            </span>
          )}
        </div>

        {isLoading ? (
          <Skeleton style={{ height: 96, width: "100%" }} />
        ) : gatewayError ? (
          <p className="form-alert-error">{gatewayError}</p>
        ) : (
          <div className="admin-health-grid">
            <article className="admin-health-card">
              <div className="admin-health-header">
                <strong>
                  <Server size={15} style={{ verticalAlign: "middle", marginRight: 6 }} />
                  {gatewayHealth?.service ?? "api-gateway"}
                </strong>
                <span
                  className={`url-status ${
                    gatewayHealth?.status === "healthy"
                      ? "url-status-active"
                      : "url-status-deleted"
                  }`}
                >
                  <span className="url-status-dot" aria-hidden="true" />
                  {gatewayHealth?.status ?? "unknown"}
                </span>
              </div>
              <div className="admin-health-deps">
                <span className="admin-dep-pill ok">HTTP Liveness: OK</span>
                <span
                  className={`admin-dep-pill ${
                    gatewayReady?.dependencies?.redis === "connected"
                      ? "ok"
                      : "bad"
                  }`}
                >
                  Redis: {String(gatewayReady?.dependencies?.redis ?? "unknown")}
                </span>
              </div>
            </article>
          </div>
        )}
      </section>

      <section className="content-card">
        <div className="section-heading" style={{ marginBottom: 14 }}>
          <div>
            <p className="eyebrow">DOWNSTREAM MICROSERVICES</p>
            <h2>URL, Redirect, User &amp; Analytics Services</h2>
          </div>
        </div>

        {systemError !== null && (
          <AdminCapabilityBanner
            error={systemError}
            endpoint="GET /api/v1/admin/system/health"
            featureName="Aggregated microservice health telemetry"
            onRetry={() => setReloadKey((k) => k + 1)}
          />
        )}

        {isLoading ? (
          <Skeleton style={{ height: 120, width: "100%", marginTop: 14 }} />
        ) : systemHealth && systemHealth.services.length > 0 ? (
          <div className="admin-health-grid" style={{ marginTop: 14 }}>
            {systemHealth.services.map((svc) => {
              const healthy =
                svc.status === "healthy" ||
                svc.status === "ready" ||
                svc.status === "ok";
              return (
                <article key={svc.service} className="admin-health-card">
                  <div className="admin-health-header">
                    <strong>
                      <HeartPulse
                        size={15}
                        style={{ verticalAlign: "middle", marginRight: 6 }}
                      />
                      {svc.service}
                    </strong>
                    <span
                      className={`url-status ${
                        healthy ? "url-status-active" : "url-status-deleted"
                      }`}
                    >
                      <span className="url-status-dot" aria-hidden="true" />
                      {svc.status}
                    </span>
                  </div>

                  {svc.dependencies && (
                    <div className="admin-health-deps">
                      {Object.entries(svc.dependencies).map(([dep, val]) => {
                        const depOk = val === true || val === "connected";
                        return (
                          <span
                            key={dep}
                            className={`admin-dep-pill ${depOk ? "ok" : "bad"}`}
                          >
                            {dep}: {String(val)}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : null}
      </section>
    </div>
  );
}
