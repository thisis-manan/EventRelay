import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, "../../../.env") });
dotenv.config();

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 4000),
  mongoUri: required("MONGO_URI", "mongodb://127.0.0.1:27017/eventrelay"),
  jwtSecret: required("JWT_SECRET", "dev-only-change-me"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "7d",
  clientOrigin: process.env.CLIENT_ORIGIN ?? "http://localhost:5173",
  publicBaseUrl: process.env.PUBLIC_BASE_URL ?? "http://localhost:4000",
  retryProfile: process.env.RETRY_PROFILE === "demo" ? "demo" : "default",
  allowPrivateEndpointUrls:
    (process.env.ALLOW_PRIVATE_ENDPOINT_URLS ?? "true") === "true" &&
    (process.env.NODE_ENV ?? "development") !== "production",
  logLevel: process.env.LOG_LEVEL ?? "info",
  isProduction: (process.env.NODE_ENV ?? "development") === "production"
} as const;

export const LIST_LIMIT = 50;
export const MAX_PAYLOAD_BYTES = 64 * 1024;
export const MAX_RESPONSE_SNIPPET = 2048;
export const REQUEST_TIMEOUT_MS = 8000;
export const LEASE_MS = 15000;
export const MAX_ATTEMPTS = 5;
export const SIGNATURE_TOLERANCE_SEC = 300;
export const AUTO_PAUSE_DEAD_THRESHOLD = 3;
export const RETRY_AFTER_MAX_MS = 60 * 60 * 1000;
