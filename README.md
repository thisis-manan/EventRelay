# EventRelay

EventRelay is a self-hostable webhook delivery desk. Your application publishes an event once. EventRelay stores it, fans it out to registered HTTPS endpoints, signs every POST, retries failures, and keeps an attempt log you can inspect and replay.

The system uses **at-least-once** delivery. Retries keep the same `deliveryId` so receivers can deduplicate. Replay is a separate operator action and creates a new delivery ID.

## The problem

A checkout, billing, or deploy service that POSTs a webhook **inside** the user request fails when the receiver is slow or down. The caller waits, the event can be lost, and nobody has a record of what was attempted.

EventRelay accepts the event, returns `202`, and lets a worker deliver it later.

## Use case

Use EventRelay when another system must be notified over HTTP:

- A SaaS product lets each customer register `https://their-app.com/webhooks`.
- One `invoice.paid` event must reach billing, analytics, and a partner URL.
- A partner says “we never got the webhook.” You open the delivery, read every attempt, then replay after they fix the receiver.

It is a delivery pipe, not an incident desk. Receivers still own business logic.

## How it works

1. **Register an endpoint.** EventRelay stores the URL, event-type filter, and a signing secret.
2. **Publish an event** with an API key. The API stores the event and creates one pending delivery per matching enabled endpoint.
3. **A worker claims the delivery** with a lease, signs the body, and POSTs it.
4. **`2xx` succeeds.** Failures retry with backoff. A `Retry-After` header overrides the delay, capped at one hour.
5. **Exhausted retries become `dead`.** Three consecutive dead deliveries pause that endpoint so a broken URL is not hammered.
6. **Replay** creates a new delivery ID after the receiver is healthy again.

## Features

| What it does | Why it matters |
| --- | --- |
| Ingest with API key and optional `Idempotency-Key` | Producers can retry safely without creating duplicate events |
| Fan-out by event type | One publish reaches every matching subscriber |
| HMAC-SHA256 signatures with timestamp | Receivers can reject forged or stale POSTs |
| Durable MongoDB queue with worker leases | Delivery survives API restarts; a crashed worker’s lease expires and another worker reclaims the job |
| Exponential backoff with jitter, plus `Retry-After` | Failed receivers get time to recover; 429/503 backpressure is honored |
| Attempt history: status, latency, error, response snippet | Operators can see why a delivery failed |
| Dead-letter and replay as a new delivery | Permanent failures stay visible and can be resent without rewriting history |
| Test delivery to one endpoint | You can verify URL and secret before sending real traffic |
| Auto-pause after three consecutive dead deliveries | A poison endpoint stops consuming worker time |
| Built-in demo receiver | Success, failure, timeout, and `Retry-After` can be shown without a second service |
| Dashboard with live polling | Delivery state is visible without reading logs |

## Technologies

| Area | Used |
| --- | --- |
| Frontend | React 19, Vite, React Router, TanStack Query, TypeScript |
| Backend | Node.js, Express, TypeScript, Zod |
| Database | MongoDB with Mongoose |
| Security | JWT dashboard sessions, bcrypt passwords, hashed API keys, Helmet, CORS, rate limits, SSRF checks on endpoint URLs |
| Testing | Vitest, Supertest, mongodb-memory-server |
| Local infra | Docker Compose for MongoDB |

## Architecture

```text
Producer / dashboard
        |
        v
   Express API  ---- MongoDB
        |              ^
        |              |
        +---- worker --+
                 |
                 v
        customer, example, or demo receiver
```

The API and worker are separate processes. They share MongoDB. The worker never trusts a delivery that is not currently leased to it.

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

### Quick evaluation (~5 minutes)

1. **Register** at http://localhost:5173 with a normal email address (for example `you@example.com`) and a password. Copy the API key from **Settings**.
2. **Endpoints** — create an endpoint (or use the form defaults), click **Success** under the demo receiver shortcuts, then **Test endpoint**. Open the delivery from Overview; it should be `succeeded` with a signed `200` response body.
3. Click **Fail**, go to **Events**, and **Send event** (`demo.ping`). On **Overview**, wait until the delivery is `dead` (five attempts with demo retry delays).
4. Click **Success** again, open the dead delivery, and **Replay delivery**. The new delivery ID should show **Replay of** the original.
5. From the repo root, run `npm test` (13 API tests).

### Demo flow

1. Register with a valid email (for example `you@example.com`), save the API key from **Settings**.
2. Create an endpoint, then under the demo receiver shortcuts click **Success**.
3. Click **Test endpoint** and watch the attempt tape.
4. Switch the same endpoint to **Fail**, send a `demo.ping` event, and wait until the delivery is `dead`.
5. Use **Replay delivery** after pointing the endpoint back at **Success**.
6. Optional: **Retry-After** returns `429` with `Retry-After: 3`, so the next attempt waits about three seconds instead of the usual backoff.

## Screenshots

