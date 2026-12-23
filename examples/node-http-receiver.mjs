/**
 * Minimal EventRelay receiver.
 *
 *   EVENTRELAY_SECRET=whsec_... node examples/node-http-receiver.mjs
 *
 * Then point an endpoint at http://localhost:8787/webhooks/eventrelay
 * (localhost URLs are allowed only outside production).
 */
import crypto from "node:crypto";
import http from "node:http";

const secret = process.env.EVENTRELAY_SECRET;
const port = Number(process.env.PORT ?? 8787);
const toleranceSec = 300;
const seen = new Set();

if (!secret) {
  console.error("Set EVENTRELAY_SECRET to the endpoint signing secret.");
  process.exit(1);
}

function timingSafeEqualHex(left, right) {
  const a = Buffer.from(left, "hex");
  const b = Buffer.from(right, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function verify({ timestamp, signatureHeader, rawBody }) {
  if (!timestamp || !signatureHeader) {
    return "missing signature headers";
  }
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > toleranceSec) {
    return "stale or invalid timestamp";
  }
  const expected = crypto.createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  const provided = signatureHeader.startsWith("v1=") ? signatureHeader.slice(3) : signatureHeader;
  if (!timingSafeEqualHex(expected, provided)) {
    return "invalid signature";
  }
  return null;
}

const server = http.createServer((req, res) => {
  if (req.method !== "POST" || req.url !== "/webhooks/eventrelay") {
    res.writeHead(404).end();
    return;
  }

  const chunks = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", () => {
    const rawBody = Buffer.concat(chunks).toString("utf8");
    const reason = verify({
      timestamp: req.headers["x-eventrelay-timestamp"],
      signatureHeader: req.headers["x-eventrelay-signature"],
      rawBody
    });
    if (reason) {
      res.writeHead(401, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: reason }));
      return;
    }

    const deliveryId = req.headers["x-eventrelay-id"];
    if (typeof deliveryId === "string" && seen.has(deliveryId)) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, duplicate: true }));
      return;
    }
    if (typeof deliveryId === "string") {
      seen.add(deliveryId);
    }

    const event = JSON.parse(rawBody);
    console.log("accepted", event.type, deliveryId);
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`EventRelay receiver listening on http://127.0.0.1:${port}/webhooks/eventrelay`);
});
