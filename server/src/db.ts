import mongoose from "mongoose";
import { env } from "./config/env.js";
import { logger } from "./utils/logger.js";

export async function connectDb(uri = env.mongoUri): Promise<typeof mongoose> {
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri);
  logger.info({ uri: uri.replace(/\/\/.*@/, "//") }, "mongodb connected");
  return mongoose;
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}
