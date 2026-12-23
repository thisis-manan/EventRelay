import { env, MAX_ATTEMPTS, RETRY_AFTER_MAX_MS } from "../config/env.js";

const DEFAULT_DELAYS_MS = [10_000, 30_000, 120_000, 600_000];
const DEMO_DELAYS_MS = [2_000, 4_000, 8_000, 8_000];

export function retryDelays(): number[] {
  return env.retryProfile === "demo" ? DEMO_DELAYS_MS : DEFAULT_DELAYS_MS;
}

export function nextRetryAt(attemptCount: number, now = Date.now()): Date {
  const delays = retryDelays();
  const base = delays[Math.min(attemptCount - 1, delays.length - 1)] ?? delays[delays.length - 1];
  const jittered = Math.floor(Math.random() * base);
  return new Date(now + jittered);
}

export function hasAttemptsLeft(attemptCount: number): boolean {
  return attemptCount < MAX_ATTEMPTS;
}

export function parseRetryAfterMs(header: string | null | undefined, now = Date.now()): number | null {
  if (!header) {
    return null;
  }
  const trimmed = header.trim();
  if (!trimmed) {
    return null;
  }
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed) * 1000;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isNaN(dateMs)) {
    return null;
  }
  return Math.max(0, dateMs - now);
}

export function nextAttemptAtFromFailure(options: {
  attemptCount: number;
  retryAfterHeader?: string | null;
  now?: number;
}): Date {
  const now = options.now ?? Date.now();
  const retryAfterMs = parseRetryAfterMs(options.retryAfterHeader, now);
  if (retryAfterMs === null) {
    return nextRetryAt(options.attemptCount, now);
  }
  const capped = Math.min(retryAfterMs, RETRY_AFTER_MAX_MS);
  return new Date(now + capped);
}
