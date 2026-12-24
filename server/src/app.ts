import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import mongoose from "mongoose";
import { env, MAX_PAYLOAD_BYTES } from "./config/env.js";
import { requestId } from "./middleware/requestId.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { authRouter } from "./routes/auth.js";
import { endpointsRouter } from "./routes/endpoints.js";
import { eventsRouter } from "./routes/events.js";
import { deliveriesRouter, statsRouter } from "./routes/deliveries.js";
import { demoRouter } from "./routes/demo.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          "style-src": ["'self'", "https://fonts.googleapis.com"],
          "font-src": ["'self'", "https://fonts.gstatic.com", "data:"]
        }
      }
    })
  );
  app.use(
    cors({
      origin: env.clientOrigin,
      credentials: false
    })
  );
  app.use(requestId);
  app.use(
    express.json({
      limit: MAX_PAYLOAD_BYTES,
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf.toString("utf8");
      }
    })
  );

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 50,
    standardHeaders: true,
    legacyHeaders: false
  });
  const ingestLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false
  });

  app.get("/livez", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/readyz", (_req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ status: ready ? "ready" : "not_ready" });
  });

  app.use("/api/auth", authLimiter, authRouter);
  app.use("/api/endpoints", endpointsRouter);
  app.use("/api/events", ingestLimiter, eventsRouter);
  app.use("/api/deliveries", deliveriesRouter);
  app.use("/api/stats", statsRouter);
  app.use("/demo", demoRouter);

  if (env.isProduction) {
    const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");
    app.use(express.static(clientDist, { index: false }));
    app.get(/^(?!\/api\/|\/demo\/|\/livez$|\/readyz$).*/, (_req, res, next) => {
      res.sendFile(path.join(clientDist, "index.html"), (err) => {
        if (err) next(err);
      });
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
