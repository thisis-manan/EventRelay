import mongoose from "mongoose";
import { LIST_LIMIT, MAX_ATTEMPTS } from "../config/env.js";
import { Delivery } from "../models/Delivery.js";
import { DeliveryAttempt } from "../models/DeliveryAttempt.js";
import { Endpoint } from "../models/Endpoint.js";
import { createDeliveryId } from "../utils/crypto.js";
import { AppError } from "../utils/errors.js";
import { serializeDelivery } from "./eventService.js";

function deliveryLookup(userId: string, id: string) {
  const clauses: Record<string, unknown>[] = [{ deliveryId: id }];
  if (mongoose.isValidObjectId(id)) {
    clauses.push({ _id: id });
  }
  return { userId, $or: clauses };
}

export async function listDeliveries(userId: string) {
  return Delivery.find({ userId }).sort({ createdAt: -1 }).limit(LIST_LIMIT);
}

export async function getDelivery(userId: string, id: string) {
  const delivery = await Delivery.findOne(deliveryLookup(userId, id));
  if (!delivery) {
    throw new AppError(404, "NOT_FOUND", "Delivery not found");
  }
  const attempts = await DeliveryAttempt.find({ deliveryId: delivery.deliveryId }).sort({
    attemptNumber: 1
  });
  return { delivery, attempts };
}

export async function replayDelivery(userId: string, id: string) {
  const original = await Delivery.findOne(deliveryLookup(userId, id));
  if (!original) {
    throw new AppError(404, "NOT_FOUND", "Delivery not found");
  }
  if (original.status !== "dead") {
    throw new AppError(409, "CONFLICT", "Only dead deliveries can be replayed");
  }

  const endpoint = await Endpoint.findOne({ _id: original.endpointId, userId });
  if (!endpoint || !endpoint.enabled) {
    throw new AppError(409, "CONFLICT", "Endpoint is missing or disabled");
  }

  const replay = await Delivery.create({
    userId,
    eventId: original.eventId,
    endpointId: original.endpointId,
    deliveryId: createDeliveryId(),
    replayOfDeliveryId: original.deliveryId,
    status: "pending",
    attemptCount: 0,
    maxAttempts: MAX_ATTEMPTS,
    nextAttemptAt: new Date()
  });

  return replay;
}

export async function getStats(userId: string) {
  const [events, succeeded, dead, pending] = await Promise.all([
    Delivery.countDocuments({ userId }),
    Delivery.countDocuments({ userId, status: "succeeded" }),
    Delivery.countDocuments({ userId, status: "dead" }),
    Delivery.countDocuments({ userId, status: { $in: ["pending", "delivering", "retrying"] } })
  ]);

  return {
    deliveries: events,
    succeeded,
    dead,
    inFlight: pending
  };
}

export { serializeDelivery };
