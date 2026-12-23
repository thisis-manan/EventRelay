import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pause, Play, Plus, Radio, Zap } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { Delivery, Endpoint } from "../api/types";
import { CopyValue } from "../components/CopyValue";
import { iconSize, iconStroke } from "../components/Icon";
import { LoadingLine } from "../components/LoadingLine";
import { usePageTitle } from "../hooks/usePageTitle";
import { formatWhen } from "../lib/format";

export function EndpointsPage() {
  usePageTitle("Endpoints");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("http://localhost:4000/demo/receiver/success/ENDPOINT_ID");
  const [description, setDescription] = useState("Demo receiver");
  const [eventTypes, setEventTypes] = useState("demo.ping");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const endpoints = useQuery({
    queryKey: ["endpoints"],
    queryFn: () => api<{ endpoints: Endpoint[] }>("/api/endpoints"),
    refetchInterval: 4000
  });

  const create = useMutation({
    mutationFn: () =>
      api<{ endpoint: Endpoint }>("/api/endpoints", {
        method: "POST",
        body: JSON.stringify({
          url,
          description,
          eventTypes: eventTypes
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean)
        })
      }),
    onSuccess: async (result) => {
      setError("");
      setNotice("Endpoint created. Send a test delivery or publish an event.");
      if (url.includes("ENDPOINT_ID")) {
        const demoUrl = url.replace("ENDPOINT_ID", result.endpoint.id);
        await api(`/api/endpoints/${result.endpoint.id}`, {
          method: "PATCH",
          body: JSON.stringify({ url: demoUrl })
        });
      }
      await queryClient.invalidateQueries({ queryKey: ["endpoints"] });
    },
    onError: (err: Error) => setError(err.message)
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice("");
    create.mutate();
  }

  async function setDemo(endpoint: Endpoint, mode: "success" | "fail" | "timeout" | "retry-after") {
    await api(`/api/endpoints/${endpoint.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        url: `http://localhost:4000/demo/receiver/${mode}/${endpoint.id}`
      })
    });
    await queryClient.invalidateQueries({ queryKey: ["endpoints"] });
  }

  async function sendTest(endpoint: Endpoint) {
    try {
      const result = await api<{ delivery: Delivery }>(`/api/endpoints/${endpoint.id}/test`, {
        method: "POST"
      });
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["endpoints"] });
      await queryClient.invalidateQueries({ queryKey: ["deliveries"] });
      navigate(`/deliveries/${result.delivery.deliveryId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send a test delivery");
    }
  }

  const list = (
    <div className="block">
      <h3>Registered receivers</h3>
      {endpoints.isLoading ? <LoadingLine label="Loading endpoints…" /> : null}
      {endpoints.error ? <div className="error">{(endpoints.error as Error).message}</div> : null}
      {endpoints.data?.endpoints.length === 0 ? (
        <div className="empty">
          <Radio className="empty-icon" strokeWidth={iconStroke} aria-hidden />
          <p>No endpoints yet. Create one to start receiving deliveries.</p>
        </div>
      ) : (
        <div className="endpoint-list">
          {endpoints.data?.endpoints.map((endpoint) => (
            <article className={`endpoint-card${endpoint.enabled ? "" : " paused"}`} key={endpoint.id}>
              <div>
                <strong>{endpoint.description || "Untitled endpoint"}</strong>
                <div className="mono url">{endpoint.url}</div>
                <div className="muted">{endpoint.eventTypes.join(", ") || "all events"}</div>
              </div>
              <div className="chips">
                <span className={`chip ${endpoint.enabled ? "live" : "bad"}`}>
                  {endpoint.enabled ? "enabled" : "paused"}
                </span>
                <span className="chip">Last status: {endpoint.lastStatusCode ?? "—"}</span>
                <span className="chip">Dead streak: {endpoint.consecutiveDeadCount}</span>
                <span className={`chip${endpoint.lastSuccessAt ? " ok" : ""}`}>
                  Success: {formatWhen(endpoint.lastSuccessAt)}
                </span>
                <span className={`chip${endpoint.lastFailureAt ? " bad" : ""}`}>
                  Failure: {formatWhen(endpoint.lastFailureAt)}
                </span>
              </div>
              {endpoint.disabledReason ? <div className="muted">{endpoint.disabledReason}</div> : null}
              <div>
                <div className="muted">Signing secret</div>
                <CopyValue value={endpoint.secret} secret />
              </div>
              <div className="row">
                <button
                  className="btn"
                  type="button"
                  disabled={!endpoint.enabled}
                  onClick={() => sendTest(endpoint)}
                >
                  <Zap size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
                  Test endpoint
                </button>
                <button
                  className="btn secondary"
                  type="button"
                  onClick={async () => {
                    await api(`/api/endpoints/${endpoint.id}/${endpoint.enabled ? "disable" : "enable"}`, {
                      method: "POST"
                    });
                    await queryClient.invalidateQueries({ queryKey: ["endpoints"] });
                  }}
                >
                  {endpoint.enabled ? (
                    <Pause size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
                  ) : (
                    <Play size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
                  )}
                  {endpoint.enabled ? "Disable" : "Enable"}
                </button>
              </div>
              <div className="demo-row">
                <span className="muted">Demo receiver modes</span>
                <button className="btn secondary compact" type="button" onClick={() => setDemo(endpoint, "success")}>
                  Success
                </button>
                <button className="btn secondary compact" type="button" onClick={() => setDemo(endpoint, "fail")}>
                  Fail
                </button>
                <button className="btn secondary compact" type="button" onClick={() => setDemo(endpoint, "timeout")}>
                  Timeout
                </button>
                <button className="btn secondary compact" type="button" onClick={() => setDemo(endpoint, "retry-after")}>
                  Retry-After
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );

  const form = (
    <form className="block form" onSubmit={onSubmit}>
      <h3>Register endpoint</h3>
      {notice ? <div className="notice">{notice}</div> : null}
      {error ? <div className="error">{error}</div> : null}
      <label>
        URL
        <input value={url} onChange={(e) => setUrl(e.target.value)} required />
      </label>
      <label>
        Description
        <input value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label>
        Event types
        <input value={eventTypes} onChange={(e) => setEventTypes(e.target.value)} />
      </label>
      <p className="hint">Comma separated. Leave blank to receive every event.</p>
      <button className="btn" type="submit" disabled={create.isPending}>
        <Plus size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
        Create endpoint
      </button>
    </form>
  );

  const hasEndpoints = (endpoints.data?.endpoints.length ?? 0) > 0;

  return (
    <section className="stack">
      <div>
        <h2 className="page-title">Endpoints</h2>
        <p className="lede">
          Register a URL, send one test delivery, and pause a receiver that keeps dying. Three consecutive dead
          deliveries auto-pause the endpoint.
        </p>
      </div>
      <div className="desk">
        {hasEndpoints ? (
          <>
            {list}
            {form}
          </>
        ) : (
          <>
            {form}
            {list}
          </>
        )}
      </div>
    </section>
  );
}
