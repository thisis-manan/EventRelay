# EventRelay

EventRelay is a self-hostable **webhook delivery desk** built with the MERN stack. Your application publishes an event once; EventRelay stores it, fans it out to registered HTTPS endpoints, signs every POST, retries failures, and keeps an attempt log you can inspect and replay.

Delivery is **at-least-once**: automatic retries reuse the same `deliveryId` (receivers dedupe on `X-EventRelay-Id`). **Replay** is an operator action and creates a new delivery ID.

**Contents:** [The problem](#the-problem) · [Use case](#use-case) · [How it works](#how-it-works) · [Features](#features) · [Technologies](#technologies) · [Architecture](#architecture) · [Project layout](#project-layout) · [Setup](#setup) · [Run](#run) · [Demo](#demo) · [Screenshots](#screenshots) · [API overview](#api-overview) · [Engineering decisions](#engineering-decisions) · [Tests](#tests) · [Known limitations](#known-limitations) · [Code0](#code0)

## The problem

A checkout, billing, or deploy service that POSTs a webhook **inside** the HTTP request that created the event fails when the receiver is slow or down. The caller waits, the event can be lost, and nobody has a durable record of what was attempted.

EventRelay accepts the event, returns **202 Accepted**, and lets a background worker deliver it later.

## Use case

Use EventRelay when another system must be notified over HTTP:

- A SaaS product lets each customer register `https://their-app.com/webhooks`.
- One `invoice.paid` event must reach billing, analytics, and a partner URL in parallel.
- A partner says “we never got the webhook.” You open the delivery, read every attempt, then **replay** after they fix the receiver.

EventRelay is a **delivery pipe**, not an incident desk. Receivers still implement business logic, idempotency, and signature verification.

## How it works

1. **Register an endpoint**: URL, optional event-type filter, per-endpoint signing secret.
2. **Publish an event**: `POST /api/events` with an API key (optional `Idempotency-Key`). One pending **delivery** is created per matching enabled endpoint.
3. **Worker claims a lease**: signs the JSON body, POSTs to the endpoint, records an **attempt**.
4. **`2xx` succeeds**: delivery marked `succeeded`. Failures schedule retry using stepped delays (10s → 30s → 2m → 10m by default) with random wait up to each step; if the failed response includes `Retry-After`, that value is used instead (capped at one hour).
5. **Exhausted retries → `dead`**: three consecutive dead deliveries on the same endpoint **auto-pause** that endpoint.
6. **Replay**: operator action; new `deliveryId`, `replayOfDeliveryId` points at the original.

## Features

| What it does | Why it matters |
| --- | --- |
| Ingest with API key and optional `Idempotency-Key` | Producers can retry safely without duplicate events |
| Fan-out by event type | One publish reaches every matching subscriber |
| HMAC-SHA256 signatures with timestamp | Receivers can reject forged or stale POSTs |
| Durable MongoDB queue with worker leases | Survives API restarts; expired leases are reclaimed after worker crash |
| Stepped backoff with jitter, plus `Retry-After` | Failed receivers recover; any non-2xx may honor `Retry-After` when present (demo mode uses `429`) |
| Attempt history: status, latency, error, response snippet | Operators see why a delivery failed |
| Dead status and replay as a new delivery | Permanent failures stay visible and can be resent without rewriting history |
| Test delivery to one endpoint | Verify URL and secret before live traffic |
| Auto-pause after three consecutive dead deliveries | Poison URLs stop consuming worker time |
| Built-in demo receiver | Success, fail, timeout, and `Retry-After` without a second service |
| Dashboard with live polling | State visible without reading server logs |

## Technologies

| Area | Stack |
| --- | --- |
| Frontend | React 19, Vite, React Router, TanStack Query, TypeScript |
| Backend | Node.js, Express, TypeScript, Zod |
| Database | MongoDB with Mongoose |
| Security | JWT (dashboard), bcrypt, hashed API keys (ingest), Helmet, CORS, rate limits, SSRF checks on endpoint URLs |
| Testing | Vitest, Supertest, mongodb-memory-server |
| Local infra | Docker Compose (MongoDB replica set) |

## Architecture

### System context

```mermaid
flowchart TB
  subgraph producers["Producers"]
    APP[Your application]
    DESK[React dashboard]
  end

  subgraph eventrelay["EventRelay"]
    API[Express API<br/>:4000]
    WK[Delivery worker]
    DB[(MongoDB)]
  end

  subgraph receivers["Receivers"]
    DEMO[Demo receiver<br/>/demo/receiver/*]
    CUST[Customer HTTPS URLs]
    EX[examples/node-http-receiver.mjs]
  end

  APP -->|"POST /api/events<br/>API key"| API
  DESK -->|"JWT session"| API
  API --> DB
  WK --> DB
  WK -->|"Signed POST"| DEMO
  WK --> CUST
  WK --> EX
```

The **API** and **worker** are separate Node processes (`npm run dev` starts both). They share MongoDB. The worker only processes deliveries it has **leased** (`lockedUntil`, `lockedBy`).

Health: `GET /livez` (process up), `GET /readyz` (MongoDB connected).

### Ingest and delivery sequence

```mermaid
sequenceDiagram
  participant P as Producer
  participant API as Express API
  participant DB as MongoDB
  participant W as Worker
  participant R as Receiver

  P->>API: POST /api/events (+ API key)
  API->>DB: Insert event + pending deliveries
  API-->>P: 202 Accepted

  loop Every 500ms
    W->>DB: claimDelivery (lease)
    W->>R: POST signed body
    alt 2xx
      W->>DB: succeeded + attempt record
    else failure
      W->>DB: retrying or dead + attempt record
    end
  end
```

If a worker dies mid-POST, the lease expires (default **15s**). Another worker reclaims the row when `lockedUntil <= now` (`server/src/worker/claim.ts`).

### Delivery lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending: Event fan-out
  pending --> delivering: Worker claims lease
  delivering --> succeeded: 2xx response
  delivering --> retrying: Failure, attempts left
  retrying --> delivering: nextAttemptAt due
  retrying --> dead: Max attempts exhausted
  delivering --> dead: Max attempts exhausted
  dead --> pending: Replay creates new delivery row
  pending --> cancelled: Endpoint disabled/deleted
  retrying --> cancelled: Endpoint disabled/deleted
```

**Replay** creates a **new** document with a new `deliveryId` and `replayOfDeliveryId`; the original stays `dead`. Automatic **retry** keeps the same `deliveryId`.

### Authentication model

```mermaid
flowchart LR
  subgraph dash["Dashboard routes"]
    JWT[JWT Bearer token]
  end

  subgraph ingest["Machine ingest"]
    KEY[API key Bearer token]
  end

  JWT --> U[req.user]
  KEY --> U
  U --> ISO[Queries scoped by userId]
```

Both credentials use `Authorization: Bearer …`. The API distinguishes **JWT** (`requireJwt`) from **API key** (`requireApiKey` → `apiKeyHash` lookup).

## Project layout

```text
EventRelay/
├── client/                 React dashboard (Vite)
│   └── src/
│       ├── pages/          Overview, endpoints, events, delivery detail, settings
│       ├── api/            Typed fetch client
│       └── components/
├── server/
│   ├── src/
│   │   ├── routes/         auth, endpoints, events, deliveries, demo
│   │   ├── services/       Domain logic, fan-out, replay
│   │   ├── models/         User, Endpoint, Event, Delivery, DeliveryAttempt
│   │   ├── worker/         claim, deliver, loop
│   │   ├── middleware/     auth, validate, errors
│   │   └── utils/          HMAC, retry, URL safety, crypto
│   └── tests/              API integration tests (Vitest)
├── examples/               Standalone signed webhook receiver
├── docs/demo/              README demo video
├── docs/screenshots/       README screenshots
├── docs/DEPLOY.md          Render + Atlas deploy notes
├── scripts/                Docker start helper
├── docker-compose.yml      MongoDB replica set for local dev
├── Dockerfile              API + worker + dashboard image
├── render.yaml             Render blueprint
└── .env.example
```

## Setup

**Requirements:** Node.js 20+, npm, Docker.

```bash
git clone https://github.com/thisis-manan/EventRelay.git
cd EventRelay
cp .env.example .env
docker compose up -d
npm install
```

Wait until MongoDB is healthy. Compose advertises a single-node replica set as `127.0.0.1:27017`. The sample `MONGO_URI` uses `directConnection=true` so the API on your host does not resolve the Docker service name `mongo`.

## Run

```bash
npm run dev
```

| Service | URL |
| --- | --- |
| Dashboard | http://localhost:5173 |
| API | http://localhost:4000 |

`.env.example` sets `RETRY_PROFILE=demo` so retries finish in seconds for demos. For production-style delays, omit `RETRY_PROFILE` or set it to anything other than `demo` (default backoff: 10s, 30s, 2m, 10m).

### Quick evaluation (~5 minutes)

1. **Register** at the dashboard with a valid email (e.g. `you@example.com`) and password. Copy the API key from the **Save this API key** screen.
2. **Endpoints**: click **Success** under demo receiver shortcuts, then **Test endpoint**. Confirm a **succeeded** delivery on Overview.
3. Click **Fail**, **Events** → **Send event** (`demo.ping`). Wait until the delivery is **dead** (five attempts).
4. **Success** again → open the dead delivery → **Replay delivery** → new ID with **Replay of** link.
5. `npm test`: 13 integration tests.

## Demo

Desk walkthrough: successful test delivery, retries until **dead**, then **Replay** onto a recovered receiver.

https://github.com/user-attachments/assets/63ea57bb-32c6-4a27-ae8a-84d4e4e06662

If the embedded player buffers or stays on a spinner, [open the demo file in the repo](docs/demo/eventrelay-demo.webm) (GitHub’s embed URLs are short-lived signed links).

## Screenshots

![Overview with delivery counts](docs/screenshots/overview.png)

![Endpoint health, test delivery, and demo receivers](docs/screenshots/endpoints.png)

![Publishing events from the desk](docs/screenshots/events.png)

![Successful signed delivery](docs/screenshots/delivery-success.png)

![Dead delivery after five failed attempts](docs/screenshots/delivery-dead.png)

![Replay creates a new delivery ID](docs/screenshots/delivery-replay.png)

### Ingest example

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

Point an endpoint at `http://localhost:8787/webhooks/eventrelay`. Localhost URLs are allowed only when `NODE_ENV` is not `production`.

Verify signatures with:

```text
HMAC_SHA256(secret, `${timestamp}.${rawBody}`)
```

Headers: `X-EventRelay-Timestamp`, `X-EventRelay-Signature: v1=...`, `X-EventRelay-Id` (dedupe key for retries).

## API overview

Dashboard routes require **JWT** unless noted. Ingest uses **API key**.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | (none) | Create account; returns JWT + API key (once) |
| `POST` | `/api/auth/login` | (none) | Dashboard session |
| `GET` | `/api/auth/me` | JWT | Current user |
| `POST` | `/api/auth/api-key/rotate` | JWT | Rotate ingest key |
| `GET/POST/PATCH/DELETE` | `/api/endpoints` … | JWT | CRUD, enable/disable, test delivery |
| `POST` | `/api/events` | API key | Ingest event + fan-out |
| `POST` | `/api/events/test` | JWT | Publish from dashboard |
| `GET` | `/api/events` … | JWT | List / get events |
| `GET` | `/api/deliveries` … | JWT | List / get deliveries + attempts |
| `POST` | `/api/deliveries/:id/replay` | JWT | Replay dead delivery (new id) |
| `GET` | `/api/stats` | JWT | Overview counters |
| `POST` | `/demo/receiver/{success\|fail\|timeout\|retry-after}/:id` | (none) | Built-in receiver (local demos) |
| `GET` | `/livez`, `/readyz` | (none) | Health checks |

Errors return JSON: `{ error: { code, message, … } }`.

## Engineering decisions

- **At-least-once, not exactly-once**: A timeout after a late `200` can duplicate a POST. Receivers dedupe on `X-EventRelay-Id`.
- **MongoDB leases instead of Redis**: Fewer moving parts for v1; reclaim via claim query on expired `delivering` rows.
- **Replay is not retry**: Retry preserves `deliveryId`; replay is operator-driven with a new id and `replayOfDeliveryId`.
- **Auto-pause after repeated dead deliveries**: Transient errors still retry; chronic failure pauses the endpoint until re-enabled.
- **SSRF-aware registration**: Production blocks private/loopback endpoint URLs; development allows localhost for demo flows.

## Tests

From the repo root (requires Node 20+):

```bash
npm test
```

Runs **13** API integration tests in `server/tests/api.test.ts` (Vitest, Supertest, in-memory MongoDB).

**Example output (passing):**

```text
 Test Files  1 passed (1)
      Tests  13 passed (13)
   Duration  ~2s
```

| Area | What the suite checks |
| --- | --- |
| Auth | Register (bcrypt, API key once), duplicate/bad login, JWT gate on dashboard routes |
| Tenancy | Endpoints and data isolated per `userId` |
| Ingest | Validation, `Idempotency-Key` (no extra fan-out on replay), fan-out rules (disabled / unmatched types) |
| Errors | Unknown routes and malformed JSON use `{ error: { code, message } }` |
| HMAC | Demo receiver accepts valid signatures, rejects bad ones |
| Worker | Retry scheduling, lease reclaim, dead letter, replay with new `deliveryId` |
| Operations | Cancel deliveries on endpoint disable, single-endpoint test delivery |
| Retry-After | Next attempt respects response header |
| Auto-pause | Endpoint pauses after three consecutive dead deliveries |

## Known limitations

- Delivery is at-least-once; late responses after timeout can duplicate POSTs.
- Single MongoDB deployment, not a distributed message broker.
- JWT stored in `localStorage` (XSS surface).
- Endpoint signing secrets are readable by the owner; not envelope-encrypted at rest.
- Event, delivery, and endpoint list APIs return at most 50 rows per query.
- Redis, per-endpoint retry policies, and circuit breakers are out of scope.

## Code0

This assessment used the [Code0 (CodeZero) VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0): sign in with Frigga, add this repository to the team graph, and use it for exploration, debugging, and tests. Outcomes were verified independently (tests, dashboard, curl).

| Task | How Code0 helped | What was verified independently | Outcome |
| --- | --- | --- | --- |
| Trace ingest to worker | Traced `POST /api/events`: `requireApiKey` → `ingestSchema` → `ingestEvent` → `Event.create` → `ensureDeliveries` (pending rows); separate worker process claims via `claim.ts` / `deliver.ts`. | `curl` or dashboard publish; watched delivery `pending` → `delivering` → `succeeded`. | API responds **202** with `{ event, deliveries }` before the HTTPS POST to the receiver runs. |
| Plan lease reclaim and replay | Compared crash-mid-POST vs exhausted retries; mapped reclaim to `claim.ts` and replay to new `deliveryId` + `replayOfDeliveryId`. | `npm test`; UI replay on a dead delivery. | Expired leases are reclaimed; replay leaves the original `dead`. |
| Review event and endpoint APIs | Traced JWT vs API-key auth, `userId` isolation, and Zod schemas in `routes/endpoints.ts` and `routes/events.ts`. | Supertest isolation cases; manual **Test endpoint** from the desk. | Wrong-tenant access fails; validation errors are consistent. |
| Debug failed retry and Retry-After | Traced demo `/fail` into attempt records and Retry-After handling in the worker retry path. | Attempt tape on dead delivery; demo **Fail** and **Retry-After** modes. | Five failures → `dead`; `Retry-After` on failure overrides stepped delay. |
| Idempotency and auto-pause | Read `Idempotency-Key` handling and consecutive-dead pause logic in services. | `npm test`; duplicate ingest with same idempotency key. | Duplicate ingest returns same event; three dead deliveries pause endpoint. |

![Code0 session: JWT vs API key, tenant isolation, and Zod validation locations](docs/screenshots/code0-auth-review.png)

*Example Code0 session for **Review event and endpoint APIs** (row 3 above), cross-checked with Supertest and the dashboard.*