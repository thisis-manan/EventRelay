import { Delivery, type DeliveryDoc } from "../models/Delivery.js";
import { LEASE_MS } from "../config/env.js";

export async function claimDelivery(workerId: string, now = new Date()): Promise<DeliveryDoc | null> {
  const leaseUntil = new Date(now.getTime() + LEASE_MS);
  return Delivery.findOneAndUpdate(
    {
      $or: [
        { status: { $in: ["pending", "retrying"] }, nextAttemptAt: { $lte: now } },
        { status: "delivering", lockedUntil: { $lte: now } }
      ]
    },
    {
      $set: {
        status: "delivering",
        lockedUntil: leaseUntil,
        lockedBy: workerId
      }
    },
    { sort: { nextAttemptAt: 1 }, returnDocument: "after" }
  );
}
