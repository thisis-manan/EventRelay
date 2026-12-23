import { AppError } from "./errors.js";

const PRIVATE_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "0.0.0.0"]);

function isPrivateIp(hostname: string): boolean {
  if (PRIVATE_HOSTS.has(hostname)) {
    return true;
  }
  if (hostname.endsWith(".localhost") || hostname.endsWith(".local")) {
    return true;
  }
  const ipv4 = hostname.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!ipv4) {
    return false;
  }
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 169 && b === 254) return true;
  return false;
}

export function assertSafeEndpointUrl(raw: string, allowPrivate: boolean): URL {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new AppError(400, "VALIDATION_ERROR", "url must be a valid http or https URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new AppError(400, "VALIDATION_ERROR", "url must be http or https");
  }

  if (!allowPrivate && isPrivateIp(parsed.hostname)) {
    throw new AppError(400, "VALIDATION_ERROR", "private or localhost URLs are not allowed");
  }

  return parsed;
}