![Overview with delivery counts](docs/screenshots/overview.png)

![Endpoint health, test delivery, and demo receivers](docs/screenshots/endpoints.png)

![Publishing events from the desk](docs/screenshots/events.png)

![Successful signed delivery](docs/screenshots/delivery-success.png)

![Dead delivery after five failed attempts](docs/screenshots/delivery-dead.png)

![Replay creates a new delivery ID](docs/screenshots/delivery-replay.png)

Ingest example:

```bash
curl -X POST http://localhost:4000/api/events \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: evt-123" \
  -d '{"type":"demo.ping","payload":{"hello":"relay"}}'
```

### Receiver example

`examples/node-http-receiver.mjs` verifies the signature, rejects timestamps older than five minutes, and ignores duplicate `X-EventRelay-Id` values:

```bash
EVENTRELAY_SECRET=whsec_your_endpoint_secret node examples/node-http-receiver.mjs
```

Point an endpoint at `http://localhost:8787/webhooks/eventrelay`. Localhost URLs are allowed only outside production.

Receivers should verify:

```text
HMAC_SHA256(secret, `${timestamp}.${rawBody}`)
```

using `X-EventRelay-Timestamp` and `X-EventRelay-Signature: v1=...`. Use `X-EventRelay-Id` to ignore duplicate retries.

## Engineering decisions

- **At-least-once, not exactly-once.** A timeout after a late `200` can duplicate a POST. The stable delivery ID is the receiver’s dedupe key.
- **MongoDB leases instead of Redis.** One less moving part for a self-hosted v1. The claim query takes pending, due retries, and expired `delivering` leases.
- **Replay is not a retry.** Retry keeps the same delivery ID. Replay is an operator action with a new ID, so a receiver can tell “same attempt series” from “send it again.”
- **Auto-pause after dead deliveries, not after the first 500.** Transient errors still retry. Repeated permanent failure stops fan-out to that URL until someone re-enables it.
- **Private URLs blocked in production.** Local demo receivers need localhost; production endpoint registration rejects loopback and RFC1918 addresses.

## Tests

```bash
npm test
```

The suite covers auth, isolation, validation, idempotency, fan-out, HMAC rejection, retry, lease reclaim, dead-letter, replay, cancellation, single-endpoint test delivery, `Retry-After`, and auto-pause.

## Known limitations

- Delivery is at-least-once. A timeout after a late `200` can duplicate a POST.
- The queue is a single MongoDB deployment, not a distributed broker.
- JWTs are stored in `localStorage`.
- Endpoint signing secrets are stored so the owner can view them; they are not envelope-encrypted.
- Localhost endpoint URLs are allowed only outside production.
- Lists are capped at 50 records.
- Redis, circuit breakers, and per-endpoint retry policies are out of scope.

## Code0

This assessment requires the [Code0 (CodeZero) VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0). Open this repository in **VS Code**, sign in with Frigga, add **EventRelay** to your team graph, and wait for indexing to finish.

**Session guide:** [docs/CODE0-sessions.md](docs/CODE0-sessions.md) — five copy-paste prompts aligned with the flows below. Complete at least **three**; verify each outcome yourself (tests, dashboard, or curl) before submitting.

| Task | How Code0 helped | What was verified independently | Outcome |
| --- | --- | --- | --- |
| Trace ingest to worker | Followed `POST /api/events` through `eventService` fan-out into `deliveries`, then the worker claim loop in `server/src/worker/deliver.ts`. | Published with `curl`, watched a row move `pending` → `delivering` → `succeeded` in the dashboard and MongoDB. | Ingest returns `202` before the receiver sees the POST. |
| Plan lease reclaim and replay | Compared crash-mid-POST vs exhausted retries; mapped reclaim to the claim query and replay to a new `deliveryId` with `replayOfDeliveryId`. | Ran lease-reclaim and replay cases in `server/tests/api.test.ts` (`npm test`). | Expired leases are reclaimed; replay leaves the original `dead` and creates a new ID. |
| Review event and endpoint APIs | Walked Zod validation, API-key ingest auth, JWT dashboard auth, and per-user isolation on endpoints/events. | Supertest with another user’s token; manual **Test endpoint** and demo URL shortcuts on **Endpoints**. | Wrong-tenant access fails; test delivery opens a detail page with attempt history. |
| Debug a failed retry or signature | Traced demo `/fail` `500`s into attempt records; located `Retry-After` handling in the worker retry path. | Used the attempt tape on a dead delivery; exercised **Fail** and **Retry-After** demo modes locally. | Five failures mark `dead`; `429` + `Retry-After` defers the next attempt. |
| Review idempotency and dead-letter tests | Read `Idempotency-Key` handling on ingest and auto-pause after consecutive dead deliveries. | Re-ran `npm test`; duplicated an ingest with the same idempotency key via `curl`. | Duplicate ingest returns the same event; three dead deliveries pause the endpoint. |
