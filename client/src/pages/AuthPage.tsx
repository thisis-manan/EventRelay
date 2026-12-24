import { FormEvent, useState } from "react";
import { ArrowRight, LogIn, UserPlus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { api, getPendingApiKey, setPendingApiKey, setToken } from "../api/client";
import { usePageTitle } from "../hooks/usePageTitle";
import { CopyValue } from "../components/CopyValue";
import { iconSize, iconStroke } from "../components/Icon";

export function AuthPage() {
  usePageTitle("Log in");
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [apiKey, setApiKey] = useState(() => getPendingApiKey() ?? "");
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
        setPendingApiKey(result.apiKey);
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

  const brand = (
    <aside className="auth-brand">
      <h1>
        Event<span>Relay</span>
      </h1>
      <p>
        Publish once. EventRelay fans out to your endpoints, signs each POST, and retries failures with backoff. Follow
        every attempt in the desk and replay dead deliveries when the receiver is ready.
      </p>
      <ol className="auth-steps">
        <li>
          <b>01</b>
          <span>Ingest an event. We store it and queue one delivery per matching endpoint.</span>
        </li>
        <li>
          <b>02</b>
          <span>The worker POSTs with a signature your app can verify.</span>
        </li>
        <li>
          <b>03</b>
          <span>Inspect attempts on failure; replay stays separate from automatic retry.</span>
        </li>
      </ol>
    </aside>
  );

  if (apiKey) {
    return (
      <div className="auth-shell">
        {brand}
        <div className="auth-panel">
          <div className="block auth-card stack">
            <h2 className="page-title">Save this API key</h2>
            <p className="lede">
              Copy this ingest key now. We only show it once. You’ll need it for{" "}
              <code className="mono">POST /api/events</code>.
            </p>
            <CopyValue value={apiKey} />
            <button
              className="btn"
              type="button"
              onClick={() => {
                setPendingApiKey(null);
                navigate("/");
              }}
            >
              <ArrowRight size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
              Open desk
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-shell">
      {brand}
      <div className="auth-panel">
        <form className="block auth-card form" onSubmit={onSubmit}>
          <h2 className="page-title">{mode === "login" ? "Log in" : "Create account"}</h2>
          <p className="lede">
            {mode === "login"
              ? "Sign in to open the delivery desk."
              : "Create an account to register endpoints and publish events."}
          </p>
          {error ? <div className="error">{error}</div> : null}
          <label>
            Email
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required autoComplete="email" />
          </label>
          {mode === "register" ? <p className="hint">Use a real-looking address (e.g. you@example.com).</p> : null}
          <label>
            Password
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              minLength={8}
              required
              autoComplete={mode === "login" ? "current-password" : "new-password"}
            />
          </label>
          {mode === "register" ? <p className="hint">Minimum 8 characters.</p> : null}
          <button className="btn" disabled={busy} type="submit">
            {mode === "login" ? (
              <LogIn size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
            ) : (
              <UserPlus size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
            )}
            {mode === "login" ? "Log in" : "Create account"}
          </button>
          <button
            className="auth-switch"
            type="button"
            onClick={() => {
              setError("");
              setMode(mode === "login" ? "register" : "login");
            }}
          >
            {mode === "login" ? "Need an account?" : "Already registered?"}
          </button>
        </form>
      </div>
    </div>
  );
}
