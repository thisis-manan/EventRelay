export function shortId(id: string): string {
  return id.length > 20 ? `${id.slice(0, 12)}…${id.slice(-4)}` : id;
}

export function formatWhen(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleString() : "never";
}
