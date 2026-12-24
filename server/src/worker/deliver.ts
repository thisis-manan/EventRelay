import { env, MAX_RESPONSE_SNIPPET, REQUEST_TIMEOUT_MS } from "../config/env.js";
import { Delivery } from "../models/Delivery.js";
import { DeliveryAttempt } from "../models/DeliveryAttempt.js";
import { Endpoint } from "../models/Endpoint.js";
import { Event } from "../models/Event.js";
import { recordEndpointOutcome } from "../services/endpointService.js";
import { isDuplicateKey } from "../utils/errors.js";
import { signatureHeader } from "../utils/hmac.js";
import { hasAttemptsLeft, nextAttemptAtFromFailure } from "../utils/retry.js";
import { logger } from "../utils/logger.js";
import { assertSafeEndpointUrl } from "../utils/urlSafety.js";

function snippet(text: string): string {
  return text.slice(0, MAX_RESPONSE_SNIPPET);
}

async function finishClaim(
  deliveryId: string,
  workerId: string,
  update: Record<string, unknown>
): Promise<boolean> {
  const result = await Delivery.updateOne(
    { deliveryId, status: "delivering", lockedBy: workerId },
    { $set: update }
  );
  return result.modifiedCount === 1;
}

export async function processClaimedDelivery(deliveryId: string, workerId: string): Promise<void> {
  const delivery = await Delivery.findOne({ deliveryId, status: "delivering", lockedBy: workerId });
  if (!delivery) {
    return;
  }

  const [event, endpoint] = await Promise.all([
    Event.findById(delivery.eventId),
    Endpoint.findById(delivery.endpointId)
  ]);

  if (!event || !endpoint || !endpoint.enabled) {
    await finishClaim(delivery.deliveryId, workerId, {
      status: "cancelled",
      lastError: "Endpoint missing or disabled",
      lockedUntil: null,
      lockedBy: null
    });
    return;
  }

  const rawBody = JSON.stringify({
    id: event._id.toString(),
    type: event.type,
    createdAt: event.createdAt,
    data: event.payload
  });
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const started = Date.now();
  let statusCode: number | undefined;
  let error: string | undefined;
  let responseBodySnippet: string | undefined;
  let retryAfterHeader: string | null = null;

  try {
    assertSafeEndpointUrl(endpoint.url, env.allowPrivateEndpointUrls);
    const response = await fetch(endpoint.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": "EventRelay/1.0",
        "x-eventrelay-id": delivery.deliveryId,
        "x-eventrelay-timestamp": timestamp,
        "x-eventrelay-signature": signatureHeader(endpoint.secret, timestamp, rawBody)
      },
      body: rawBody,
      redirect: "manual",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    statusCode = response.status;
    retryAfterHeader = response.headers.get("retry-after");
    responseBodySnippet = snippet(await response.text());
    if (statusCode >= 300 && statusCode < 400) {
      error = `Redirects are not followed (${statusCode})`;
    } else if (statusCode < 200 || statusCode >= 300) {
      error = `Receiver returned ${statusCode}`;
    }
  } catch (err) {
    error = err instanceof Error ? err.message : "Delivery failed";
  }

  const latencyMs = Date.now() - started;
  const attemptNumber = delivery.attemptCount + 1;
  const succeeded = !error && statusCode !== undefined && statusCode >= 200 && statusCode < 300;

  let nextStatus: "succeeded" | "retrying" | "dead";
  let nextAttemptAt: Date | undefined;
  if (succeeded) {
    nextStatus = "succeeded";
  } else if (hasAttemptsLeft(attemptNumber)) {
    nextStatus = "retrying";
    nextAttemptAt = nextAttemptAtFromFailure({
      attemptCount: attemptNumber,
      retryAfterHeader
    });
  } else {
    nextStatus = "dead";
  }

  const owned = await finishClaim(delivery.deliveryId, workerId, {
    status: nextStatus,
    attemptCount: attemptNumber,
    lastStatusCode: statusCode ?? null,
    lastError: succeeded ? null : error,
    lastLatencyMs: latencyMs,
    lockedUntil: null,
    lockedBy: null,
    ...(nextAttemptAt ? { nextAttemptAt } : {})
  });
  if (!owned) {
    return;
  }

  try {
    await DeliveryAttempt.create({
      deliveryId: delivery.deliveryId,
      attemptNumber,
      statusCode,
      latencyMs,
      error,
      responseBodySnippet
    });
  } catch (err) {
    if (!isDuplicateKey(err)) {
      throw err;
    }
  }

  await recordEndpointOutcome(endpoint._id.toString(), {
    succeeded,
    statusCode,
    becameDead: nextStatus === "dead"
  });

  if (succeeded) {
    logger.info({ deliveryId: delivery.deliveryId, statusCode, latencyMs }, "delivery succeeded");
    return;
  }
  if (nextStatus === "retrying") {
    logger.warn({ deliveryId: delivery.deliveryId, error, attemptNumber }, "delivery scheduled for retry");
    return;
  }
  logger.error({ deliveryId: delivery.deliveryId, error }, "delivery moved to dead");
}
