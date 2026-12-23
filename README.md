# EventRelay

EventRelay is a self-hostable webhook delivery desk. Applications publish events through a REST API, EventRelay fans them out to registered HTTPS endpoints, retries failures, and records every attempt.

The system uses **at-least-once** delivery. Retries keep the same `deliveryId` so receivers can deduplicate. Replay is a separate operator action and creates a new delivery ID.

## Problem

A service that POSTs a webhook inline with a user request fails when the receiver is slow or down. EventRelay stores the event first, returns `202`, and lets a worker deliver, retry, and isolate permanent failures.

## Features

- Register, enable, disable, and delete webhook endpoints
- Ingest events with an API key and optional `Idempotency-Key`
- HMAC-SHA256 signatures with timestamp
- Durable MongoDB queue with worker leases and crash reclaim
- Exponential backoff with jitter
- Attempt history: status, latency, error, response snippet
- Dead deliveries and replay as a new delivery
- Built-in demo receiver for success, failure, and timeout
- Developer dashboard with live status polling

## Stack

- MongoDB + Mongoose
- Express + Node.js + TypeScript
- React + Vite + TypeScript
- Docker Compose for local MongoDB

## Architecture

```text
Dashboard / producer
        |
        v
   Express API  ---- MongoDB
        |              ^
        |              |
        +---- worker --+
                 |
                 v
        customer or demo receiver
```

1. The API authenticates, stores the event, and creates one pending delivery per matching enabled endpoint.
2. The worker claims a due delivery with a lease, signs the body, and POSTs it.
3. `2xx` marks success. Failures retry until the attempt budget is exhausted, then the delivery becomes `dead`.
4. If a worker crashes, the lease expires and another worker can reclaim the delivery.

`GET /livez` reports process health. `GET /readyz` reports MongoDB readiness.

## Setup

Requirements: Node.js 20+, npm, Docker.

```bash
cp .env.example .env
docker compose up -d
npm install
```

Wait until MongoDB is healthy. Compose starts a single-node replica set advertised as `127.0.0.1:27017`. The local URI uses `directConnection=true` so the API on your machine does not try to resolve the Docker hostname `mongo`.

## Run

```bash
npm run dev
```

- Dashboard: http://localhost:5173
- API: http://localhost:4000
- Local Compose and `.env.example` use `RETRY_PROFILE=demo` so retries finish in seconds. Production should use the default delays: 10s, 30s, 2m, 10m.

Demo flow:

1. Register and save the API key.
2. Create an endpoint, then click **Demo success** or **Demo fail**.
3. Send a `demo.ping` event from the Events page.
4. Open the delivery and watch the attempt track.
5. For a dead delivery, use **Replay delivery**.

Ingest example:

```bash
curl -X POST http://localhost:4000/api/events \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: evt-123" \
  -d '{"type":"demo.ping","payload":{"hello":"relay"}}'
```

Receivers should verify:

```text
HMAC_SHA256(secret, `${timestamp}.${rawBody}`)
```

using `X-EventRelay-Timestamp` and `X-EventRelay-Signature: v1=...`, and reject timestamps older than 5 minutes. Use `X-EventRelay-Id` to ignore duplicate retries.

## Tests

```bash
npm test
```

The suite covers auth, isolation, validation, idempotency, fan-out, HMAC rejection, retry, lease reclaim, dead-letter, replay, and cancellation.

## Known limitations

- Delivery is at-least-once. A timeout after a late `200` can duplicate a POST.
- The queue is a single MongoDB deployment, not a distributed broker.
- JWTs are stored in `localStorage`.
- Endpoint signing secrets are stored so the owner can view them; they are not envelope-encrypted.
- Localhost endpoint URLs are allowed only outside production.
- Lists are capped at 50 records.
- Redis, circuit breakers, and per-endpoint retry policies are out of scope.

## Code0

This assessment requires the Code0 VS Code extension. After cloning:

1. Install Code0 from the VS Code Marketplace.
2. Sign in with a Frigga account and add this repository to the Code0 graph.
3. Use Code0 for understanding, planning, debugging, and tests, then verify the result yourself.

The 3–5 Code0 activity notes should be filled from real sessions during development:

| Task | How Code0 helped | What was verified independently | Outcome |
| --- | --- | --- | --- |
| Trace ingest to worker | Pending | Pending | Pending |
| Plan lease reclaim and replay | Pending | Pending | Pending |
| Review event and endpoint APIs | Pending | Pending | Pending |
| Debug a failed retry or signature | Pending | Pending | Pending |
| Review idempotency and dead-letter tests | Pending | Pending | Pending |

Replace the pending rows with the actual Code0 sessions before submission.
