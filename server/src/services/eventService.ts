import { LIST_LIMIT, MAX_ATTEMPTS } from "../config/env.js";
import { Delivery } from "../models/Delivery.js";
import { Endpoint } from "../models/Endpoint.js";
import { Event } from "../models/Event.js";
import { createDeliveryId } from "../utils/crypto.js";
import { AppError, isDuplicateKey } from "../utils/errors.js";

function matchesEventType(eventTypes: string[], type: string): boolean {
  return eventTypes.length === 0 || eventTypes.includes(type);
}

async function matchingEndpoints(userId: string, type: string) {
  const endpoints = await Endpoint.find({ userId, enabled: true });
  return endpoints.filter((endpoint) => matchesEventType(endpoint.eventTypes, type));
}

async function ensureDeliveries(userId: string, eventId: string, type: string) {
  const endpoints = await matchingEndpoints(userId, type);
  const existing = await Delivery.find({ eventId });
  const existingEndpointIds = new Set(existing.map((delivery) => delivery.endpointId.toString()));
  const missing = endpoints.filter((endpoint) => !existingEndpointIds.has(endpoint._id.toString()));

  if (missing.length > 0) {
    await Delivery.insertMany(
      missing.map((endpoint) => ({
        userId,
        eventId,
        endpointId: endpoint._id,
        deliveryId: createDeliveryId(),
        status: "pending",
        attemptCount: 0,
        maxAttempts: MAX_ATTEMPTS,
        nextAttemptAt: new Date()
      }))
    );
  }

  return Delivery.find({ eventId }).sort({ createdAt: 1 });
}

async function fanOutEvent(userId: string, event: { _id: { toString(): string }; type: string; fannedOut?: boolean | null }) {
  if (event.fannedOut) {
    return Delivery.find({ eventId: event._id.toString() }).sort({ createdAt: 1 });
  }
  const deliveries = await ensureDeliveries(userId, event._id.toString(), event.type);
  await Event.updateOne({ _id: event._id.toString() }, { $set: { fannedOut: true } });
  return deliveries;
}

export async function ingestEvent(options: {
  userId: string;
  type: string;
  payload: unknown;
  idempotencyKey?: string;
}) {
  const { userId, type, payload, idempotencyKey } = options;

  if (idempotencyKey) {
    const existing = await Event.findOne({ userId, idempotencyKey });
    if (existing) {
      const deliveries = await fanOutEvent(userId, existing);
      return { event: existing, deliveries, replayed: true };
    }
  }

  try {
    const event = await Event.create({
      userId,
      type,
      payload,
      ...(idempotencyKey ? { idempotencyKey } : {})
    });
    const deliveries = await fanOutEvent(userId, event);
    return { event, deliveries, replayed: false };
  } catch (error) {
    if (idempotencyKey && isDuplicateKey(error)) {
      const existing = await Event.findOne({ userId, idempotencyKey });
      if (!existing) {
        throw error;
      }
      const deliveries = await fanOutEvent(userId, existing);
      return { event: existing, deliveries, replayed: true };
    }
    throw error;
  }
}

export async function enqueueEndpointTest(userId: string, endpointId: string) {
  const endpoint = await Endpoint.findOne({ _id: endpointId, userId });
  if (!endpoint) {
    throw new AppError(404, "NOT_FOUND", "Endpoint not found");
  }
  if (!endpoint.enabled) {
    throw new AppError(409, "CONFLICT", "Enable the endpoint before sending a test delivery");
  }

  const event = await Event.create({
    userId,
    type: "eventrelay.test",
    payload: {
      endpointId,
      message: "EventRelay endpoint test"
    }
  });

  const delivery = await Delivery.create({
    userId,
    eventId: event._id,
    endpointId: endpoint._id,
    deliveryId: createDeliveryId(),
    status: "pending",
    attemptCount: 0,
    maxAttempts: MAX_ATTEMPTS,
    nextAttemptAt: new Date()
  });

  return { event, delivery };
}

export async function listEvents(userId: string) {
  return Event.find({ userId }).sort({ createdAt: -1 }).limit(LIST_LIMIT);
}

export async function getEvent(userId: string, id: string) {
  const event = await Event.findOne({ _id: id, userId });
  if (!event) {
    throw new AppError(404, "NOT_FOUND", "Event not found");
  }
  const deliveries = await Delivery.find({ eventId: event._id }).sort({ createdAt: 1 });
  return { event, deliveries };
}

export function serializeEvent(event: {
  _id: { toString(): string };
  type: string;
  payload: unknown;
  idempotencyKey?: string | null;
  createdAt?: Date;
}) {
  return {
    id: event._id.toString(),
    type: event.type,
    payload: event.payload,
    idempotencyKey: event.idempotencyKey ?? null,
    createdAt: event.createdAt
  };
}

export function serializeDelivery(delivery: {
  _id: { toString(): string };
  deliveryId: string;
  eventId: { toString(): string };
  endpointId: { toString(): string };
  replayOfDeliveryId?: string | null;
  status: string;
  attemptCount: number;
  maxAttempts: number;
  nextAttemptAt?: Date;
  lastStatusCode?: number | null;
  lastError?: string | null;
  lastLatencyMs?: number | null;
  createdAt?: Date;
  updatedAt?: Date;
}) {
  return {
    id: delivery._id.toString(),
    deliveryId: delivery.deliveryId,
    eventId: delivery.eventId.toString(),
    endpointId: delivery.endpointId.toString(),
    replayOfDeliveryId: delivery.replayOfDeliveryId ?? null,
    status: delivery.status,
    attemptCount: delivery.attemptCount,
    maxAttempts: delivery.maxAttempts,
    nextAttemptAt: delivery.nextAttemptAt,
    lastStatusCode: delivery.lastStatusCode ?? null,
    lastError: delivery.lastError ?? null,
    lastLatencyMs: delivery.lastLatencyMs ?? null,
    createdAt: delivery.createdAt,
    updatedAt: delivery.updatedAt
  };
}
