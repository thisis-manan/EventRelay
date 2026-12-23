export function shortId(id: string): string {
  return id.length > 20 ? `${id.slice(0, 12)}…${id.slice(-4)}` : id;
}

export function formatWhen(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleString() : "never";
}

/** Shorter timestamp for dense tables (attempt tape). */
export function formatWhenCompact(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit"
  });
}
