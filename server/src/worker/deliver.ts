import { MAX_RESPONSE_SNIPPET, REQUEST_TIMEOUT_MS } from "../config/env.js";
import { Delivery } from "../models/Delivery.js";
import { DeliveryAttempt } from "../models/DeliveryAttempt.js";
import { Endpoint } from "../models/Endpoint.js";
import { Event } from "../models/Event.js";
import { recordEndpointOutcome } from "../services/endpointService.js";
import { signatureHeader } from "../utils/hmac.js";
import { hasAttemptsLeft, nextAttemptAtFromFailure } from "../utils/retry.js";
import { logger } from "../utils/logger.js";

function snippet(text: string): string {
  return text.slice(0, MAX_RESPONSE_SNIPPET);
}

export async function processClaimedDelivery(deliveryId: string): Promise<void> {
  const delivery = await Delivery.findOne({ deliveryId });
  if (!delivery || delivery.status !== "delivering") {
    return;
  }

  const [event, endpoint] = await Promise.all([
    Event.findById(delivery.eventId),
    Endpoint.findById(delivery.endpointId)
  ]);

  if (!event || !endpoint || !endpoint.enabled) {
    await Delivery.updateOne(
      { _id: delivery._id },
      {
        $set: {
          status: "cancelled",
          lastError: "Endpoint missing or disabled",
          lockedUntil: null,
          lockedBy: null
        }
      }
    );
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
  await DeliveryAttempt.create({
    deliveryId: delivery.deliveryId,
    attemptNumber,
    statusCode,
    latencyMs,
    error,
    responseBodySnippet
  });

  const succeeded = !error && statusCode !== undefined && statusCode >= 200 && statusCode < 300;
  if (succeeded) {
    await Delivery.updateOne(
      { _id: delivery._id },
      {
        $set: {
          status: "succeeded",
          attemptCount: attemptNumber,
          lastStatusCode: statusCode,
          lastError: null,
          lastLatencyMs: latencyMs,
          lockedUntil: null,
          lockedBy: null
        }
      }
    );
    await recordEndpointOutcome(endpoint._id.toString(), {
      succeeded: true,
      statusCode,
      becameDead: false
    });
    logger.info({ deliveryId: delivery.deliveryId, statusCode, latencyMs }, "delivery succeeded");
    return;
  }

  if (hasAttemptsLeft(attemptNumber)) {
    await Delivery.updateOne(
      { _id: delivery._id },
      {
        $set: {
          status: "retrying",
          attemptCount: attemptNumber,
          nextAttemptAt: nextAttemptAtFromFailure({
            attemptCount: attemptNumber,
            retryAfterHeader
          }),
          lastStatusCode: statusCode,
          lastError: error,
          lastLatencyMs: latencyMs,
          lockedUntil: null,
          lockedBy: null
        }
      }
    );
    await recordEndpointOutcome(endpoint._id.toString(), {
      succeeded: false,
      statusCode,
      becameDead: false
    });
    logger.warn({ deliveryId: delivery.deliveryId, error, attemptNumber }, "delivery scheduled for retry");
    return;
  }

  await Delivery.updateOne(
    { _id: delivery._id },
    {
      $set: {
        status: "dead",
        attemptCount: attemptNumber,
        lastStatusCode: statusCode,
        lastError: error,
        lastLatencyMs: latencyMs,
        lockedUntil: null,
        lockedBy: null
      }
    }
  );
  await recordEndpointOutcome(endpoint._id.toString(), {
    succeeded: false,
    statusCode,
    becameDead: true
  });
  logger.error({ deliveryId: delivery.deliveryId, error }, "delivery moved to dead");
}
