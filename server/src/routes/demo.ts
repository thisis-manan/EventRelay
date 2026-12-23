import { Router, type Request, type Response } from "express";
import { Endpoint } from "../models/Endpoint.js";
import { verifySignature } from "../utils/hmac.js";

export const demoRouter = Router();

async function handleDemo(
  req: Request,
  res: Response,
  mode: "success" | "fail" | "timeout" | "retry-after"
) {
  const endpoint = await Endpoint.findById(req.params.endpointId);
  if (!endpoint) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "Endpoint not found", details: [] } });
    return;
  }

  const rawBody = req.rawBody ?? JSON.stringify(req.body ?? {});
  const verified = verifySignature({
    secret: endpoint.secret,
    timestamp: req.header("x-eventrelay-timestamp") ?? undefined,
    signatureHeader: req.header("x-eventrelay-signature") ?? undefined,
    rawBody
  });

  if (!verified.ok) {
    res.status(401).json({
      error: { code: "INVALID_SIGNATURE", message: verified.reason, details: [] }
    });
    return;
  }

  if (mode === "timeout") {
    await new Promise((resolve) => setTimeout(resolve, 12000));
    res.status(200).json({ ok: true, mode });
    return;
  }

  if (mode === "fail") {
    res.status(500).json({ ok: false, mode });
    return;
  }

  if (mode === "retry-after") {
    res.setHeader("Retry-After", "3");
    res.status(429).json({ ok: false, mode, retryAfterSeconds: 3 });
    return;
  }

  res.status(200).json({ ok: true, mode });
}

demoRouter.post("/receiver/success/:endpointId", (req, res, next) => {
  handleDemo(req, res, "success").catch(next);
});
demoRouter.post("/receiver/fail/:endpointId", (req, res, next) => {
  handleDemo(req, res, "fail").catch(next);
});
demoRouter.post("/receiver/timeout/:endpointId", (req, res, next) => {
  handleDemo(req, res, "timeout").catch(next);
});
demoRouter.post("/receiver/retry-after/:endpointId", (req, res, next) => {
  handleDemo(req, res, "retry-after").catch(next);
});
