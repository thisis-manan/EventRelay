import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { connectDb, disconnectDb } from "./db.js";
import { logger } from "./utils/logger.js";

const app = createApp();

async function main() {
  await connectDb();
  const server = app.listen(env.port, () => {
    logger.info({ port: env.port }, "api listening");
  });

  const shutdown = async () => {
    logger.info("api shutting down");
    server.close();
    await disconnectDb();
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown());
  process.on("SIGINT", () => void shutdown());
}

main().catch((error) => {
  logger.error({ err: error }, "api failed to start");
  process.exit(1);
});
