import mongoose, { Schema, type InferSchemaType } from "mongoose";

const deliveryAttemptSchema = new Schema(
  {
    deliveryId: { type: String, required: true },
    attemptNumber: { type: Number, required: true },
    statusCode: { type: Number },
    latencyMs: { type: Number, required: true },
    error: { type: String },
    responseBodySnippet: { type: String }
  },
  { timestamps: true }
);

deliveryAttemptSchema.index({ deliveryId: 1, attemptNumber: 1 }, { unique: true });

export type DeliveryAttemptDoc = InferSchemaType<typeof deliveryAttemptSchema> & {
  _id: mongoose.Types.ObjectId;
};
export const DeliveryAttempt = mongoose.model("DeliveryAttempt", deliveryAttemptSchema);
