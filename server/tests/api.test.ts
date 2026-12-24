import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { createApp } from "../src/app.js";
import { Delivery } from "../src/models/Delivery.js";
import { Endpoint } from "../src/models/Endpoint.js";
import { User } from "../src/models/User.js";
import { signPayload } from "../src/utils/hmac.js";
import { parseRetryAfterMs } from "../src/utils/retry.js";
import { claimDelivery } from "../src/worker/claim.js";
import { processClaimedDelivery } from "../src/worker/deliver.js";
import { clearDb, startTestDb, stopTestDb } from "./setup.js";

const app = createApp();

async function register(email = "dev@example.com") {
  const res = await request(app).post("/api/auth/register").send({
    email,
    password: "password123"
  });
  return res.body as { token: string; apiKey: string; user: { id: string } };
}

describe("EventRelay API", () => {
  beforeAll(async () => {
    await startTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    await clearDb();
  });

  it("registers, hashes the password, and returns the API key once", async () => {
    const res = await request(app).post("/api/auth/register").send({
      email: "dev@example.com",
      password: "password123"
    });
    expect(res.status).toBe(201);
    expect(res.body.apiKey).toMatch(/^er_live_/);
    const user = await User.findOne({ email: "dev@example.com" });
    expect(user?.passwordHash).not.toBe("password123");
    expect(user?.apiKeyHash).not.toBe(res.body.apiKey);
  });

  it("rejects duplicate registration and bad login", async () => {
    await register();
    const dup = await request(app).post("/api/auth/register").send({
      email: "dev@example.com",
      password: "password123"
    });
    expect(dup.status).toBe(409);

    const bad = await request(app).post("/api/auth/login").send({
      email: "dev@example.com",
      password: "wrong-password"
    });
    expect(bad.status).toBe(401);
  });

  it("protects dashboard routes", async () => {
    const res = await request(app).get("/api/endpoints");
    expect(res.status).toBe(401);
  });

  it("isolates endpoints between users", async () => {
    const a = await register("a@example.com");
    const b = await register("b@example.com");
    const created = await request(app)
      .post("/api/endpoints")
      .set("Authorization", `Bearer ${a.token}`)
      .send({ url: "http://localhost:4000/demo/receiver/success/x" });
    expect(created.status).toBe(201);

    const stolen = await request(app)
      .get(`/api/endpoints/${created.body.endpoint.id}`)
      .set("Authorization", `Bearer ${b.token}`);
    expect(stolen.status).toBe(404);
  });

  it("validates event ingest and supports idempotency", async () => {
    const user = await register();
    await request(app)
      .post("/api/endpoints")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ url: "http://localhost:9999/hooks", eventTypes: ["invoice.paid"] });

    const invalid = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${user.apiKey}`)
      .send({ payload: {} });
    expect(invalid.status).toBe(400);

    const first = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${user.apiKey}`)
      .set("Idempotency-Key", "evt-1")
      .send({ type: "invoice.paid", payload: { id: 1 } });
    expect(first.status).toBe(202);
    expect(first.body.deliveries).toHaveLength(1);

    const second = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${user.apiKey}`)
      .set("Idempotency-Key", "evt-1")
      .send({ type: "invoice.paid", payload: { id: 1 } });
    expect(second.status).toBe(202);
    expect(second.body.event.id).toBe(first.body.event.id);
    expect(second.body.idempotentReplay).toBe(true);

    await request(app)
      .post("/api/endpoints")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ url: "http://localhost:9998/hooks", eventTypes: ["invoice.paid"] });

    const third = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${user.apiKey}`)
      .set("Idempotency-Key", "evt-1")
      .send({ type: "invoice.paid", payload: { id: 1 } });
    expect(third.body.event.id).toBe(first.body.event.id);
    expect(third.body.deliveries).toHaveLength(1);
  });

  it("does not fan out to disabled endpoints or unmatched types", async () => {
    const user = await register();
    const endpoint = await request(app)
      .post("/api/endpoints")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ url: "http://localhost:9999/hooks", eventTypes: ["invoice.paid"] });

    await request(app)
      .post(`/api/endpoints/${endpoint.body.endpoint.id}/disable`)
      .set("Authorization", `Bearer ${user.token}`);

    const disabled = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${user.apiKey}`)
      .send({ type: "invoice.paid", payload: {} });
    expect(disabled.body.deliveries).toHaveLength(0);

    await request(app)
      .post(`/api/endpoints/${endpoint.body.endpoint.id}/enable`)
      .set("Authorization", `Bearer ${user.token}`);

    const unmatched = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${user.apiKey}`)
      .send({ type: "invoice.void", payload: {} });
    expect(unmatched.body.deliveries).toHaveLength(0);
  });

  it("returns the standard error shape for unknown routes and bad JSON", async () => {
    const missing = await request(app).get("/api/does-not-exist");
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("NOT_FOUND");

    const badJson = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("{");
    expect(badJson.status).toBe(400);
    expect(badJson.body.error.code).toBe("INVALID_JSON");
  });

  it("signs payloads and rejects a bad demo signature", async () => {
    const timestamp = "1700000000";
    const body = '{"ok":true}';
    const signature = signPayload("whsec_test", timestamp, body);
    expect(signature).toHaveLength(64);

    const user = await register();
    const endpoint = await request(app)
      .post("/api/endpoints")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ url: "http://localhost:4000/demo" });

    const rejected = await request(app)
      .post(`/demo/receiver/success/${endpoint.body.endpoint.id}`)
      .set("x-eventrelay-timestamp", timestamp)
      .set("x-eventrelay-signature", "v1=deadbeef")
      .send({ ok: true });
    expect(rejected.status).toBe(401);
  });

  it("schedules retry, reclaims expired leases, marks dead, and replays with a new id", async () => {
    const user = await register();
    const endpoint = await request(app)
      .post("/api/endpoints")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ url: "http://127.0.0.1:9/fail" });

    const ingested = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${user.apiKey}`)
      .send({ type: "demo.fail", payload: { n: 1 } });
    const deliveryId = ingested.body.deliveries[0].deliveryId as string;

    const claimed = await claimDelivery("test-worker");
    expect(claimed?.deliveryId).toBe(deliveryId);
    await processClaimedDelivery(deliveryId, "test-worker");

    const afterFail = await Delivery.findOne({ deliveryId });
    expect(afterFail?.status).toBe("retrying");
    expect(afterFail?.attemptCount).toBe(1);

    await Delivery.updateOne(
      { deliveryId },
      { $set: { status: "delivering", lockedUntil: new Date(Date.now() - 1000), nextAttemptAt: new Date() } }
    );
    const reclaimed = await claimDelivery("other-worker");
    expect(reclaimed?.deliveryId).toBe(deliveryId);

    await Delivery.updateOne(
      { deliveryId },
      { $set: { status: "retrying", attemptCount: 4, nextAttemptAt: new Date(), lockedUntil: null } }
    );
    const last = await claimDelivery("test-worker");
    expect(last?.deliveryId).toBe(deliveryId);
    await processClaimedDelivery(deliveryId, "test-worker");
    const dead = await Delivery.findOne({ deliveryId });
    expect(dead?.status).toBe("dead");

    const replay = await request(app)
      .post(`/api/deliveries/${deliveryId}/replay`)
      .set("Authorization", `Bearer ${user.token}`);
    expect(replay.status).toBe(202);
    expect(replay.body.delivery.deliveryId).not.toBe(deliveryId);
    expect(replay.body.delivery.replayOfDeliveryId).toBe(deliveryId);

    const original = await Delivery.findOne({ deliveryId });
    expect(original?.status).toBe("dead");
  });

  it("cancels outstanding deliveries when an endpoint is disabled", async () => {
    const user = await register();
    const endpoint = await request(app)
      .post("/api/endpoints")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ url: "http://127.0.0.1:9/fail" });

    const ingested = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${user.apiKey}`)
      .send({ type: "demo.fail", payload: {} });

    await request(app)
      .post(`/api/endpoints/${endpoint.body.endpoint.id}/disable`)
      .set("Authorization", `Bearer ${user.token}`);

    const delivery = await Delivery.findOne({ deliveryId: ingested.body.deliveries[0].deliveryId });
    expect(delivery?.status).toBe("cancelled");
  });

  it("sends a test delivery to one endpoint only", async () => {
    const user = await register();
    const first = await request(app)
      .post("/api/endpoints")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ url: "http://localhost:9999/hooks", eventTypes: ["demo.ping"] });
    await request(app)
      .post("/api/endpoints")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ url: "http://localhost:9998/hooks", eventTypes: ["demo.ping"] });

    const tested = await request(app)
      .post(`/api/endpoints/${first.body.endpoint.id}/test`)
      .set("Authorization", `Bearer ${user.token}`);
    expect(tested.status).toBe(202);
    expect(tested.body.event.type).toBe("eventrelay.test");
    expect(tested.body.delivery.endpointId).toBe(first.body.endpoint.id);

    const deliveries = await Delivery.find({ eventId: tested.body.event.id });
    expect(deliveries).toHaveLength(1);
  });

  it("honors Retry-After when scheduling the next attempt", async () => {
    expect(parseRetryAfterMs("12")).toBe(12_000);

    const server = http.createServer((_req, res) => {
      res.writeHead(429, { "Retry-After": "12", "content-type": "text/plain" });
      res.end("slow down");
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;

    try {
      const user = await register();
      await request(app)
        .post("/api/endpoints")
        .set("Authorization", `Bearer ${user.token}`)
        .send({ url: `http://127.0.0.1:${port}/hooks` });

      const ingested = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${user.apiKey}`)
        .send({ type: "demo.ping", payload: {} });
      const deliveryId = ingested.body.deliveries[0].deliveryId as string;
      const claimed = await claimDelivery("test-worker");
      expect(claimed?.deliveryId).toBe(deliveryId);

      const before = Date.now();
      await processClaimedDelivery(deliveryId, "test-worker");
      const afterFail = await Delivery.findOne({ deliveryId });
      expect(afterFail?.status).toBe("retrying");
      expect(afterFail?.lastStatusCode).toBe(429);
      const delay = (afterFail?.nextAttemptAt?.getTime() ?? 0) - before;
      expect(delay).toBeGreaterThanOrEqual(11_000);
      expect(delay).toBeLessThan(14_000);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
  });

  it("auto-pauses an endpoint after three consecutive dead deliveries", async () => {
    const user = await register();
    const endpoint = await request(app)
      .post("/api/endpoints")
      .set("Authorization", `Bearer ${user.token}`)
      .send({ url: "http://127.0.0.1:9/fail" });

    for (let i = 0; i < 3; i += 1) {
      const ingested = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${user.apiKey}`)
        .send({ type: "demo.fail", payload: { n: i } });
      const deliveryId = ingested.body.deliveries[0].deliveryId as string;
      await Delivery.updateOne(
        { deliveryId },
        { $set: { status: "retrying", attemptCount: 4, nextAttemptAt: new Date(), lockedUntil: null } }
      );
      const claimed = await claimDelivery("test-worker");
      expect(claimed?.deliveryId).toBe(deliveryId);
      await processClaimedDelivery(deliveryId, "test-worker");
      const dead = await Delivery.findOne({ deliveryId });
      expect(dead?.status).toBe("dead");
    }

    const paused = await Endpoint.findById(endpoint.body.endpoint.id);
    expect(paused?.enabled).toBe(false);
    expect(paused?.disabledReason).toMatch(/auto:/);
    expect(paused?.consecutiveDeadCount).toBe(3);

    const blocked = await request(app)
      .post(`/api/endpoints/${endpoint.body.endpoint.id}/test`)
      .set("Authorization", `Bearer ${user.token}`);
    expect(blocked.status).toBe(409);
  });
});
