import { Router } from "express";
import { z } from "zod";
import { requireJwt } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import {
  getDelivery,
  getStats,
  listDeliveries,
  replayDelivery,
  serializeDelivery
} from "../services/deliveryService.js";

const idSchema = z.object({ id: z.string().min(1) });

export const deliveriesRouter = Router();
deliveriesRouter.use(requireJwt);

deliveriesRouter.get("/", async (req, res, next) => {
  try {
    const deliveries = await listDeliveries(req.user!._id.toString());
    res.json({ deliveries: deliveries.map(serializeDelivery) });
  } catch (error) {
    next(error);
  }
});

deliveriesRouter.get("/:id", validate(idSchema, "params"), async (req, res, next) => {
  try {
    const result = await getDelivery(req.user!._id.toString(), String(req.params.id));
    res.json({
      delivery: serializeDelivery(result.delivery),
      attempts: result.attempts.map((attempt) => ({
        attemptNumber: attempt.attemptNumber,
        statusCode: attempt.statusCode ?? null,
        latencyMs: attempt.latencyMs,
        error: attempt.error ?? null,
        responseBodySnippet: attempt.responseBodySnippet ?? null,
        createdAt: attempt.createdAt
      }))
    });
  } catch (error) {
    next(error);
  }
});

deliveriesRouter.post("/:id/replay", validate(idSchema, "params"), async (req, res, next) => {
  try {
    const delivery = await replayDelivery(req.user!._id.toString(), String(req.params.id));
    res.status(202).json({ delivery: serializeDelivery(delivery) });
  } catch (error) {
    next(error);
  }
});

export const statsRouter = Router();
statsRouter.get("/", requireJwt, async (req, res, next) => {
  try {
    res.json(await getStats(req.user!._id.toString()));
  } catch (error) {
    next(error);
  }
});
