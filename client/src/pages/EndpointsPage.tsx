import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pause, Pencil, Play, Plus, Radio, Trash2, Zap } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { Delivery, Endpoint } from "../api/types";
import { CopyValue } from "../components/CopyValue";
import { iconSize, iconStroke } from "../components/Icon";
import { LoadingLine } from "../components/LoadingLine";
import { usePageTitle } from "../hooks/usePageTitle";
import { demoReceiverBase, demoReceiverUrl } from "../lib/demo";
import { formatWhen } from "../lib/format";

function parseEventTypes(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function EndpointsPage() {
  usePageTitle("Endpoints");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [url, setUrl] = useState(demoReceiverUrl("success", "ENDPOINT_ID"));
  const [description, setDescription] = useState("Demo receiver");
  const [eventTypes, setEventTypes] = useState("demo.ping");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editUrl, setEditUrl] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editEventTypes, setEditEventTypes] = useState("");

  const endpoints = useQuery({
    queryKey: ["endpoints"],
    queryFn: () => api<{ endpoints: Endpoint[] }>("/api/endpoints"),
    refetchInterval: 4000
  });

  async function refreshEndpoints() {
    await queryClient.invalidateQueries({ queryKey: ["endpoints"] });
  }

  const create = useMutation({
    mutationFn: () =>
      api<{ endpoint: Endpoint }>("/api/endpoints", {
        method: "POST",
        body: JSON.stringify({
          url,
          description,
          eventTypes: parseEventTypes(eventTypes)
        })
      }),
    onSuccess: async (result) => {
      setError("");
      try {
        if (url.includes("ENDPOINT_ID")) {
          await api(`/api/endpoints/${result.endpoint.id}`, {
            method: "PATCH",
            body: JSON.stringify({ url: url.replace("ENDPOINT_ID", result.endpoint.id) })
          });
        }
        setNotice("Endpoint saved. Send a test delivery or publish an event from Events.");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Endpoint saved, but the demo URL could not be updated");
      }
      await refreshEndpoints();
    },
    onError: (err: Error) => setError(err.message)
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice("");
    create.mutate();
  }

  async function runAction(action: () => Promise<void>, fallback: string) {
    try {
      setError("");
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : fallback);
    }
  }

  async function setDemo(endpoint: Endpoint, mode: "success" | "fail" | "timeout" | "retry-after") {
    await runAction(async () => {
      await api(`/api/endpoints/${endpoint.id}`, {
        method: "PATCH",
        body: JSON.stringify({ url: demoReceiverUrl(mode, endpoint.id) })
      });
      await refreshEndpoints();
    }, "Could not switch demo receiver");
  }

  async function sendTest(endpoint: Endpoint) {
    await runAction(async () => {
      const result = await api<{ delivery: Delivery }>(`/api/endpoints/${endpoint.id}/test`, {
        method: "POST"
      });
      const deliveryId = result.delivery.deliveryId;
      queryClient.setQueryData(["delivery", deliveryId], { delivery: result.delivery, attempts: [] });
      await refreshEndpoints();
      await queryClient.invalidateQueries({ queryKey: ["deliveries"] });
      navigate(`/deliveries/${deliveryId}`);
    }, "Could not send a test delivery");
  }

  function startEdit(endpoint: Endpoint) {
    setEditingId(endpoint.id);
    setEditUrl(endpoint.url);
    setEditDescription(endpoint.description);
    setEditEventTypes(endpoint.eventTypes.join(", "));
    setError("");
  }

  async function saveEdit(event: FormEvent, endpoint: Endpoint) {
    event.preventDefault();
    await runAction(async () => {
      await api(`/api/endpoints/${endpoint.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          url: editUrl,
          description: editDescription,
          eventTypes: parseEventTypes(editEventTypes)
        })
      });
      setEditingId(null);
      setNotice("Endpoint updated.");
      await refreshEndpoints();
    }, "Could not update endpoint");
  }

  async function removeEndpoint(endpoint: Endpoint) {
    if (!window.confirm(`Delete ${endpoint.description || endpoint.url}? Outstanding deliveries will be cancelled.`)) {
      return;
    }
    await runAction(async () => {
      await api(`/api/endpoints/${endpoint.id}`, { method: "DELETE" });
      if (editingId === endpoint.id) setEditingId(null);
      setNotice("Endpoint deleted.");
      await refreshEndpoints();
    }, "Could not delete endpoint");
  }

  const list = (
    <div className="block">
      <h3>Registered receivers</h3>
      {endpoints.isPending && !endpoints.data ? <LoadingLine label="Loading endpoints…" /> : null}
      {endpoints.error ? <div className="error">{(endpoints.error as Error).message}</div> : null}
      {error ? <div className="error">{error}</div> : null}
      {notice ? <div className="notice">{notice}</div> : null}
      {endpoints.data?.endpoints.length === 0 ? (
        <div className="empty">
          <Radio className="empty-icon" strokeWidth={iconStroke} aria-hidden />
          <p>No endpoints yet. Create one to start receiving deliveries.</p>
        </div>
      ) : (
        <div className="endpoint-list">
          {endpoints.data?.endpoints.map((endpoint) => (
            <article className={`endpoint-card${endpoint.enabled ? "" : " paused"}`} key={endpoint.id}>
              {editingId === endpoint.id ? (
                <form className="form" onSubmit={(event) => saveEdit(event, endpoint)}>
                  <label>
                    URL
                    <input value={editUrl} onChange={(e) => setEditUrl(e.target.value)} required />
                  </label>
                  <label>
                    Description
                    <input value={editDescription} onChange={(e) => setEditDescription(e.target.value)} />
                  </label>
                  <label>
                    Event types
                    <input value={editEventTypes} onChange={(e) => setEditEventTypes(e.target.value)} />
                  </label>
                  <div className="row">
                    <button className="btn" type="submit">
                      Save
                    </button>
                    <button className="btn secondary" type="button" onClick={() => setEditingId(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div>
                    <strong>{endpoint.description || "Untitled endpoint"}</strong>
                    <div className="mono url">{endpoint.url}</div>
                    <div className="muted">{endpoint.eventTypes.join(", ") || "all events"}</div>
                  </div>
                  <div className="chips">
                    <span className={`chip ${endpoint.enabled ? "live" : "bad"}`}>
                      {endpoint.enabled ? "enabled" : "paused"}
                    </span>
                    <span className="chip">Last status: {endpoint.lastStatusCode ?? "-"}</span>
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
                      onClick={() =>
                        runAction(async () => {
                          await api(`/api/endpoints/${endpoint.id}/${endpoint.enabled ? "disable" : "enable"}`, {
                            method: "POST"
                          });
                          await refreshEndpoints();
                        }, "Could not update endpoint")
                      }
                    >
                      {endpoint.enabled ? (
                        <Pause size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
                      ) : (
                        <Play size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
                      )}
                      {endpoint.enabled ? "Disable" : "Enable"}
                    </button>
                    <button className="btn secondary" type="button" onClick={() => startEdit(endpoint)}>
                      <Pencil size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
                      Edit
                    </button>
                    <button className="btn danger" type="button" onClick={() => removeEndpoint(endpoint)}>
                      <Trash2 size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
                      Delete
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
                    <button
                      className="btn secondary compact"
                      type="button"
                      onClick={() => setDemo(endpoint, "retry-after")}
                    >
                      Retry-After
                    </button>
                  </div>
                </>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );

  const form = (
    <form className="block form" onSubmit={onSubmit}>
      <h3>Register endpoint</h3>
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
      <p className="hint">
        Comma-separated types. Leave blank to receive every event type. Demo receivers use{" "}
        {demoReceiverBase()}.
      </p>
      <button className="btn" type="submit" disabled={create.isPending}>
        <Plus size={iconSize.action} strokeWidth={iconStroke} aria-hidden />
        Create endpoint
      </button>
    </form>
  );

  return (
    <section className="stack">
      <div>
        <h2 className="page-title">Endpoints</h2>
        <p className="lede">
          Register webhook destinations, configure event subscriptions, and monitor receiver health. Test endpoints,
          inspect failures, and automatically pause unreliable receivers after three consecutive dead deliveries.
        </p>
      </div>
      <div className="desk desk-even">
        {list}
        {form}
      </div>
    </section>
  );
}
