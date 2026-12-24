import { KeyRound } from "lucide-react";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import type { User } from "../api/types";
import { CopyValue } from "../components/CopyValue";
import { iconSize, iconStroke } from "../components/Icon";
import { LoadingLine } from "../components/LoadingLine";
import { usePageTitle } from "../hooks/usePageTitle";

export function SettingsPage() {
  usePageTitle("Settings");
  const queryClient = useQueryClient();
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
          Manage your EventRelay API credentials. Use your ingest key to authenticate event publishing from your
          applications (<code className="mono">POST /api/events</code>). Rotate compromised keys instantly. The previous key
          stops working immediately.
        </p>
      </div>
      <div className="block stack">
        {me.isLoading ? <LoadingLine label="Loading account…" /> : null}
        {me.error ? <div className="error">{(me.error as Error).message}</div> : null}
        <dl className="facts">
          <div>
            <dt>Signed in as</dt>
            <dd>{me.data?.user.email ?? "-"}</dd>
          </div>
          <div>
            <dt>Current key prefix</dt>
            <dd className="mono">{me.data?.user.apiKeyPrefix ?? "-"}</dd>
          </div>
        </dl>
        {error ? <div className="error">{error}</div> : null}
        {apiKey ? (
          <div>
            <p className="lede">New key below. Copy it before you leave. The previous key is already invalid.</p>
            <CopyValue value={apiKey} />
          </div>
        ) : null}
        <button
          className="btn"
          type="button"
          onClick={async () => {
            try {
              const result = await api<{ apiKey: string; user: User }>("/api/auth/api-key/rotate", { method: "POST" });
              setApiKey(result.apiKey);
              setError("");
              await queryClient.invalidateQueries({ queryKey: ["me"] });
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
