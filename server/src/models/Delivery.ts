import mongoose, { Schema, type InferSchemaType } from "mongoose";

export const DELIVERY_STATUSES = [
  "pending",
  "delivering",
  "succeeded",
  "retrying",
  "dead",
  "cancelled"
] as const;

export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

const deliverySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true },
    endpointId: { type: Schema.Types.ObjectId, ref: "Endpoint", required: true },
    deliveryId: { type: String, required: true, unique: true },
    replayOfDeliveryId: { type: String },
    status: { type: String, enum: DELIVERY_STATUSES, default: "pending" },
    attemptCount: { type: Number, default: 0 },
    maxAttempts: { type: Number, required: true },
    nextAttemptAt: { type: Date, default: Date.now },
    lockedUntil: { type: Date },
    lockedBy: { type: String },
    lastStatusCode: { type: Number },
    lastError: { type: String },
    lastLatencyMs: { type: Number }
  },
  { timestamps: true }
);

deliverySchema.index({ status: 1, nextAttemptAt: 1, lockedUntil: 1 });
deliverySchema.index({ userId: 1, createdAt: -1 });
deliverySchema.index({ eventId: 1 });

export type DeliveryDoc = InferSchemaType<typeof deliverySchema> & { _id: mongoose.Types.ObjectId };
export const Delivery = mongoose.model("Delivery", deliverySchema);
