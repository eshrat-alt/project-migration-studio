// Sends owner notification emails through Resend (https://resend.com).
// Env vars: RESEND_API_KEY (required to send), OWNER_EMAIL, EMAIL_FROM (optional).
// Missing key is not fatal: the order/message is still saved and the shop keeps working.

import { CircuitBreaker } from "./circuit-breaker";
import { logError, logWarn } from "./logger.server";

const RESEND_API_URL = "https://api.resend.com/emails";

// After 5 consecutive Resend failures, stop calling it for 60s so a slow or
// down email provider never delays order placement.
const resendBreaker = new CircuitBreaker("resend", { failureThreshold: 5, cooldownMs: 60_000 });

export interface OwnerEmailInput {
  subject: string;
  text: string;
  replyTo?: string;
  idempotencyKey?: string;
}

export async function sendOwnerEmail(input: OwnerEmailInput): Promise<boolean> {
  const apiKey = process.env["RESEND_API_KEY"];
  const to = process.env["OWNER_EMAIL"] ?? "alibhutto2007@gmail.com";
  const from = process.env["EMAIL_FROM"] ?? "Alyara Perfumes <onboarding@resend.dev>";

  if (!apiKey) {
    logWarn("email_skipped_not_configured", { provider: "resend" });
    return false;
  }
  if (!resendBreaker.canAttempt()) {
    logWarn("email_skipped_circuit_open", { provider: "resend", state: resendBreaker.state });
    return false;
  }

  // Single retry only on transient failures; Idempotency-Key prevents duplicates.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(RESEND_API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          ...(input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : {}),
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject: input.subject,
          text: input.text,
          ...(input.replyTo ? { reply_to: input.replyTo } : {}),
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) {
        resendBreaker.onSuccess();
        return true;
      }
      if (response.status < 500) {
        // The provider answered; a 4xx is our request, not an outage.
        resendBreaker.onSuccess();
        logError("email_rejected", { provider: "resend", status: response.status });
        return false;
      }
      resendBreaker.onFailure();
      if (attempt === 1) {
        logError("email_failed", { provider: "resend", status: response.status });
        return false;
      }
    } catch (error) {
      resendBreaker.onFailure();
      if (attempt === 1) {
        logError("email_error", { provider: "resend", error });
        return false;
      }
    }
  }
  return false;
}
