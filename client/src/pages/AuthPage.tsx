import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, setToken } from "../api/client";

export function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "register") {
        const result = await api<{ token: string; apiKey: string }>("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({ email, password })
        });
        setToken(result.token);
        setApiKey(result.apiKey);
      } else {
        const result = await api<{ token: string }>("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password })
        });
        setToken(result.token);
        navigate("/");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not continue");
    } finally {
      setBusy(false);
    }
  }

  if (apiKey) {
    return (
      <div className="auth-wrap">
        <div className="card auth-card">
          <h1 className="page-title">Save this API key</h1>
          <p className="muted">EventRelay shows the ingest key once. Store it before opening the desk.</p>
          <p className="mono">{apiKey}</p>
          <button className="btn" type="button" onClick={() => navigate("/")}>
            Open dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-wrap">
      <form className="card auth-card form" onSubmit={onSubmit}>
        <h1 className="page-title">{mode === "login" ? "Log in" : "Create account"}</h1>
        <p className="muted">Send events, watch deliveries, and replay failures from one desk.</p>
        {error ? <div className="error">{error}</div> : null}
        <label>
          Email
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required />
        </label>
        <label>
          Password
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            minLength={8}
            required
          />
        </label>
        <button className="btn" disabled={busy} type="submit">
          {mode === "login" ? "Log in" : "Create account"}
        </button>
        <button
          className="btn secondary"
          type="button"
          onClick={() => setMode(mode === "login" ? "register" : "login")}
        >
          {mode === "login" ? "Need an account?" : "Already registered?"}
        </button>
      </form>
    </div>
  );
}
