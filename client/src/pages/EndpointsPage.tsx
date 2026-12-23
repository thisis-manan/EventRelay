import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import type { Endpoint } from "../api/types";

export function EndpointsPage() {
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("http://localhost:4000/demo/receiver/success/ENDPOINT_ID");
  const [description, setDescription] = useState("Demo receiver");
  const [eventTypes, setEventTypes] = useState("demo.ping");
  const [error, setError] = useState("");

  const endpoints = useQuery({
    queryKey: ["endpoints"],
    queryFn: () => api<{ endpoints: Endpoint[] }>("/api/endpoints")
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
    create.mutate();
  }

  async function setDemo(endpoint: Endpoint, mode: "success" | "fail" | "timeout") {
    await api(`/api/endpoints/${endpoint.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        url: `http://localhost:4000/demo/receiver/${mode}/${endpoint.id}`
      })
    });
    await queryClient.invalidateQueries({ queryKey: ["endpoints"] });
  }

  return (
    <section className="grid">
      <div>
        <h2 className="page-title">Endpoints</h2>
        <p className="muted">Register a receiver URL. Demo buttons point the endpoint at the built-in receiver.</p>
      </div>
      <form className="card form" onSubmit={onSubmit}>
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
          Event types, comma separated. Leave blank to receive every event.
          <input value={eventTypes} onChange={(e) => setEventTypes(e.target.value)} />
        </label>
        <button className="btn" type="submit" disabled={create.isPending}>
          Create endpoint
        </button>
      </form>
      <div className="card">
        {endpoints.isLoading ? <p>Loading endpoints…</p> : null}
        {endpoints.data?.endpoints.length === 0 ? (
          <div className="empty">No endpoints yet. Create one to start receiving deliveries.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Endpoint</th>
                <th>Secret</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {endpoints.data?.endpoints.map((endpoint) => (
                <tr key={endpoint.id}>
                  <td>
                    <strong>{endpoint.description || "Untitled endpoint"}</strong>
                    <div className="mono">{endpoint.url}</div>
                    <div className="muted">{endpoint.eventTypes.join(", ") || "all events"}</div>
                  </td>
                  <td className="mono">{endpoint.secret}</td>
                  <td>{endpoint.enabled ? "enabled" : "disabled"}</td>
                  <td>
                    <div className="row">
                      <button className="btn secondary" type="button" onClick={() => setDemo(endpoint, "success")}>
                        Demo success
                      </button>
                      <button className="btn secondary" type="button" onClick={() => setDemo(endpoint, "fail")}>
                        Demo fail
                      </button>
                      <button className="btn secondary" type="button" onClick={() => setDemo(endpoint, "timeout")}>
                        Demo timeout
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
                        {endpoint.enabled ? "Disable" : "Enable"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
