import { claimDelivery } from "./claim.js";
import { processClaimedDelivery } from "./deliver.js";
import { logger } from "../utils/logger.js";

export function startWorkerLoop(workerId: string) {
  let stopped = false;
  let current: Promise<void> | null = null;

  const tick = async () => {
    if (stopped) return;
    try {
      const claimed = await claimDelivery(workerId);
      if (claimed) {
        current = processClaimedDelivery(claimed.deliveryId, workerId);
        await current;
        current = null;
      }
    } catch (error) {
      logger.error({ err: error }, "worker tick failed");
    }
  };

  const timer = setInterval(() => {
    void tick();
  }, 500);
  void tick();

  return {
    async stop() {
      stopped = true;
      clearInterval(timer);
      if (current) {
        await current;
      }
    }
  };
}
