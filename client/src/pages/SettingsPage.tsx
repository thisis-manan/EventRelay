import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { User } from "../api/types";

export function SettingsPage() {
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api<{ user: User }>("/api/auth/me")
  });
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState("");

  return (
    <section className="grid">
      <div>
        <h2 className="page-title">Settings</h2>
        <p className="muted">Rotate the ingest key if it was exposed. The previous key stops working immediately.</p>
      </div>
      <div className="card">
        <p>Signed in as {me.data?.user.email}</p>
        <p>
          Current key prefix: <span className="mono">{me.data?.user.apiKeyPrefix}</span>
        </p>
        {error ? <div className="error">{error}</div> : null}
        {apiKey ? (
          <p>
            New key, shown once: <span className="mono">{apiKey}</span>
          </p>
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
          Rotate API key
        </button>
      </div>
    </section>
  );
}
