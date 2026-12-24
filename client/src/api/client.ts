const TOKEN_KEY = "eventrelay.token";
const PENDING_API_KEY = "eventrelay.pendingApiKey";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getPendingApiKey(): string | null {
  return sessionStorage.getItem(PENDING_API_KEY);
}

export function setPendingApiKey(apiKey: string | null): void {
  if (apiKey) sessionStorage.setItem(PENDING_API_KEY, apiKey);
  else sessionStorage.removeItem(PENDING_API_KEY);
}

type ValidationDetail = { path?: string | string[]; message?: string };

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function formatErrorMessage(data: { error?: { message?: string; details?: ValidationDetail[] } }): string {
  const details = data?.error?.details;
  if (Array.isArray(details) && details.length > 0) {
    const first = details[0];
    const field = Array.isArray(first.path) ? first.path.join(".") : first.path;
    if (field && first.message) {
      return `${field}: ${first.message}`;
    }
    if (first.message) {
      return first.message;
    }
  }
  return data?.error?.message ?? "Request failed";
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  const token = getToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(path, { ...options, headers });
  if (response.status === 204) {
    return undefined as T;
  }

  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && token) {
    setToken(null);
    if (!window.location.pathname.startsWith("/login")) {
      window.location.assign("/login");
    }
  }
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.error?.code ?? "REQUEST_FAILED",
      formatErrorMessage(data)
    );
  }
  return data as T;
}
