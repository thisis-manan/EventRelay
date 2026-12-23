import crypto from "node:crypto";

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function createApiKey(): { raw: string; hash: string; prefix: string } {
  const raw = `er_live_${randomToken(24)}`;
  return {
    raw,
    hash: sha256(raw),
    prefix: raw.slice(0, 16)
  };
}

export function createSigningSecret(): string {
  return `whsec_${randomToken(24)}`;
}

export function createDeliveryId(): string {
  return `dlv_${randomToken(12)}`;
}

export function hmacSha256(secret: string, payload: string): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) {
    return false;
  }
  return crypto.timingSafeEqual(left, right);
}
