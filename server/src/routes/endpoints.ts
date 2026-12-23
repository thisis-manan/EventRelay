import { Router } from "express";
import { z } from "zod";
import { requireJwt } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import {
  createEndpoint,
  deleteEndpoint,
  getEndpoint,
  listEndpoints,
  serializeEndpoint,
  setEndpointEnabled,
  updateEndpoint
} from "../services/endpointService.js";
import { enqueueEndpointTest, serializeDelivery, serializeEvent } from "../services/eventService.js";

const createSchema = z.object({
  url: z.string().min(1),
  description: z.string().max(200).optional(),
  eventTypes: z.array(z.string().min(1)).optional()
});

const updateSchema = createSchema.partial();
const idSchema = z.object({ id: z.string().min(1) });

export const endpointsRouter = Router();
endpointsRouter.use(requireJwt);

endpointsRouter.get("/", async (req, res, next) => {
  try {
    const endpoints = await listEndpoints(req.user!._id.toString());
    res.json({ endpoints: endpoints.map(serializeEndpoint) });
  } catch (error) {
    next(error);
  }
});

endpointsRouter.post("/", validate(createSchema), async (req, res, next) => {
  try {
    const endpoint = await createEndpoint(req.user!._id.toString(), req.body);
    res.status(201).json({ endpoint: serializeEndpoint(endpoint) });
  } catch (error) {
    next(error);
  }
});

endpointsRouter.get("/:id", validate(idSchema, "params"), async (req, res, next) => {
  try {
    const endpoint = await getEndpoint(req.user!._id.toString(), String(req.params.id));
    res.json({ endpoint: serializeEndpoint(endpoint) });
  } catch (error) {
    next(error);
  }
});

endpointsRouter.patch("/:id", validate(idSchema, "params"), validate(updateSchema), async (req, res, next) => {
  try {
    const endpoint = await updateEndpoint(req.user!._id.toString(), String(req.params.id), req.body);
    res.json({ endpoint: serializeEndpoint(endpoint) });
  } catch (error) {
    next(error);
  }
});

endpointsRouter.post("/:id/test", validate(idSchema, "params"), async (req, res, next) => {
  try {
    const result = await enqueueEndpointTest(req.user!._id.toString(), String(req.params.id));
    res.status(202).json({
      event: serializeEvent(result.event),
      delivery: serializeDelivery(result.delivery)
    });
  } catch (error) {
    next(error);
  }
});

endpointsRouter.post("/:id/enable", validate(idSchema, "params"), async (req, res, next) => {
  try {
    const endpoint = await setEndpointEnabled(req.user!._id.toString(), String(req.params.id), true);
    res.json({ endpoint: serializeEndpoint(endpoint) });
  } catch (error) {
    next(error);
  }
});

endpointsRouter.post("/:id/disable", validate(idSchema, "params"), async (req, res, next) => {
  try {
    const endpoint = await setEndpointEnabled(req.user!._id.toString(), String(req.params.id), false);
    res.json({ endpoint: serializeEndpoint(endpoint) });
  } catch (error) {
    next(error);
  }
});

endpointsRouter.delete("/:id", validate(idSchema, "params"), async (req, res, next) => {
  try {
    await deleteEndpoint(req.user!._id.toString(), String(req.params.id));
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});
