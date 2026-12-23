import mongoose, { Schema, type InferSchemaType } from "mongoose";

const endpointSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    url: { type: String, required: true },
    description: { type: String, default: "" },
    secret: { type: String, required: true },
    eventTypes: { type: [String], default: [] },
    enabled: { type: Boolean, default: true }
  },
  { timestamps: true }
);

endpointSchema.index({ userId: 1, createdAt: -1 });
endpointSchema.index({ userId: 1, enabled: 1 });

export type EndpointDoc = InferSchemaType<typeof endpointSchema> & { _id: mongoose.Types.ObjectId };
export const Endpoint = mongoose.model("Endpoint", endpointSchema);
