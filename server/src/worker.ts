import { connectDb, disconnectDb } from "./db.js";
import { startWorkerLoop } from "./worker/loop.js";
import { logger } from "./utils/logger.js";
import { randomToken } from "./utils/crypto.js";

async function main() {
  await connectDb();
  const workerId = `worker_${randomToken(4)}`;
  const loop = startWorkerLoop(workerId);
  logger.info({ workerId }, "worker started");

  const shutdown = async () => {
    logger.info("worker shutting down");
    await loop.stop();
    await disconnectDb();
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown());
  process.on("SIGINT", () => void shutdown());
}

main().catch((error) => {
  logger.error({ err: error }, "worker failed to start");
  process.exit(1);
});
