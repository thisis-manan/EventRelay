import { env, MAX_ATTEMPTS } from "../config/env.js";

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
