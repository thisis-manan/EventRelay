import { AUTO_PAUSE_DEAD_THRESHOLD, env, LIST_LIMIT } from "../config/env.js";
import { Delivery } from "../models/Delivery.js";
import { Endpoint } from "../models/Endpoint.js";
import { createSigningSecret } from "../utils/crypto.js";
import { AppError } from "../utils/errors.js";
import { logger } from "../utils/logger.js";
import { assertSafeEndpointUrl } from "../utils/urlSafety.js";

export async function listEndpoints(userId: string) {
  return Endpoint.find({ userId }).sort({ createdAt: -1 }).limit(LIST_LIMIT);
}

export async function getEndpoint(userId: string, id: string) {
  const endpoint = await Endpoint.findOne({ _id: id, userId });
  if (!endpoint) {
    throw new AppError(404, "NOT_FOUND", "Endpoint not found");
  }
  return endpoint;
}

export async function createEndpoint(
  userId: string,
  input: { url: string; description?: string; eventTypes?: string[] }
) {
  assertSafeEndpointUrl(input.url, env.allowPrivateEndpointUrls);
  return Endpoint.create({
    userId,
    url: input.url,
    description: input.description ?? "",
    eventTypes: input.eventTypes ?? [],
    secret: createSigningSecret(),
    enabled: true
  });
}

export async function updateEndpoint(
  userId: string,
  id: string,
  input: { url?: string; description?: string; eventTypes?: string[] }
) {
  if (input.url) {
    assertSafeEndpointUrl(input.url, env.allowPrivateEndpointUrls);
  }
  const endpoint = await Endpoint.findOneAndUpdate({ _id: id, userId }, input, { returnDocument: "after" });
  if (!endpoint) {
    throw new AppError(404, "NOT_FOUND", "Endpoint not found");
  }
  return endpoint;
}

async function cancelOutstanding(userId: string, endpointId: string) {
  await Delivery.updateMany(
    {
      userId,
      endpointId,
      status: { $in: ["pending", "retrying", "delivering"] }
    },
    {
      $set: {
        status: "cancelled",
        lastError: "Endpoint disabled or deleted",
        lockedUntil: null,
        lockedBy: null
      }
    }
  );
}

export async function setEndpointEnabled(userId: string, id: string, enabled: boolean) {
  const update = enabled
    ? { enabled: true, disabledReason: null, consecutiveDeadCount: 0 }
    : { enabled: false, disabledReason: "manual" };
  const endpoint = await Endpoint.findOneAndUpdate({ _id: id, userId }, update, { returnDocument: "after" });
  if (!endpoint) {
    throw new AppError(404, "NOT_FOUND", "Endpoint not found");
  }
  if (!enabled) {
    await cancelOutstanding(userId, id);
  }
  return endpoint;
}

export async function recordEndpointOutcome(
  endpointId: string,
  outcome: { succeeded: boolean; statusCode?: number; becameDead: boolean }
) {
  const now = new Date();
  if (outcome.succeeded) {
    await Endpoint.updateOne(
      { _id: endpointId },
      {
        $set: {
          consecutiveDeadCount: 0,
          lastSuccessAt: now,
          lastStatusCode: outcome.statusCode ?? null
        }
      }
    );
    return;
  }

  await Endpoint.updateOne(
    { _id: endpointId },
    {
      $set: {
        lastFailureAt: now,
        lastStatusCode: outcome.statusCode ?? null
      },
      ...(outcome.becameDead ? { $inc: { consecutiveDeadCount: 1 } } : {})
    }
  );

  if (!outcome.becameDead) {
    return;
  }

  const endpoint = await Endpoint.findById(endpointId);
  if (!endpoint || !endpoint.enabled || endpoint.consecutiveDeadCount < AUTO_PAUSE_DEAD_THRESHOLD) {
    return;
  }

  const reason = `auto: ${endpoint.consecutiveDeadCount} consecutive dead deliveries`;
  await Endpoint.updateOne(
    { _id: endpoint._id, enabled: true },
    { $set: { enabled: false, disabledReason: reason } }
  );
  await cancelOutstanding(endpoint.userId.toString(), endpoint._id.toString());
  logger.warn({ endpointId, reason }, "endpoint auto-paused after repeated dead deliveries");
}

export async function deleteEndpoint(userId: string, id: string) {
  const endpoint = await Endpoint.findOneAndDelete({ _id: id, userId });
  if (!endpoint) {
    throw new AppError(404, "NOT_FOUND", "Endpoint not found");
  }
  await cancelOutstanding(userId, id);
  return endpoint;
}

export function serializeEndpoint(endpoint: {
  _id: { toString(): string };
  url: string;
  description?: string | null;
  secret: string;
  eventTypes: string[];
  enabled: boolean;
  disabledReason?: string | null;
  consecutiveDeadCount?: number | null;
  lastSuccessAt?: Date | null;
  lastFailureAt?: Date | null;
  lastStatusCode?: number | null;
  createdAt?: Date;
  updatedAt?: Date;
}) {
  return {
    id: endpoint._id.toString(),
    url: endpoint.url,
    description: endpoint.description ?? "",
    secret: endpoint.secret,
    eventTypes: endpoint.eventTypes,
    enabled: endpoint.enabled,
    disabledReason: endpoint.disabledReason ?? null,
    consecutiveDeadCount: endpoint.consecutiveDeadCount ?? 0,
    lastSuccessAt: endpoint.lastSuccessAt ?? null,
    lastFailureAt: endpoint.lastFailureAt ?? null,
    lastStatusCode: endpoint.lastStatusCode ?? null,
    createdAt: endpoint.createdAt,
    updatedAt: endpoint.updatedAt
  };
}
