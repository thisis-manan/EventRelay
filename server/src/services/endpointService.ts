import { env, LIST_LIMIT } from "../config/env.js";
import { Delivery } from "../models/Delivery.js";
import { Endpoint } from "../models/Endpoint.js";
import { createSigningSecret } from "../utils/crypto.js";
import { AppError } from "../utils/errors.js";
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
  const endpoint = await Endpoint.findOneAndUpdate({ _id: id, userId }, { enabled }, { returnDocument: "after" });
  if (!endpoint) {
    throw new AppError(404, "NOT_FOUND", "Endpoint not found");
  }
  if (!enabled) {
    await cancelOutstanding(userId, id);
  }
  return endpoint;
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
    createdAt: endpoint.createdAt,
    updatedAt: endpoint.updatedAt
  };
}
