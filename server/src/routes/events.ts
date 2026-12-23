import { Router } from "express";
import { z } from "zod";
import { requireApiKey, requireJwt } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import {
  getEvent,
  ingestEvent,
  listEvents,
  serializeDelivery,
  serializeEvent
} from "../services/eventService.js";

const ingestSchema = z.object({
  type: z.string().min(1).max(100),
  payload: z.unknown()
});
const idSchema = z.object({ id: z.string().min(1) });

export const eventsRouter = Router();

eventsRouter.post("/", requireApiKey, validate(ingestSchema), async (req, res, next) => {
  try {
    const result = await ingestEvent({
      userId: req.user!._id.toString(),
      type: req.body.type,
      payload: req.body.payload ?? {},
      idempotencyKey: req.header("idempotency-key") ?? undefined
    });
    res.status(202).json({
      event: serializeEvent(result.event),
      deliveries: result.deliveries.map(serializeDelivery),
      idempotentReplay: result.replayed
    });
  } catch (error) {
    next(error);
  }
});

eventsRouter.post("/test", requireJwt, validate(ingestSchema), async (req, res, next) => {
  try {
    const result = await ingestEvent({
      userId: req.user!._id.toString(),
      type: req.body.type,
      payload: req.body.payload ?? {},
      idempotencyKey: req.header("idempotency-key") ?? undefined
    });
    res.status(202).json({
      event: serializeEvent(result.event),
      deliveries: result.deliveries.map(serializeDelivery),
      idempotentReplay: result.replayed
    });
  } catch (error) {
    next(error);
  }
});

eventsRouter.get("/", requireJwt, async (req, res, next) => {
  try {
    const events = await listEvents(req.user!._id.toString());
    res.json({ events: events.map(serializeEvent) });
  } catch (error) {
    next(error);
  }
});

eventsRouter.get("/:id", requireJwt, validate(idSchema, "params"), async (req, res, next) => {
  try {
    const result = await getEvent(req.user!._id.toString(), String(req.params.id));
    res.json({
      event: serializeEvent(result.event),
      deliveries: result.deliveries.map(serializeDelivery)
    });
  } catch (error) {
    next(error);
  }
});
