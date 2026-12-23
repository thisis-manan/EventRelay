import mongoose, { Schema, type InferSchemaType } from "mongoose";

const endpointSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    url: { type: String, required: true },
    description: { type: String, default: "" },
    secret: { type: String, required: true },
    eventTypes: { type: [String], default: [] },
    enabled: { type: Boolean, default: true },
    disabledReason: { type: String, default: null },
    consecutiveDeadCount: { type: Number, default: 0 },
    lastSuccessAt: { type: Date, default: null },
    lastFailureAt: { type: Date, default: null },
    lastStatusCode: { type: Number, default: null }
  },
  { timestamps: true }
);

endpointSchema.index({ userId: 1, createdAt: -1 });
endpointSchema.index({ userId: 1, enabled: 1 });

export type EndpointDoc = InferSchemaType<typeof endpointSchema> & { _id: mongoose.Types.ObjectId };
export const Endpoint = mongoose.model("Endpoint", endpointSchema);
