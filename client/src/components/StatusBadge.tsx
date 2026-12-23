import { deliveryStatusLabel } from "../lib/status";

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`stamp ${status}`} title={status}>
      {deliveryStatusLabel(status)}
    </span>
  );
}