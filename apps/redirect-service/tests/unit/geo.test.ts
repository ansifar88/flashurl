import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Request } from "express";

import { extractGeoMetadata } from "../../src/utils/geo";

interface MockRequestOptions {
  headers?: Record<string, string>;
  ip?: string;
  remoteAddress?: string;
}

function mockRequest(options: MockRequestOptions = {}): Request {
  const normalized = Object.fromEntries(
    Object.entries(options.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]),
  );
  return {
    get: (name: string) => normalized[name.toLowerCase()],
    ip: options.ip,
    socket: {
      remoteAddress: options.remoteAddress,
    },
  } as unknown as Request;
}

describe("extractGeoMetadata", () => {
  it("extracts valid 2-letter country and region headers with top priority", () => {
    const geo = extractGeoMetadata(
      mockRequest({
        headers: {
          "CF-IPCountry": "us",
          "X-Vercel-IP-Country-Region": "CA",
        },
        ip: "127.0.0.1",
      }),
    );
    assert.deepEqual(geo, { countryCode: "US", region: "CA" });
  });

  it("ignores unknown/Tor country placeholders when no client IP is available", () => {
    assert.deepEqual(
      extractGeoMetadata(mockRequest({ headers: { "CF-IPCountry": "XX" } })),
      {
        countryCode: null,
        region: null,
      },
    );
    assert.deepEqual(
      extractGeoMetadata(mockRequest({ headers: { "CF-IPCountry": "T1" } })),
      {
        countryCode: null,
        region: null,
      },
    );
    assert.deepEqual(extractGeoMetadata(mockRequest()), {
      countryCode: null,
      region: null,
    });
  });

  it("resolves public client IPs via GeoIP lookup when proxy headers lack country", () => {
    const geo = extractGeoMetadata(
      mockRequest({
        headers: { "X-Forwarded-For": "8.8.8.8, 10.0.0.1" },
      }),
    );
    assert.equal(geo.countryCode, "US");
  });

  it("strips IPv4-mapped IPv6 prefix and marks loopback/private IPs as LOCAL", () => {
    assert.deepEqual(
      extractGeoMetadata(mockRequest({ remoteAddress: "::ffff:127.0.0.1" })),
      {
        countryCode: "LOCAL",
        region: "Local Network",
      },
    );
    assert.deepEqual(
      extractGeoMetadata(mockRequest({ ip: "::1" })),
      {
        countryCode: "LOCAL",
        region: "Local Network",
      },
    );
    assert.deepEqual(
      extractGeoMetadata(
        mockRequest({ headers: { "X-Forwarded-For": "192.168.1.42" } }),
      ),
      {
        countryCode: "LOCAL",
        region: "Local Network",
      },
    );
  });
});
