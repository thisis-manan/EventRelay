import { hmacSha256, timingSafeEqualHex } from "./crypto.js";
import { SIGNATURE_TOLERANCE_SEC } from "../config/env.js";

export function signPayload(secret: string, timestamp: string, rawBody: string): string {
  return hmacSha256(secret, `${timestamp}.${rawBody}`);
}

export function signatureHeader(secret: string, timestamp: string, rawBody: string): string {
  return `v1=${signPayload(secret, timestamp, rawBody)}`;
}

export function verifySignature(options: {
  secret: string;
  timestamp: string | undefined;
  signatureHeader: string | undefined;
  rawBody: string;
  nowSec?: number;
}): { ok: true } | { ok: false; reason: string } {
  const { secret, timestamp, signatureHeader, rawBody } = options;
  if (!timestamp || !signatureHeader) {
    return { ok: false, reason: "missing signature headers" };
  }

  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) {
    return { ok: false, reason: "invalid timestamp" };
  }

  const now = options.nowSec ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - ts) > SIGNATURE_TOLERANCE_SEC) {
    return { ok: false, reason: "stale timestamp" };
  }

  const expected = signPayload(secret, timestamp, rawBody);
  const provided = signatureHeader.startsWith("v1=") ? signatureHeader.slice(3) : signatureHeader;
  if (!timingSafeEqualHex(expected, provided)) {
    return { ok: false, reason: "invalid signature" };
  }

  return { ok: true };
}
