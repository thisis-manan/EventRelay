export function demoReceiverBase(): string {
  return import.meta.env.DEV ? "http://localhost:4000" : window.location.origin;
}

export function demoReceiverUrl(mode: "success" | "fail" | "timeout" | "retry-after", endpointId: string): string {
  return `${demoReceiverBase()}/demo/receiver/${mode}/${endpointId}`;
}
