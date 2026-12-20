export interface ParsedUserAgent {
  deviceType: "Desktop" | "Mobile" | "Tablet" | "Bot" | "Unknown";
  browser: string;
  os: string;
  isBot: boolean;
}

const BOT_PATTERN =
  /\b(bot|crawler|spider|slurp|mediapartners|facebookexternalhit|whatsapp|telegrambot|twitterbot|linkedinbot|slackbot|discordbot|bingpreview|googlebot|yandex|baiduspider|duckduckbot|semrush|ahrefs|mj12bot|headlesschrome|phantomjs|lighthouse|pingdom|uptimerobot)\b|curl\/|wget\/|python-requests|python-urllib|go-http-client|axios\/|node-fetch|postmanruntime/i;

export function parseUserAgent(rawUserAgent: string | null): ParsedUserAgent {
  if (!rawUserAgent || !rawUserAgent.trim()) {
    return {
      deviceType: "Unknown",
      browser: "Unknown",
      os: "Unknown",
      isBot: false,
    };
  }

  const ua = rawUserAgent.trim();
  const isBot = BOT_PATTERN.test(ua);

  // OS detection
  let os = "Unknown";
  if (/iphone|ipad|ipod/i.test(ua)) os = "iOS";
  else if (/android/i.test(ua)) os = "Android";
  else if (/cros/i.test(ua)) os = "ChromeOS";
  else if (/windows/i.test(ua)) os = "Windows";
  else if (/mac os x|macintosh/i.test(ua)) os = "macOS";
  else if (/linux/i.test(ua)) os = "Linux";

  // Browser detection
  let browser = "Unknown";
  if (/curl\//i.test(ua)) browser = "curl";
  else if (/edg\//i.test(ua) || /edge\//i.test(ua)) browser = "Edge";
  else if (/opr\//i.test(ua) || /opera/i.test(ua)) browser = "Opera";
  else if (/samsungbrowser/i.test(ua)) browser = "Samsung Internet";
  else if (/firefox|fxios/i.test(ua)) browser = "Firefox";
  else if (/chrome|crios/i.test(ua) && !/edg|opr/i.test(ua)) browser = "Chrome";
  else if (/safari/i.test(ua) && !/chrome|crios|android/i.test(ua)) browser = "Safari";
  else if (isBot) browser = "Automated / Bot";

  // Device type detection
  let deviceType: ParsedUserAgent["deviceType"] = "Unknown";
  if (isBot) {
    deviceType = "Bot";
  } else if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) {
    deviceType = "Tablet";
  } else if (/mobile|iphone|ipod|android.*mobile|blackberry|iemobile|opera mini/i.test(ua)) {
    deviceType = "Mobile";
  } else if (os === "Windows" || os === "macOS" || os === "Linux" || os === "ChromeOS") {
    deviceType = "Desktop";
  }

  return {
    deviceType,
    browser,
    os,
    isBot,
  };
}
