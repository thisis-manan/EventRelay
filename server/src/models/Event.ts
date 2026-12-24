import mongoose, { Schema, type InferSchemaType } from "mongoose";

const eventSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, required: true, trim: true },
    payload: { type: Schema.Types.Mixed, required: true },
    idempotencyKey: { type: String },
    fannedOut: { type: Boolean, default: false }
  },
  { timestamps: true }
);

eventSchema.index({ userId: 1, createdAt: -1 });
eventSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);

export type EventDoc = InferSchemaType<typeof eventSchema> & { _id: mongoose.Types.ObjectId };
export const Event = mongoose.model("Event", eventSchema);
