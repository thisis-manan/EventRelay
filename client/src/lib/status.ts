const labels: Record<string, string> = {
  pending: "Pending",
  delivering: "Delivering",
  succeeded: "Succeeded",
  retrying: "Retrying",
  dead: "Dead",
  cancelled: "Cancelled"
};

export function deliveryStatusLabel(status: string): string {
  return labels[status] ?? status;
}