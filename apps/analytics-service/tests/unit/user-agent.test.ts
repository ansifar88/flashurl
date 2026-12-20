import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { parseUserAgent } from "../../src/utils/user-agent";

describe("parseUserAgent", () => {
  it("handles null and empty user agents gracefully", () => {
    assert.deepEqual(parseUserAgent(null), {
      deviceType: "Unknown",
      browser: "Unknown",
      os: "Unknown",
      isBot: false,
    });
    assert.deepEqual(parseUserAgent("   "), {
      deviceType: "Unknown",
      browser: "Unknown",
      os: "Unknown",
      isBot: false,
    });
  });

  it("classifies desktop browsers and operating systems", () => {
    const chromeMac = parseUserAgent(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    );
    assert.deepEqual(chromeMac, {
      deviceType: "Desktop",
      browser: "Chrome",
      os: "macOS",
      isBot: false,
    });

    const firefoxWin = parseUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0",
    );
    assert.deepEqual(firefoxWin, {
      deviceType: "Desktop",
      browser: "Firefox",
      os: "Windows",
      isBot: false,
    });
  });

  it("classifies mobile and tablet user agents", () => {
    const iphoneSafari = parseUserAgent(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    );
    assert.deepEqual(iphoneSafari, {
      deviceType: "Mobile",
      browser: "Safari",
      os: "iOS",
      isBot: false,
    });

    const ipad = parseUserAgent(
      "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    );
    assert.equal(ipad.deviceType, "Tablet");
    assert.equal(ipad.os, "iOS");
    assert.equal(ipad.isBot, false);
  });

  it("detects bots, crawlers, and CLI tools", () => {
    const googlebot = parseUserAgent(
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    );
    assert.equal(googlebot.isBot, true);
    assert.equal(googlebot.deviceType, "Bot");

    const curl = parseUserAgent("curl/8.7.1");
    assert.equal(curl.isBot, true);
    assert.equal(curl.deviceType, "Bot");
    assert.equal(curl.browser, "curl");
  });
});
