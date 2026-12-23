export function LoadingLine({ label = "Loading…" }: { label?: string }) {
  return <p className="muted loading-line">{label}</p>;
}