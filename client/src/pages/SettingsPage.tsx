import { KeyRound } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { User } from "../api/types";
import { CopyValue } from "../components/CopyValue";
import { iconSize, iconStroke } from "../components/Icon";
import { usePageTitle } from "../hooks/usePageTitle";

export function SettingsPage() {
  usePageTitle("Settings");
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api<{ user: User }>("/api/auth/me")
  });
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState("");

  return (
    <section className="stack">
      <div>
        <h2 className="page-title">Settings</h2>
        <p className="lede">
          Your ingest key authenticates <code className="mono">POST /api/events</code>. Rotate it if it was exposed;
          the previous key stops working immediately.
        </p>
      </div>
      <div className="block stack">
        <dl className="facts">
          <div>
            <dt>Signed in as</dt>
            <dd>{me.data?.user.email ?? "—"}</dd>
          </div>
          <div>
            <dt>Current key prefix</dt>
            <dd className="mono">{me.data?.user.apiKeyPrefix ?? "—"}</dd>
          </div>
        </dl>
        {error ? <div className="error">{error}</div> : null}
        {apiKey ? (
          <div>
            <p className="lede">New key, shown once. Copy it before you leave this page.</p>
            <CopyValue value={apiKey} />
          </div>
        ) : null}
        <button
          className="btn"
          type="button"
          onClick={async () => {
            try {
              const result = await api<{ apiKey: string }>("/api/auth/api-key/rotate", { method: "POST" });
              setApiKey(result.apiKey);
              setError("");
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not rotate key");
            }
          }}
        >
          <KeyRound size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
          Rotate API key
        </button>
      </div>
    </section>
  );
}