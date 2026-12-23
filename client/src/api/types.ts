export type User = {
  id: string;
  email: string;
  apiKeyPrefix: string;
};

export type Endpoint = {
  id: string;
  url: string;
  description: string;
  secret: string;
  eventTypes: string[];
  enabled: boolean;
  disabledReason: string | null;
  consecutiveDeadCount: number;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastStatusCode: number | null;
  createdAt: string;
};

export type EventRecord = {
  id: string;
  type: string;
  payload: unknown;
  idempotencyKey: string | null;
  createdAt: string;
};

export type Delivery = {
  id: string;
  deliveryId: string;
  eventId: string;
  endpointId: string;
  replayOfDeliveryId: string | null;
  status: "pending" | "delivering" | "succeeded" | "retrying" | "dead" | "cancelled";
  attemptCount: number;
  maxAttempts: number;
  nextAttemptAt: string;
  lastStatusCode: number | null;
  lastError: string | null;
  lastLatencyMs: number | null;
  createdAt: string;
};

export type Attempt = {
  attemptNumber: number;
  statusCode: number | null;
  latencyMs: number;
  error: string | null;
  responseBodySnippet: string | null;
  createdAt: string;
};

export type Stats = {
  deliveries: number;
  succeeded: number;
  dead: number;
  inFlight: number;
};
