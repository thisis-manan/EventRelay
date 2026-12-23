# Code0 sessions for EventRelay (assessment)

Frigga requires **3–5 real activities** with the [Code0 / CodeZero extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0). Run these in **VS Code** with Code0 (open this same repo folder). Cursor alone does not satisfy the requirement unless you connect Code0 and use it as below.

## One-time setup (you log in)

1. Install **CodeZero AI IDE** (`frigga.code0`) in VS Code 1.90+.
2. Open **File → Open Folder…** → your local clone of EventRelay (the repository root with `package.json`).
3. In the Code0 sidebar: **Sign in with Frigga** → verify email if asked → pick your organisation.
4. Click **+** and add **EventRelay** to your team graph. Wait until indexing shows **indexed** (main branch structure only; source stays local).
5. Optional: in Code0 settings, connect **OpenRouter (free)** or ensure **Cursor** is available (`cursor-agent login` in a terminal if you want Code0 to drive Cursor).

## How to run each session

- Start a **new Code0 chat** per session (so activities stay distinct in your history).
- Paste the **prompt** below. Let Code0 explore the graph; read its answer.
- Do the **Verify yourself** steps without asking the AI again — that is what the README table’s “verified independently” column is for.
- Keep a one-line note of what Code0 actually suggested (for your own interview prep).

Complete **at least three** sessions; all five map to the README **Code0** table.

---

## Session 1 — Trace ingest to worker

**Prompt (paste into Code0):**

```text
In the EventRelay repo, trace what happens when a client POSTs to /api/events with a valid API key:
route handler, validation, persistence, fan-out to deliveries, and how the worker later claims and delivers.
List the main files and functions in order. Flag where the API returns before the HTTP POST to the receiver completes.
```

**Verify yourself:**

1. `npm run dev` (API + worker running).
2. Create an event from the dashboard or curl; watch Overview until status changes.
3. Open `server/src/worker/deliver.ts` and confirm the claim query includes expired `delivering` leases.

**Outcome to document:** Ingest returns quickly while delivery is asynchronous.

---

## Session 2 — Lease reclaim and replay semantics

**Prompt:**

```text
Explain how EventRelay avoids a delivery stuck forever if a worker crashes mid-POST,
and how replay differs from automatic retry (delivery IDs, replayOfDeliveryId).
Point to the tests that prove this behavior.
```

**Verify yourself:**

1. Run `npm test` from the repo root.
2. Skim `server/tests/api.test.ts` for lease-reclaim and replay cases.
3. In the UI, open a **dead** delivery and use **Replay delivery**; confirm a new ID and **Replay of** link.

**Outcome:** Expired leases are reclaimed; replay creates a new delivery id.

---

## Session 3 — Event and endpoint APIs

**Prompt:**

```text
Summarize auth for EventRelay: JWT on dashboard routes vs API key on event ingest.
How does tenant isolation work for endpoints, events, and deliveries?
Where is Zod validation defined for creating an endpoint and creating an event?
```

**Verify yourself:**

1. Register two users locally; confirm user A cannot open user B’s delivery id in the API (or read the isolation test in `api.test.ts`).
2. On **Endpoints**, run **Test endpoint** and land on the delivery detail page.

**Outcome:** Wrong-tenant access fails; validation errors are structured.

---

## Session 4 — Failed retry and Retry-After

**Prompt:**

```text
When the demo receiver returns 500 or 429 with Retry-After, how does the worker schedule the next attempt?
Where are attempt records stored and what fields appear in the dashboard attempt tape?
```

**Verify yourself:**

1. **Endpoints** → **Fail** → send `demo.ping` → open dead delivery (five attempts).
2. **Retry-After** mode → test delivery → watch spacing between attempts (~3s with demo profile).

**Outcome:** Backoff and Retry-After change `nextAttemptAt`; attempts are auditable.

---

## Session 5 — Idempotency and auto-pause

**Prompt:**

```text
How does Idempotency-Key on POST /api/events prevent duplicate events?
What triggers auto-pause on an endpoint after consecutive dead deliveries?
Which tests cover these?
```

**Verify yourself:**

1. `npm test` — idempotency and auto-pause cases pass.
2. Optional curl: same `Idempotency-Key` twice → same event id in the response.

**Outcome:** Duplicate ingest is safe; poison endpoints pause after three dead deliveries.

---

## After you finish

1. Confirm the README **Code0** table matches what you **actually** did in these sessions (edit rows if your prompts or findings differ).
2. Be ready to explain, without Code0 open, the same five topics in an interview.

Do not copy this file into the submission email — reviewers read the README **Code0** section and may check your Frigga graph activity.