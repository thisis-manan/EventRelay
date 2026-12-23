import { Check, Copy, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { iconSize, iconStroke } from "./Icon";

export function CopyValue({ value, secret = false }: { value: string; secret?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState(!secret);

  return (
    <span className="copy-value">
      <code className="mono">{shown ? value : "••••••••••••••••"}</code>
      {secret ? (
        <button className="btn secondary compact" type="button" onClick={() => setShown((open) => !open)}>
          {shown ? (
            <EyeOff size={iconSize.compact} strokeWidth={iconStroke} aria-hidden />
          ) : (
            <Eye size={iconSize.compact} strokeWidth={iconStroke} aria-hidden />
          )}
          {shown ? "Hide" : "Show"}
        </button>
      ) : null}
      <button
        className="btn secondary compact"
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1200);
        }}
      >
        {copied ? (
          <Check size={iconSize.compact} strokeWidth={iconStroke} aria-hidden />
        ) : (
          <Copy size={iconSize.compact} strokeWidth={iconStroke} aria-hidden />
        )}
        {copied ? "Copied" : "Copy"}
      </button>
    </span>
  );
}