import { env } from "../config/env";

interface MailPayload {
  to: string;
  subject: string;
  text: string;
  actionUrl: string;
}

async function deliverEmail(payload: MailPayload): Promise<void> {
  if (env.EMAIL_WEBHOOK_URL) {
    try {
      const response = await fetch(env.EMAIL_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: payload.to,
          subject: payload.subject,
          text: payload.text,
          actionUrl: payload.actionUrl,
        }),
        signal: AbortSignal.timeout(5_000),
      });

      if (!response.ok) {
        console.error(
          `[Mailer] Email webhook responded with status ${response.status}`,
        );
      }
      return;
    } catch (error) {
      console.error("[Mailer] Email webhook delivery failed:", error);
      return;
    }
  }

  if (env.NODE_ENV !== "production") {
    console.log(
      `[Mailer] (${payload.subject}) To: ${payload.to} | Action URL: ${payload.actionUrl}`,
    );
  }
}

export async function sendVerificationEmail(
  email: string,
  name: string,
  rawToken: string,
): Promise<void> {
  const baseUrl = env.APP_WEB_URL.replace(/\/+$/, "");
  const actionUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;

  await deliverEmail({
    to: email,
    subject: "Verify your FlashURL email address",
    text: `Hi ${name},\n\nVerify your FlashURL email address by opening:\n${actionUrl}\n\nThis link expires in 24 hours.`,
    actionUrl,
  });
}

export async function sendPasswordResetEmail(
  email: string,
  name: string,
  rawToken: string,
): Promise<void> {
  const baseUrl = env.APP_WEB_URL.replace(/\/+$/, "");
  const actionUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

  await deliverEmail({
    to: email,
    subject: "Reset your FlashURL password",
    text: `Hi ${name},\n\nReset your FlashURL password by opening:\n${actionUrl}\n\nThis link expires in 1 hour. If you didn't request this, you can safely ignore this email.`,
    actionUrl,
  });
}
