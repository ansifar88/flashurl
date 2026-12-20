import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { AppError, ErrorCode } from "@flashurl/errors";
import { isReservedShortCode, isValidShortCode } from "@flashurl/contracts";
import { assertSafeDestinationUrl } from "../../src/utils/url-safety";

describe("assertSafeDestinationUrl", () => {
  it("allows valid public HTTP and HTTPS URLs", () => {
    assert.doesNotThrow(() =>
      assertSafeDestinationUrl("https://example.com/docs?q=1", "http://localhost:4002"),
    );
    assert.doesNotThrow(() =>
      assertSafeDestinationUrl("http://flashurl.io/pricing", "http://localhost:4002"),
    );
  });

  it("blocks localhost, loopback, private, and link-local addresses", () => {
    const blockedUrls = [
      "http://localhost:3000/dashboard",
      "http://127.0.0.1:4000/health",
      "http://10.0.0.1/admin",
      "http://172.16.5.4/internal",
      "http://192.168.1.1",
      "http://169.254.169.254/latest/meta-data/",
      "http://[::1]:8080/",
      "http://[::ffff:127.0.0.1]/",
      "https://metadata.google.internal/computeMetadata/v1/",
      "https://user:pass@example.com/",
      "http://2130706433/",
    ];

    for (const url of blockedUrls) {
      assert.throws(
        () => assertSafeDestinationUrl(url, "http://localhost:4002"),
        (err: unknown) =>
          err instanceof AppError &&
          err.code === ErrorCode.UNSAFE_DESTINATION_URL,
        `Expected ${url} to be blocked`,
      );
    }
  });

  it("blocks self-referential redirect domain URLs", () => {
    assert.throws(
      () =>
        assertSafeDestinationUrl(
          "https://short.example.com/abc",
          "https://short.example.com",
        ),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === ErrorCode.UNSAFE_DESTINATION_URL,
    );
  });
});

describe("custom alias / short code validation", () => {
  it("accepts valid 3-16 char aliases and 10-char Base62 codes", () => {
    assert.equal(isValidShortCode("my-link"), true);
    assert.equal(isValidShortCode("launch_26"), true);
    assert.equal(isValidShortCode("abc"), true);
    assert.equal(isValidShortCode("WQmLux6LS8"), true);
  });

  it("rejects invalid aliases and catches reserved words", () => {
    assert.equal(isValidShortCode("ab"), false);
    assert.equal(isValidShortCode("-bad"), false);
    assert.equal(isValidShortCode("bad-"), false);
    assert.equal(isValidShortCode("a".repeat(17)), false);
    assert.equal(isReservedShortCode("health"), true);
    assert.equal(isReservedShortCode("Dashboard"), true);
    assert.equal(isReservedShortCode("my-campaign"), false);
  });
});
